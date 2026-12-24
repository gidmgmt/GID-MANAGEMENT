"""v122: the Supabase storage rules (supabase/update-v122.sql and undo-v122.sql), run on a throw-away Postgres on this machine.
Never touches the live database. Uses the real session functions of update-v20.sql / update-v26.sql and a small copy of
Supabase's storage tables. Needs PostgreSQL installed (skipped if it is not).
Run: python3 tests/test_v122_storage_rules.py
"""
import glob, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
bins = sorted(glob.glob("/usr/lib/postgresql/*/bin")) or ([os.path.dirname(shutil.which("initdb"))] if shutil.which("initdb") else [])
if not bins:
    print("SKIPPED: PostgreSQL is not installed here"); sys.exit(0)
BIN = bins[-1]
AS = ["runuser", "-u", "postgres", "--"] if os.geteuid() == 0 else []  # Postgres refuses to run as root
DIR = tempfile.mkdtemp(prefix="gid-pg-"); os.chmod(DIR, 0o777)
fails = []


def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)


def read(f): return open(os.path.join(ROOT, "supabase", f), encoding="utf-8").read()


def fn(sql, name):  # one "create or replace function <name>(...) ... $$;" out of a file
    m = re.search(r"create or replace function " + re.escape(name) + r"\(.*?\$\$.*?\$\$;", sql, re.S)
    return m.group(0)


def psql(sql):
    r = subprocess.run(AS + [BIN + "/psql", "-h", DIR, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"], input=sql, capture_output=True, text=True)
    return r.returncode == 0, r.stdout.strip(), r.stderr.strip()


def as_app(sql, token=None, role="anon"):
    """What the storage service does for each request: the caller's role and the request headers, then the query."""
    h = '{"apikey":"public-key"%s}' % (',"x-gid-session":"%s"' % token if token is not None else "")
    return psql("begin; set local role %s; select set_config('request.headers', '%s', true) \\g /dev/null\n%s; commit;" % (role, h, sql))


READ = "select count(*) from storage.objects where bucket_id = 'gid-demo-files'"
UP = "insert into storage.objects (bucket_id, name) values ('gid-demo-files', '2026-12-24/x-%s.jpg') returning name"
try:
    subprocess.run(AS + [BIN + "/initdb", "-D", DIR + "/d", "-U", "postgres", "-A", "trust"], check=True, capture_output=True)
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-w", "-o", "-k %s -c listen_addresses=''" % DIR, "-l", DIR + "/log", "start"], check=True, capture_output=True)
    v20, v26 = read("update-v20.sql"), read("update-v26.sql")
    ok, _, e = psql("""
create role anon; create role authenticated; create schema private; create schema extensions; create schema storage;
create table public.staff (id text primary key, left_on date);
create table private.accounts (id uuid primary key default gen_random_uuid(), staff_id text, status text);
create table private.sessions (token_hash text primary key, account_id uuid, expires_at timestamptz, revoked_at timestamptz);
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage, public to anon, authenticated; grant all on storage.objects to anon, authenticated;
""" + fn(v20, "private.token_hash") + fn(v20, "private.session_account") + """
insert into public.staff values ('s01', null), ('s25', '2026-01-01'), ('s10', null);
insert into private.accounts (id, staff_id, status) values ('00000000-0000-0000-0000-000000000001', 's01', 'active'),
  ('00000000-0000-0000-0000-000000000002', 's25', 'active'), ('00000000-0000-0000-0000-000000000003', 's10', 'disabled');
insert into private.sessions select private.token_hash(t), a::uuid, now() + d::interval, r::timestamptz from (values
  ('good', '00000000-0000-0000-0000-000000000001', '1 day', null), ('expired', '00000000-0000-0000-0000-000000000001', '-1 day', null),
  ('signedout', '00000000-0000-0000-0000-000000000001', '1 day', '2026-01-01'), ('left', '00000000-0000-0000-0000-000000000002', '1 day', null),
  ('disabled', '00000000-0000-0000-0000-000000000003', '1 day', null)) x(t, a, d, r);
insert into storage.buckets values ('gid-demo-files', 'gid-demo-files', true), ('other', 'other', false);
insert into storage.objects (bucket_id, name) values ('gid-demo-files', '2026-12-01/a-site.jpg'), ('other', 'secret.pdf');
""")
    check(ok, "test database ready " + e)
    ok, _, e = psql(read("undo-v122.sql")); check(ok, "old rules in place " + e)
    check(as_app(READ)[1] == "1" and as_app(UP % "old")[0], "the test really uses the old rules before the update")
    psql("delete from storage.objects where name like '%x-old%'")

    ok, _, e = psql(read("update-v122.sql"))
    check(not ok and "update-v26.sql" in e and psql("select public from storage.buckets where id = 'gid-demo-files'")[1] == "t", "stops and changes nothing when update-v26.sql is missing")
    psql(fn(v26, "public.gid_req_staff") + "revoke all on function public.gid_req_staff() from public; grant execute on function public.gid_req_staff() to anon, authenticated;")
    for n in (1, 2):
        ok, out, e = psql(read("update-v122.sql")); check(ok and out.count("staff files") == 2 and out.startswith("f|"), "update-v122.sql runs (time %d) and its check looks right %s" % (n, e))
    for role in ("anon", "authenticated"):
        for tok in (None, "", "wrong", "expired", "signedout", "left", "disabled"):
            check(as_app(READ, tok, role)[1] == "0", "%s, session %r: sees no files" % (role, tok))
            ok, _, e = as_app(UP % "bad", tok, role); check(not ok and "row-level security" in e, "%s, session %r: cannot upload" % (role, tok))
        check(as_app(READ, "good", role)[1] >= "1", role + ", signed-in staff: reads files")
        ok, out, e = as_app(UP % ("ok-" + role), "good", role); check(ok and out.endswith(".jpg"), role + ", signed-in staff: uploads " + e)
    check(as_app("select count(*) from storage.objects where bucket_id = 'other'", "good")[1] == "0", "other buckets stay closed")
    as_app("update storage.objects set name = 'hacked'", "good"); as_app("delete from storage.objects", "good")
    check(psql("select count(*) from storage.objects")[1] == "4" and psql("select count(*) from storage.objects where name = 'hacked'")[1] == "0", "nobody can change or delete a file from the app")
    ok, _, e = psql(read("undo-v122.sql"))
    check(ok and as_app(READ)[1] == "3" and as_app(UP % "undo")[0] and psql("select public from storage.buckets where id = 'gid-demo-files'")[1] == "t", "undo-v122.sql brings the old rules back " + e)
finally:
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-m", "immediate", "stop"], capture_output=True)
    shutil.rmtree(DIR, ignore_errors=True)
print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)
