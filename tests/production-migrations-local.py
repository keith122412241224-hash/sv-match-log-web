#!/usr/bin/env python3
"""Real pinned CLI + disposable PG17/TLS fixture. No production connection.
Run on the outer Cloud executor after cloud_local.py check/prepare.
Uses the cached Supabase image; never pulls images or deletes existing volumes.
"""
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
import urllib.parse

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('release',ROOT/'scripts/production_migrations/run.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
CLI=Path(os.environ['SVML_TEST_CLI']).resolve()
IMAGE='supabase/postgres:17.6.1.171'


def cmd(args,**kw):
    p=subprocess.run(args,capture_output=True,text=True,**kw)
    if p.returncode: raise RuntimeError('Local fixture command failed: '+str(args[:2]))
    return p.stdout.strip()


def main():
    cid=None
    name='svml-migration-test-'+secrets.token_hex(6)
    with tempfile.TemporaryDirectory(prefix='svml-migration-fixture-') as tmp:
        root=Path(tmp);root.chmod(0o755)
        try:
            cmd(['docker','image','inspect',IMAGE])
            cmd(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1',
                '-keyout',str(root/'server.key'),'-out',str(root/'ca.pem'),
                '-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'])
            (root/'ca.pem').chmod(0o644)
            (root/'server.key').chmod(0o644) # Synthetic fixture key only; copied to private container tmp.
            script='''set -eu
initdb -D /tmp/svml-pg -U postgres --auth-local=trust --auth-host=scram-sha-256 >/dev/null
cp "$1/server.key" /tmp/server.key
chmod 600 /tmp/server.key
printf 'local all all trust\nhostssl all all 0.0.0.0/0 scram-sha-256\nhostnossl all all 0.0.0.0/0 reject\n' > /tmp/svml-pg/pg_hba.conf
exec postgres -D /tmp/svml-pg -c listen_addresses='*' -c ssl=on -c ssl_cert_file="$1/ca.pem" -c ssl_key_file=/tmp/server.key
'''
            cid=cmd(['docker','run','-d','--pull=never','--name',name,'--label','svml.test.owner='+name,
                '--user','100:101','--tmpfs','/var/lib/postgresql/data','-p','127.0.0.1::5432',
                '-v',f'{root}:{root}:ro','--entrypoint','sh',IMAGE,'-c',script,'sh',str(root)])
            for _ in range(40):
                p=subprocess.run(['docker','exec',cid,'pg_isready','-U','postgres'],capture_output=True)
                if p.returncode==0: break
                time.sleep(.25)
            else: raise RuntimeError('Local fixture startup failed: '+cmd(['docker','logs',cid]))
            port=cmd(['docker','port',cid,'5432/tcp']).split(':')[-1]
            password=secrets.token_hex(24)
            files={p.name:p.read_bytes() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'))}
            versions=[n.split('_')[0] for n in files if n!=r.SQL]
            setup="ALTER USER postgres PASSWORD '"+password+"'; CREATE SCHEMA private; CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text primary key,name text,statements text[]);"
            setup+="CREATE ROLE fixture_apply LOGIN PASSWORD '"+password+"'; ALTER SCHEMA private OWNER TO fixture_apply; ALTER SCHEMA supabase_migrations OWNER TO fixture_apply; ALTER TABLE supabase_migrations.schema_migrations OWNER TO fixture_apply; CREATE ROLE fixture_reader LOGIN PASSWORD '"+password+"'; GRANT USAGE ON SCHEMA supabase_migrations TO fixture_reader; GRANT SELECT ON supabase_migrations.schema_migrations TO fixture_reader;"
            setup+=''.join("INSERT INTO supabase_migrations.schema_migrations VALUES ('"+v+"','fixture',ARRAY['fixture']);" for v in versions)
            cmd(['docker','exec','-i',cid,'psql','-X','-U','postgres','-v','ON_ERROR_STOP=1'],input=setup)
            # psql lives in the cached image; adapter changes only local transport port.
            adapter=root/'psql'
            adapter.write_text('''#!/usr/bin/env python3
import os,subprocess,sys,urllib.parse
args=sys.argv[1:]; i=args.index('-d')+1
u=urllib.parse.urlsplit(args[i]); args[i]=urllib.parse.urlunsplit((u.scheme,u.username+'@127.0.0.1:5432',u.path,u.query,''))
keys=('PGPASSWORD','PGOPTIONS','PGSSLROOTCERT','PGSSLMODE')
command=['docker','exec']
for k in keys:
 if k in os.environ: command+=['-e',k]
command+=['''+repr(cid)+''','psql',*args]
p=subprocess.run(command,capture_output=True)
sys.stdout.buffer.write(p.stdout);sys.stderr.buffer.write(p.stderr);sys.exit(p.returncode)
''')
            adapter.chmod(0o755)
            url=f'postgresql://fixture_apply@127.0.0.1:{port}/postgres?'+urllib.parse.urlencode({'sslmode':'verify-full','sslrootcert':str(root/'ca.pem')})
            env=dict(PATH=os.environ['PATH'],PGPASSWORD=password,PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=120000',SUPABASE_TELEMETRY_DISABLED='1')
            config={'host':'local-fixture','ca':r.digest((root/'ca.pem').read_bytes())}
            before=r.history(url,env,str(adapter))
            read_url=url.replace('fixture_apply@','fixture_reader@')
            proof=r.execute('plan',r.BASE,files,read_url,env,config,CLI,root/'plan',psql=str(adapter))
            assert r.history(url,env,str(adapter))==before
            print('PASS: real CLI TLS dry-run leaves history unchanged')
            try:
                r.execute('apply',r.BASE,files,url,env,config,CLI,root/'no-plan',psql=str(adapter))
                raise AssertionError('Missing plan accepted')
            except r.Stop: pass
            print('PASS: apply without successful dry-run rejected')
            try:
                r.execute('apply',r.BASE,files,read_url,env,config,CLI,root/'readonly-apply',lambda p: None,psql=str(adapter))
                raise AssertionError('Read-only DB role applied SQL')
            except r.Stop: pass
            assert r.history(url,env,str(adapter))==before
            print('PASS: least-privilege reader cannot apply')
            def verify(p): assert p==proof
            # Fault before explicit COMMIT: assert rollback and unchanged ledger.
            broken=dict(files);broken[r.SQL]=files[r.SQL].replace(b'\ncommit;',b'\nselect 1/0;\ncommit;')
            try:
                r.execute('apply',r.BASE,broken,url,env,config,CLI,root/'failure',verify,psql=str(adapter))
                raise AssertionError('Faulty migration accepted')
            except r.Stop: pass
            assert r.history(url,env,str(adapter))==before
            count=cmd(['docker','exec',cid,'psql','-X','-U','postgres','-Atc',"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'"])
            assert count=='0'
            print('PASS: failure before COMMIT rolls back definitions and history')
            after_commit=dict(files);after_commit[r.SQL]=files[r.SQL]+b'\nselect 1/0;\n'
            try:
                r.execute('apply',r.BASE,after_commit,url,env,config,CLI,root/'after-commit',verify,psql=str(adapter))
                raise AssertionError('Post-COMMIT fault accepted')
            except r.Stop: pass
            assert r.history(url,env,str(adapter))==before
            count=cmd(['docker','exec',cid,'psql','-X','-U','postgres','-Atc',"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'"])
            assert count=='2'
            print('PASS: post-COMMIT failure leaves definitions changed without ledger (manual recovery required)')
            cmd(['docker','exec',cid,'psql','-X','-U','postgres','-v','ON_ERROR_STOP=1','-c',
                 'DROP FUNCTION private.get_environment_dashboard_aggregates_v4(uuid,text,text[]); DROP FUNCTION private.current_public_encounters(uuid);'])
            r.execute('apply',r.BASE,files,url,env,config,CLI,root/'apply',verify,psql=str(adapter))
            r.pending(r.history(url,env,str(adapter)),files,applied=True)
            print('PASS: exact approved SQL applied with real CLI and ledger')
            try:
                r.execute('apply',r.BASE,files,url,env,config,CLI,root/'duplicate',verify,psql=str(adapter))
                raise AssertionError('Double apply accepted')
            except r.Stop: pass
            print('PASS: second apply rejected before CLI push')
            # Hostname and CA verification must actually reject a foreign trust root.
            cmd(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-keyout',str(root/'wrong.key'),'-out',str(root/'wrong.pem'),'-subj','/CN=wrong'])
            (root/'wrong.pem').chmod(0o644)
            wrong=url.replace('ca.pem','wrong.pem')
            try:
                r.push(CLI,root/'plan',wrong,dict(env,HOME=str(root/'wrong-home')),True)
                raise AssertionError('Wrong TLS CA accepted')
            except r.Stop: pass
            print('PASS: CLI rejects wrong TLS trust root')
        finally:
            if cid:
                label=cmd(['docker','inspect','--format','{{ index .Config.Labels "svml.test.owner" }}',cid])
                if label==name:
                    cmd(['docker','rm','-f',cid])
                else: raise RuntimeError('Fixture identity mismatch; retained container')

if __name__=='__main__': main()
