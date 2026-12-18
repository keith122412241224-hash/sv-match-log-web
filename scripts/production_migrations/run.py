"""One approved release only. All subprocess output is private by default.

No management API token, .env loading, SQL input, arbitrary URL, or local-mode
switch exists in the production entry point. Test adapters call pure helpers.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
REPO = 'keith122412241224-hash/sv-match-log-web'
BASE = 'a7b89886fc31065057212031b0245b6cf768c07c'
PROJECT = 'xbwxapwaadsrtckxewvx'
SQL = '20261201070537_effective_environment_periods.sql'
SQL_HASH = 'dc42610097ee9c1ada41edd7b00d28e416c2d6e10117086c9fcdfe9a07d71e97'
VERSION = SQL.split('_')[0]
PREFIX = 'SVML_RECEIPT:'
ALLOWED_CHANGES = {
    '.github/workflows/production-migration-dry-run.yml',
    '.github/workflows/production-migration-apply.yml',
    'scripts/production_migrations/install_cli.py',
    'scripts/production_migrations/run.py',
    'tests/test_production_migrations.py',
    'tests/production-migrations-local.py',
    'docs/codex-cloud-runbook.md',
}


class Stop(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Stop(reason)


def digest(value):
    if not isinstance(value, bytes):
        value = json.dumps(value, sort_keys=True, separators=(',', ':')).encode()
    return hashlib.sha256(value).hexdigest()


def command(args, env=None, cwd=None, timeout=120, input=None):
    result = subprocess.run(args, env=env, cwd=cwd, input=input,
                            capture_output=True, text=True, timeout=timeout)
    require(result.returncode == 0, 'Command failed (output withheld); inspect state before retry.')
    return result.stdout.strip()


def git(*args):
    return command(['git', *args], cwd=ROOT)


def context(env, mode):
    require(mode in ('plan', 'apply'), 'Invalid mode')
    require(env.get('GITHUB_REPOSITORY') == REPO, 'Wrong repository')
    require(env.get('GITHUB_EVENT_NAME') == 'workflow_dispatch', 'Manual dispatch required')
    require(env.get('GITHUB_REF') == 'refs/heads/main', 'main required')
    sha = env.get('GITHUB_SHA', '')
    require(re.fullmatch('[0-9a-f]{40}', sha), 'Invalid workflow SHA')
    require(sha == env.get('TARGET_SHA') == env.get('APPROVED_AUTOMATION_SHA'),
            'Workflow SHA is not approved')
    file = 'production-migration-' + ('dry-run' if mode == 'plan' else 'apply') + '.yml'
    require(env.get('GITHUB_WORKFLOW_REF') == f'{REPO}/.github/workflows/{file}@refs/heads/main',
            'Wrong workflow ref')
    require(env.get('GITHUB_RUN_ATTEMPT') == '1', 'Reruns forbidden; dispatch a fresh plan')
    require(env.get('APPROVED_APP_SHA') == BASE and env.get('PRODUCTION_PROJECT_REF') == PROJECT,
            'Wrong app SHA or project')
    require(env.get('CONFIRMATION') == ('DRY-RUN' if mode == 'plan' else 'APPLY-' + VERSION),
            'Confirmation mismatch')
    return sha


def sources(sha):
    require(git('rev-parse', 'HEAD') == sha, 'Checkout SHA mismatch')
    require(git('status', '--porcelain', '--untracked-files=no') == '', 'Dirty tracked checkout')
    git('merge-base', '--is-ancestor', BASE, sha)
    # Only this reviewed automation patch may differ from the deployed application.
    changed = set(git('diff', '--name-only', BASE, sha).splitlines())
    require(changed <= ALLOWED_CHANGES, 'Application compatibility mismatch')
    names = git('ls-tree', '-r', '--name-only', BASE, 'supabase/migrations').splitlines()
    files = {Path(n).name: (ROOT / n).read_bytes() for n in names if n.endswith('.sql')}
    require(SQL in files and digest(files[SQL]) == SQL_HASH, 'SQL hash mismatch')
    return files


def connection(env, ca_path):
    host = env.get('DB_HOST', '')
    require(host and host == env.get('APPROVED_POOLER_HOST'), 'Pooler host mismatch or missing')
    require(re.fullmatch(r'aws-[0-9]+-ap-northeast-1\.pooler\.supabase\.com', host),
            'Not the approved Session pooler region/host format')
    role = env.get('DB_ROLE', '')
    require(re.fullmatch('[a-z_][a-z0-9_]{0,62}', role), 'DB role missing or invalid')
    require(env.get('DB_PASSWORD'), 'DB password missing')
    ca = env.get('DB_CA_PEM', '').encode()
    require(ca and digest(ca) == env.get('APPROVED_CA_SHA256'), 'CA missing or hash mismatch')
    ca_path.write_bytes(ca)
    ca_path.chmod(0o600)
    user = role + '.' + PROJECT
    url = f'postgresql://{user}@{host}:5432/postgres?' + urllib.parse.urlencode(
        {'sslmode': 'verify-full', 'sslrootcert': str(ca_path), 'connect_timeout': '15'})
    # A clean child environment prevents PG/Supabase overrides or an access token fallback.
    child = {k: env[k] for k in ('PATH', 'LANG') if k in env}
    child.update(PGPASSWORD=env['DB_PASSWORD'], PGSSLMODE='verify-full',
                 PGSSLROOTCERT=str(ca_path), PGCONNECT_TIMEOUT='15',
                 PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=120000',
                 SUPABASE_TELEMETRY_DISABLED='1')
    return url, child, {'project': PROJECT, 'host': host, 'port': 5432, 'ca': digest(ca)}


def history(url, env, psql='psql'):
    # No application records. Hash stored SQL in memory; never publish SQL or raw DB errors.
    sql = "SELECT coalesce(json_agg(json_build_array(version,name,encode(sha256(convert_to(statements::text,'UTF8')),'hex')) ORDER BY version),'[]'::json) FROM supabase_migrations.schema_migrations"
    value = command([psql, '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', url, '-c', sql], env=env)
    return json.loads(value)


def pending(rows, files, applied=False):
    expected = sorted(n.split('_')[0] for n in files if applied or n != SQL)
    require([r[0] for r in rows] == expected, 'Unexpected history/pending set; no automatic repair')


def push(cli, work, url, env, dry):
    args = [str(cli), 'db', 'push', '--db-url', url, '--skip-vault',
            '--workdir', str(work), '--output-format', 'stream-json']
    if dry:
        args += ['--dry-run']
    # CLI machine mode accepts the default confirmation. Authorization is the
    # Environment review + context/provenance gates before this function, not stdin.
    output = command(args, env=env, input='', timeout=180)
    events = [json.loads(line) for line in output.splitlines() if line.strip()]
    results = [e['data'] for e in events if e.get('type') == 'result']
    require(len(results) == 1, 'Missing CLI result')
    result = results[0]
    require(result.get('dryRun') is dry and result.get('migrations') == [SQL]
            and result.get('seeds') == [] and result.get('roles') == [], 'Unexpected CLI plan/result')


def receipt(sha, config, rows):
    return digest({'sha': sha, 'app': BASE, 'sql': SQL, 'hash': SQL_HASH,
                   'cli': '2.118.0', 'connection': config, 'history': rows})


def github(path, token):
    request = urllib.request.Request(f'https://api.github.com/repos/{REPO}/{path}',
        headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json',
                 'X-GitHub-Api-Version': '2022-11-28'})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def validate_plan(run, jobs, sha, proof, now):
    require(run.get('repository', {}).get('full_name') == REPO
            and run.get('head_repository', {}).get('full_name') == REPO,
            'Wrong dry-run repository')
    require(run.get('event') == 'workflow_dispatch' and run.get('head_branch') == 'main'
            and run.get('head_sha') == sha and run.get('run_attempt') == 1
            and run.get('status') == 'completed' and run.get('conclusion') == 'success'
            and run.get('path') == '.github/workflows/production-migration-dry-run.yml',
            'No matching successful dry-run')
    age = (now - datetime.fromisoformat(run['created_at'].replace('Z', '+00:00'))).total_seconds()
    require(0 <= age <= 86400, 'Dry-run expired (24 hours)')
    require(jobs.get('total_count') == len(jobs.get('jobs', [])), 'Incomplete dry-run jobs')
    matches = [step for job in jobs['jobs'] if job.get('conclusion') == 'success'
               for step in job.get('steps', []) if step.get('name') == PREFIX + proof
               and step.get('conclusion') == 'success']
    require(len(matches) == 1, 'Dry-run receipt does not match current target/history/config')


def execute(mode, sha, files, url, child, config, cli, work, verify=None, psql='psql'):
    require(command([str(cli), '--version'], env=child) == '2.118.0', 'CLI version mismatch')
    db = work / 'supabase'
    (db / 'migrations').mkdir(parents=True)
    # Minimal config has no hooks, seeds, remotes, vault or .env from the checkout.
    (db / 'config.toml').write_text('project_id = "svml-manual-release"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n')
    for name, data in files.items():
        (db / 'migrations' / name).write_bytes(data)
    child = dict(child, HOME=str(work), SUPABASE_HOME=str(work / 'cli-home'))
    if mode == 'plan':
        child['PGOPTIONS'] += ' -c default_transaction_read_only=on'
    before = history(url, child, psql)
    pending(before, files)
    proof = receipt(sha, config, before)
    if mode == 'apply':
        require(verify is not None, 'Successful dry-run required')
        verify(proof)
    push(cli, work, url, child, True)
    require(history(url, child, psql) == before, 'History changed during preflight')
    if mode == 'apply':
        push(cli, work, url, child, False)
        after = history(url, child, psql)
        pending(after, files, applied=True)
        require([r for r in after if r[0] != VERSION] == before, 'Prior history changed')
    return proof


def main():
    env = dict(os.environ)
    mode = sys.argv[1] if len(sys.argv) == 2 else ''
    sha = context(env, mode)
    files = sources(sha)
    require(git('ls-remote', 'origin', 'refs/heads/main').split()[0] == sha, 'main advanced; new plan required')
    with tempfile.TemporaryDirectory(prefix='svml-migrate-', dir=env['RUNNER_TEMP']) as tmp:
        work = Path(tmp)
        url, child, config = connection(env, work / 'ca.pem')
        def verify(proof):
            run_id = env.get('DRY_RUN_ID', '')
            require(re.fullmatch('[1-9][0-9]{0,19}', run_id), 'Dry-run ID missing/invalid')
            token = env.get('GH_TOKEN', '')
            require(token, 'GitHub read token missing')
            run = github('actions/runs/' + run_id, token)
            jobs = github('actions/runs/' + run_id + '/jobs?per_page=100', token)
            validate_plan(run, jobs, sha, proof, datetime.now(timezone.utc))
        proof = execute(mode, sha, files, url, child, config,
                        Path(env['RUNNER_TEMP']) / 'svml-cli/supabase', work,
                        verify if mode == 'apply' else None)
        with open(env['GITHUB_OUTPUT'], 'a') as out:
            out.write('receipt=' + proof + '\n')
        with open(env['GITHUB_STEP_SUMMARY'], 'a') as out:
            out.write(f'SVML {mode} succeeded\n\nAutomation SHA: `{sha}`\n\nApp SHA: `{BASE}`\n\nSQL: `{SQL}`\n\nSHA-256: `{SQL_HASH}`\n\nReceipt: `{proof}`\n')


if __name__ == '__main__':
    try:
        main()
    except Stop as exc:
        print('STOP: ' + str(exc), file=sys.stderr)
        sys.exit(1)
    except Exception:
        # Do not leak URLs, passwords, database errors, SQL or API bodies in tracebacks.
        print('STOP: verification/connection failed; output withheld. Do not automatically retry.', file=sys.stderr)
        sys.exit(1)
