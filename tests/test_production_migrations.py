"""Offline policy/provenance tests; never use production credentials."""
import copy
from datetime import datetime, timezone, timedelta
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('release', ROOT / 'scripts/production_migrations/run.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


class Safety(unittest.TestCase):
    def setUp(self):
        self.env = dict(GITHUB_REPOSITORY=r.REPO, GITHUB_EVENT_NAME='workflow_dispatch',
            GITHUB_REF='refs/heads/main', GITHUB_SHA=r.BASE, TARGET_SHA=r.BASE,
            APPROVED_AUTOMATION_SHA=r.BASE, GITHUB_RUN_ATTEMPT='1',
            GITHUB_WORKFLOW_REF=f'{r.REPO}/.github/workflows/production-migration-dry-run.yml@refs/heads/main',
            APPROVED_APP_SHA=r.BASE, PRODUCTION_PROJECT_REF=r.PROJECT, CONFIRMATION='DRY-RUN')
        self.now = datetime.now(timezone.utc)
        self.run = dict(repository={'full_name':r.REPO},head_repository={'full_name':r.REPO},
            event='workflow_dispatch',head_branch='main',head_sha=r.BASE,run_attempt=1,
            status='completed',conclusion='success',path='.github/workflows/production-migration-dry-run.yml',
            created_at=self.now.isoformat())
        self.jobs = {'total_count':1,'jobs':[{'conclusion':'success','steps':[
            {'name':r.PREFIX+'proof','conclusion':'success'}]}]}

    def test_valid_dispatch(self):
        self.assertEqual(r.context(self.env,'plan'),r.BASE)

    def test_valid_apply_context(self):
        env=dict(self.env,CONFIRMATION='APPLY-'+r.VERSION,
            GITHUB_WORKFLOW_REF=f'{r.REPO}/.github/workflows/production-migration-apply.yml@refs/heads/main')
        self.assertEqual(r.context(env,'apply'),r.BASE)

    def test_bad_cli_archive_rejected_before_install(self):
        import io
        install_spec=importlib.util.spec_from_file_location('install',ROOT/'scripts/production_migrations/install_cli.py')
        installer=importlib.util.module_from_spec(install_spec);install_spec.loader.exec_module(installer)
        with tempfile.TemporaryDirectory() as tmp,patch.object(installer.urllib.request,'urlopen',return_value=io.BytesIO(b'bad archive')):
            dest=Path(tmp)/'cli'
            with self.assertRaisesRegex(RuntimeError,'checksum'): installer.install(dest)
            self.assertFalse(dest.exists())

    def test_unapproved_contexts(self):
        for key,value in [('GITHUB_REF','refs/heads/evil'),('GITHUB_EVENT_NAME','pull_request'),
            ('GITHUB_REPOSITORY','attacker/fork'),('TARGET_SHA','$(touch /tmp/oops)'),
            ('APPROVED_AUTOMATION_SHA',''),('GITHUB_RUN_ATTEMPT','2'),
            ('PRODUCTION_PROJECT_REF','other'),('APPROVED_APP_SHA','other'),
            ('GITHUB_WORKFLOW_REF','other'),('CONFIRMATION','yes')]:
            with self.subTest(key=key),self.assertRaises(r.Stop):
                r.context(dict(self.env,**{key:value}),'plan')

    def test_matching_provenance(self):
        r.validate_plan(self.run,self.jobs,r.BASE,'proof',self.now)

    def test_invalid_provenance(self):
        for key,value in [('event','push'),('head_branch','evil'),('head_sha','other'),
            ('run_attempt',2),('conclusion','failure'),('status','in_progress'),
            ('path','.github/workflows/evil.yml'),('repository',{'full_name':'fork'}),
            ('head_repository',{'full_name':'fork'}),
            ('created_at',(self.now-timedelta(days=2)).isoformat())]:
            with self.subTest(key=key),self.assertRaises(r.Stop):
                r.validate_plan(dict(self.run,**{key:value}),self.jobs,r.BASE,'proof',self.now)

    def test_missing_or_mismatched_receipt(self):
        for jobs in ({'total_count':0,'jobs':[]},dict(self.jobs,total_count=2)):
            with self.assertRaises(r.Stop):
                r.validate_plan(self.run,jobs,r.BASE,'proof',self.now)
        with self.assertRaises(r.Stop):
            r.validate_plan(self.run,self.jobs,r.BASE,'different',self.now)

    def test_endpoint_credentials_and_ca(self):
        # Syntactically valid synthetic hostname only; no network call.
        env = dict(DB_HOST='aws-99-ap-northeast-1.pooler.supabase.com',
                   APPROVED_POOLER_HOST='aws-99-ap-northeast-1.pooler.supabase.com',
                   DB_ROLE='reader',DB_PASSWORD='test-secret',DB_CA_PEM='fixture-ca',
                   APPROVED_CA_SHA256=r.digest(b'fixture-ca'),SUPABASE_ACCESS_TOKEN='must-not-inherit')
        with tempfile.TemporaryDirectory() as tmp:
            ca = Path(tmp)/'ca'
            url,child,config=r.connection(env,ca)
            self.assertNotIn('test-secret',url)
            self.assertNotIn('SUPABASE_ACCESS_TOKEN',child)
            self.assertIn('sslmode=verify-full',url)
            self.assertEqual(ca.stat().st_mode & 0o777,0o600)
            for key,value in [('DB_HOST','evil.example'),('APPROVED_POOLER_HOST',''),
                ('DB_PASSWORD',''),('DB_CA_PEM',''),('APPROVED_CA_SHA256','bad'),('DB_ROLE','postgres/evil')]:
                with self.subTest(key=key),self.assertRaises(r.Stop):
                    r.connection(dict(env,**{key:value}),ca)

    def test_expected_pending_and_duplicate_rejection(self):
        files={'20260101000000_prior.sql':b'',r.SQL:b''}
        rows=[['20260101000000','prior','hash']]
        r.pending(rows,files)
        for unexpected in ([],rows+[[r.VERSION,'effective_environment_periods','hash']],
                           rows+[['20990101000000','unknown','hash']]):
            with self.assertRaises(r.Stop): r.pending(unexpected,files)

    def test_receipt_binds_history_endpoint_and_commit(self):
        proof=r.receipt(r.BASE,{'host':'a'},[['1','x','hash']])
        self.assertNotEqual(proof,r.receipt('other',{'host':'a'},[['1','x','hash']]))
        self.assertNotEqual(proof,r.receipt(r.BASE,{'host':'b'},[['1','x','hash']]))
        self.assertNotEqual(proof,r.receipt(r.BASE,{'host':'a'},[['1','x','changed']]))

    def test_application_change_rejected(self):
        def git(*args):
            if args[0]=='rev-parse': return r.BASE
            if args[0]=='diff': return 'next.config.mjs'
            return ''
        with patch.object(r,'git',side_effect=git):
            with self.assertRaisesRegex(r.Stop,'compatibility'): r.sources(r.BASE)

    def test_sql_hash_rejected_before_connection(self):
        # Mock only git/read boundary, not the validation itself.
        def git(*args):
            if args[0]=='rev-parse': return r.BASE
            if args[0]=='ls-tree': return 'supabase/migrations/'+r.SQL
            return ''
        with patch.object(r,'git',side_effect=git),patch.object(Path,'read_bytes',return_value=b'tampered'):
            with self.assertRaisesRegex(r.Stop,'SQL hash'): r.sources(r.BASE)

    def test_safe_failure_does_not_echo_subprocess_output(self):
        with self.assertRaises(r.Stop) as error:
            r.command(['python3','-c','import sys; print("test-secret"); sys.exit(1)'])
        self.assertNotIn('test-secret',str(error.exception))

    def test_workflow_constraints(self):
        for mode in ('dry-run','apply'):
            text=(ROOT/f'.github/workflows/production-migration-{mode}.yml').read_text()
            self.assertIn('  workflow_dispatch:',text)
            for trigger in ('  push:', '  pull_request:', '  schedule:', '  workflow_run:'):
                self.assertNotIn(trigger,text)
            self.assertIn('group: svml-production-'+r.PROJECT,text)
            self.assertIn('cancel-in-progress: false',text)
            self.assertIn('if: github.event.repository.private == false',text)
            self.assertIn('environment: svml-production-',text)
            self.assertIn('persist-credentials: false',text)
            self.assertIn('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683',text)
            self.assertNotIn('upload-artifact',text)
            self.assertNotIn('actions/cache',text)


if __name__=='__main__': unittest.main()
