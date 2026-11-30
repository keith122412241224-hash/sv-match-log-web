"""Prepare the two decks for a single synthetic browser member in a fresh E-03 dev DB."""
import argparse
import fcntl
import http.client
import re
import secrets
import tempfile
import sys
import subprocess

sys.dont_write_bytecode = True
from cloud_local import DEV_API, LOCAL, ROOT, STATE, WEB, Stack, docker, local_env, preflight, require


def check_web_checkout():
    # E-03 holds this lock throughout serve. Its port preflight rejects other listeners.
    with (STATE / "dev.lock").open("rb") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            pass
        else:
            raise RuntimeError("Start cloud_local.py serve and wait for Ready")
    # A different checkout on the same port must not receive the signup/login form.
    with tempfile.NamedTemporaryFile(dir=ROOT / "public", prefix="t05-", suffix=".txt") as marker:
        nonce = secrets.token_hex(24).encode("ascii")
        marker.write(nonce)
        marker.flush()
        client = http.client.HTTPConnection(LOCAL, WEB, timeout=15)
        try:
            client.request("GET", "/" + marker.name.rsplit("/", 1)[1])
            response = client.getresponse()
            require(response.status == 200 and response.read(len(nonce) + 1) == nonce,
                    "Next.js is not serving this checkout")
        finally:
            client.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--member", help="New synthetic email registered through the local application")
    parser.add_argument("--date-match", action="store_true", help="Date the single UI-created win for the all-period dashboard")
    args = parser.parse_args()
    member = args.member
    require(member is None or re.fullmatch(r"t05-[0-9a-f]{32}@example\.test", member), "Expected a T-05 fixture email")
    require(not args.date_match or member, "A synthetic member is required to date the fixture")
    preflight()
    directory = STATE / "dev"
    require((directory / "owner.json").is_file(), "Start cloud_local.py serve in this checkout first")
    stack = Stack(directory)
    containers = stack.verified()["containers"]
    db = containers[stack.db]
    require(docker("port", db, "5432/tcp") == f"{LOCAL}:{DEV_API + 1}" and
            docker("port", containers["supabase_kong_" + stack.id], "8000/tcp") == f"{LOCAL}:{DEV_API}",
            "Unexpected local port mapping")
    check_web_checkout()
    sql = "BEGIN;\n"
    if not args.date_match:
        sql += """
DO $$ BEGIN
 IF EXISTS (SELECT FROM public.matches) OR EXISTS (SELECT FROM public.environments)
    OR EXISTS (SELECT FROM public.deck_archetypes) THEN
    RAISE EXCEPTION 'Use a fresh dedicated browser checkout';
 END IF;
END $$;
"""
    if member:
        # The email is restricted to a generated hex identifier above. The guard and
        # inserts run together; no existing rows, sessions or passwords are read out.
        sql += f"""
DO $$ BEGIN
 IF (SELECT count(*) FROM auth.users) <> 1 OR NOT EXISTS
    (SELECT FROM auth.users WHERE email = '{member}' AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Expected exactly one confirmed synthetic member';
 END IF;
END $$;
"""
        if args.date_match:
            # Match time normally comes from the server. Fix only this known synthetic
            # row, after the UI has saved it, so every OS uses the same closed bucket.
            sql += f"""
DO $$ BEGIN
 IF (SELECT count(*) FROM public.matches) <> 1 THEN
    RAISE EXCEPTION 'Expected one fixture match';
 END IF;
 UPDATE public.matches m SET played_at = '2026-11-01T03:00:00Z'
 FROM auth.users u, public.environments e, public.deck_archetypes a, public.deck_archetypes b
 WHERE u.email = '{member}' AND m.user_id = u.id AND e.id = m.environment_id AND e.user_id = u.id
   AND e.name = 'T05 Cloud' AND a.id = m.my_archetype_id AND a.name = 'T05 A'
   AND b.id = m.opponent_archetype_id AND b.name = 'T05 B' AND m.result = 'win' AND m.turn_order = 'first';
 IF NOT FOUND THEN RAISE EXCEPTION 'Expected the UI-created synthetic win'; END IF;
END $$;
"""
        else:
            sql += f"""
INSERT INTO public.environments (user_id,name)
 SELECT id,'T05 Cloud' FROM auth.users WHERE email = '{member}';
INSERT INTO public.deck_archetypes (name,class_name) VALUES ('T05 A','エルフ'), ('T05 B','ロイヤル');
"""
    else:
        sql += "DO $$ BEGIN IF EXISTS (SELECT FROM auth.users) THEN RAISE EXCEPTION 'Expected unused Auth'; END IF; END $$;"
    subprocess.run(["docker", "exec", "-i", db, "psql", "-Xq", "-U", "postgres", "-d", "postgres", "-v",
                    "ON_ERROR_STOP=1"], input=sql + "COMMIT;", text=True, env=local_env(), check=True)


if __name__ == "__main__":
    main()
