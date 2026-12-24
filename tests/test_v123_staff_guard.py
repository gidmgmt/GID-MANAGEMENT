"""v123: staff details and settings checked by the database (supabase/update-v123.sql, undo-v123.sql), run on a throw-away
Postgres on this machine. Never touches the live database. Needs PostgreSQL installed (skipped if it is not).
Run: python3 tests/test_v123_staff_guard.py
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


def as_app(who, sql):
    h = '{"x-gid-session":"tok-%s"}' % who if who else "{}"
    ok, out, e = psql("begin; set local role anon; select set_config('request.headers', '%s', true) \\g /dev/null\n%s; commit;" % (h, sql))
    return ok, out, e


def can(who, sql, name):  # allowed AND a row really changed
    ok, out, e = as_app(who, sql + " returning 1"); check(ok and out == "1", name + " " + e)


def no(who, sql, name):
    ok, out, e = as_app(who, sql + " returning 1"); check(not ok or out == "", name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s33": ("QS", "SYSADMIN,GOLD"), "s31": ("QS", ""), "s35": ("ADMIN", "HR,GOLD"), "s30": ("ENG", "DOC,BACKUPADMIN"), "s13": ("SITE", ""), "s14": ("SITE", ""), "s02": ("PM", "")}
try:
    subprocess.run(AS + [BIN + "/initdb", "-D", DIR + "/d", "-U", "postgres", "-A", "trust"], check=True, capture_output=True)
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-w", "-o", "-k %s -c listen_addresses=''" % DIR, "-l", DIR + "/log", "start"], check=True, capture_output=True)
    v20, v26 = read("update-v20.sql"), read("update-v26.sql")
    ok, _, e = psql("""
create role anon; create role authenticated; create schema private; create schema extensions;
create table public.staff (id text primary key, name text, title text, groups text, tags text, phone text, telegram_user text, telegram_chat_id text, left_on date);
create table public.app_settings (id text primary key, key text, value jsonb, updated_by text, updated_at timestamptz);
create table private.accounts (id uuid primary key default gen_random_uuid(), staff_id text, status text);
create table private.sessions (token_hash text primary key, account_id uuid, expires_at timestamptz, revoked_at timestamptz);
""" + fn(v20, "private.token_hash") + fn(v20, "private.session_account") + fn(v26, "public.gid_req_staff")
      + "revoke all on function public.gid_req_staff() from public; grant execute on function public.gid_req_staff() to anon, authenticated; grant usage on schema public to anon; grant all on public.staff, public.app_settings to anon, authenticated;"
      + "".join("insert into public.staff (id, name, groups, tags, phone) values ('%s', '%s', '%s', '%s', '1'); insert into private.accounts (staff_id, status) values ('%s', 'active');" % (i, i, g, t, i) for i, (g, t) in STAFF.items())
      + "insert into private.sessions select private.token_hash('tok-' || staff_id), id, now() + interval '1 day' from private.accounts;"
      + "".join("alter table public.%s enable row level security; create policy \"signed-in staff\" on public.%s for all to anon, authenticated using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);" % (t, t) for t in ("staff", "app_settings"))
      + "insert into public.app_settings (id, key, value) values ('permissions', 'permissions', '{}'), ('set-pm_scope', 'pm_scope', '{}'), ('set-files_store', 'files_store', '{}'), ('ui-s14', 'ui:s14', '{}');"
      # like the real close-out: a server function called by a signed-in person writes a setting
      + "create function public.server_job() returns void language sql security definer set search_path = public as $$ insert into public.app_settings (id, key, value) values ('cy', 'closeout_year:2024', '{}'); update public.staff set title = 'by server' where id = 's14' $$; grant execute on function public.server_job() to anon;")
    check(ok, "test database ready " + e)
    for n in (1, 2):
        ok, out, e = psql(read("update-v123.sql")); check(ok and out.count("|O") == 2, "update-v123.sql runs (time %d) %s" % (n, e))
    U = "update public.staff set %s where id = '%s'"
    for who in ("s13", "s31", "s02", "s30"):
        for f in ("tags = 'MD'", "tags = 'HR'", "groups = 'FIN'", "title = 'Boss'", "left_on = null, name = 'x'", "phone = '9', tags = 'SYSADMIN'", "id = 's99'"): no(who, U % (f, who), "%s cannot set own %s" % (who, f))
        no(who, U % ("phone = '9'", "s14"), who + " cannot change another person")
        can(who, U % ("phone = '012', telegram_user = '@x', telegram_chat_id = '5'", who), who + " changes own phone and Telegram")
    no("s13", "insert into public.staff (id, tags) values ('x1', 'MD')", "site engineer cannot add staff")
    no("s13", "insert into public.staff (id, name) values ('s13', 'x') on conflict (id) do update set tags = 'MD'", "no way around with insert-or-update")
    no("", U % ("tags = 'MD'", "s13"), "not signed in: nothing")
    for who in ("s35", "s33", "s01"):
        can(who, U % ("groups = 'ENG', tags = 'QAQC', title = 'T'", "s14"), who + " changes department, tag and title of others")
        can(who, "insert into public.staff (id, name, tags) values ('n-%s', 'New', '')" % who, who + " adds staff")
        can(who, U % ("left_on = '2026-12-31'", "n-" + who), who + " removes staff (left on)")
        no(who, "delete from public.staff where id = 's14'", who + " cannot delete a staff record")
    for tag in ("MD", "sysadmin", "GOLD, BackupAdmin", "QAQC MD"): no("s35", U % ("tags = '%s'" % tag, "s14"), "HR cannot give " + tag)
    no("s35", U % ("tags = 'HR,SYSADMIN'", "s35"), "HR cannot give it to themselves"); no("s35", U % ("tags = ''", "s01"), "HR cannot take MD away")
    no("s35", "insert into public.staff (id, tags) values ('x2', 'MD')", "HR cannot add a new MD")
    can("s35", U % ("tags = 'SYSADMIN,MD,GOLD'", "s01"), "HR may change other tags of the MD")
    can("s01", U % ("tags = 'SYSADMIN'", "s14"), "the MD gives SYSADMIN")
    P = "update public.app_settings set value = '{\"a\":1}' where key = '%s'"
    for who, key, good in (("s13", "permissions", 0), ("s31", "permissions", 0), ("s35", "permissions", 0), ("s30", "permissions", 0), ("s33", "permissions", 1), ("s01", "permissions", 1),
                           ("s13", "pm_scope", 0), ("s02", "pm_scope", 0), ("s31", "pm_scope", 1), ("s01", "pm_scope", 1), ("s33", "files_store", 0), ("s13", "ui:s14", 0), ("s01", "files_store", 0)):
        (can if good else no)(who, P % key, "%s %s %s" % (who, "changes" if good else "cannot change", key))
    for k in ("ui", "notify"): can("s13", "insert into public.app_settings (id, key, value, updated_by) values ('%s-s13', '%s:s13', '{}', 's01')" % (k, k), "own %s choice saved" % k)
    check(psql("select string_agg(distinct updated_by, ',') from public.app_settings where key like '%:s13'")[1] == "s13", "the setting records who really changed it")
    no("s13", "update public.app_settings set key = 'permissions' where key = 'ui:s13'", "own setting cannot be renamed to permissions")
    no("s13", "insert into public.app_settings (id, key, value) values ('p2', 'permissions', '{}')", "no second permission table"); no("s01", "delete from public.app_settings where key = 'permissions'", "settings cannot be deleted")
    ok, _, e = as_app("s13", "select public.server_job()"); check(ok and psql("select title from public.staff where id = 's14'")[1] == "by server", "server functions still work " + e)
    ok, _, e = psql("update public.staff set title = 'sql editor' where id = 's14'"); check(ok, "the SQL editor still works " + e)
    ok, _, e = psql(read("undo-v123.sql")); check(ok, "undo-v123.sql runs " + e); can("s31", U % ("title = 'x'", "s14"), "after undo the checks are gone")
finally:
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-m", "immediate", "stop"], capture_output=True)
    shutil.rmtree(DIR, ignore_errors=True)
print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)
