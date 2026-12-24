"""v126: Reply to a message, the database rules (supabase/update-v126.sql, undo-v126.sql), run on a throw-away Postgres on
this machine. Never touches the live database. Needs PostgreSQL installed (skipped if it is not).
Run: python3 tests/test_v126_reply_rules.py
"""
import glob, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
bins = sorted(glob.glob("/usr/lib/postgresql/*/bin")) or ([os.path.dirname(shutil.which("initdb"))] if shutil.which("initdb") else [])
if not bins:
    print("SKIPPED: PostgreSQL is not installed here"); sys.exit(0)
BIN = bins[-1]
AS = ["runuser", "-u", "postgres", "--"] if os.geteuid() == 0 else []  # Postgres refuses to run as root
DIR = tempfile.mkdtemp(prefix="gid-pg-"); os.chmod(DIR, 0o777)
passes, fails = 0, []


def check(ok, name):
    global passes
    print(("PASS " if ok else "FAIL ") + name)
    if ok: passes += 1
    else: fails.append(name)


def read(f): return open(os.path.join(ROOT, "supabase", f), encoding="utf-8").read()


def psql(sql):
    r = subprocess.run(AS + [BIN + "/psql", "-h", DIR, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"], input=sql, capture_output=True, text=True)
    return r.returncode == 0, r.stdout.strip(), r.stderr.strip()


def as_app(who, sql): return psql("begin; set local role anon; set local gid.me = '%s'; %s; commit;" % (who, sql))
def admin(sql): return psql(sql)[1]


try:
    subprocess.run(AS + [BIN + "/initdb", "-D", DIR + "/d", "-U", "postgres", "-A", "trust"], check=True, capture_output=True)
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-w", "-o", "-k %s -c listen_addresses=''" % DIR, "-l", DIR + "/log", "start"], check=True, capture_output=True)
    v103, v107, v126 = read("update-v103.sql"), read("update-v107.sql"), read("update-v126.sql")
    fn = lambda sql, name: re.search(r"create or replace function " + re.escape(name) + r"\(.*?\$\$.*?\$\$;", sql, re.S).group(0)
    ok, _, e = psql(v126); check(not ok and "update-v103.sql first" in e, "stops with a clear message when Chat is not installed")
    # the real chat tables, reading rules and message guard, with a pretend sign-in
    pol = v103[v103.index('create policy "chat select" on public.chat_messages'):v103.index('create policy "chat select" on public.staff_presence')]
    ok, _, e = psql("create role anon; create role authenticated; create schema private; grant usage on schema public to anon;"
      "create function public.gid_req_staff() returns text language sql stable as $$ select nullif(current_setting('gid.me', true), '') $$;"
      + "".join(re.search(r"create table if not exists %s \(.*?\n\);" % re.escape(t), v103, re.S).group(0) for t in ("public.chat_rooms", "public.chat_members", "public.chat_messages", "private.chat_removed"))
      + fn(v103, "public.gid_chat_member") + fn(v103, "public.gid_chat_keep_removed") + fn(v107, "public.chat_messages_guard")
      + "create trigger chat_messages_guard before insert or update on public.chat_messages for each row execute function public.chat_messages_guard();"
      "alter table public.chat_messages enable row level security; grant select, insert, update on public.chat_messages to anon; grant select on public.chat_members to anon;" + pol
      + """insert into public.chat_rooms (id, kind) values ('A', 'group'), ('B', 'group');
insert into public.chat_members (room_id, staff_id) values ('A', 's1'), ('A', 's2'), ('B', 's1'), ('B', 's3');
insert into public.chat_messages (id, room_id, sender_id, kind, body) values ('a1', 'A', 's2', 'text', 'hello'), ('asys', 'A', 's2', 'system', 'group made'), ('b1', 'B', 's3', 'text', 'secret');""")
    check(ok, "test database ready " + e)
    before = admin("select md5(string_agg(m::text, '|' order by id)) from (select id, created_at, room_id, sender_id, kind, body from public.chat_messages) m")
    for n in (1, 2):
        ok, out, e = psql(v126); check(ok and out == "t|1", "update-v126.sql runs (time %d) %s %s" % (n, out, e))
    check(before == admin("select md5(string_agg(m::text, '|' order by id)) from (select id, created_at, room_id, sender_id, kind, body from public.chat_messages) m"), "no message was changed")
    send = lambda who, i, room, to: as_app(who, "insert into public.chat_messages (id, room_id, sender_id, kind, body, reply_to) values ('%s', '%s', '%s', 'text', 'answer', %s)" % (i, room, who, to))
    link = lambda i: admin("select coalesce(reply_to, 'none') from public.chat_messages where id = '%s'" % i)
    ok, _, e = send("s1", "r1", "A", "'a1'"); check(ok and link("r1") == "a1", "a member answers a message of the same chat " + e)
    ok, _, e = send("s1", "r2", "A", "'b1'"); check(ok and link("r2") == "none", "a message of another chat cannot be answered here " + e)
    ok, _, e = send("s2", "r3", "A", "'b1'"); check(ok and link("r3") == "none", "nor one from a chat the person is not in " + e)
    ok, _, e = send("s1", "r4", "A", "'nothing'"); check(ok and link("r4") == "none", "unknown message: sent as a normal message " + e)
    ok, _, e = send("s1", "r5", "A", "'asys'"); check(ok and link("r5") == "none", "a system line cannot be answered " + e)
    ok, _, e = send("s1", "r6", "A", "null"); check(ok and link("r6") == "none", "a normal message works as before " + e)
    ok, _, e = as_app("s1", "insert into public.chat_messages (id, room_id, sender_id, kind, body) values ('r7', 'A', 's1', 'text', 'old app')"); check(ok, "an older app version can still send " + e)
    ok, _, e = send("s3", "r8", "A", "'a1'"); check(not ok, "someone outside the chat cannot send")
    as_app("s1", "update public.chat_messages set reply_to = 'b1', body = 'changed' where id = 'r1'")
    check(link("r1") == "a1" and admin("select body from public.chat_messages where id = 'r1'") == "changed", "editing never changes the link")
    as_app("s2", "update public.chat_messages set removed_at = now() where id = 'a1'")
    check(admin("select body = '' and removed_at is not null from public.chat_messages where id = 'a1'") == "t" and link("r1") == "a1", "the answered message can be deleted; its words are gone")
    ok, _, e = send("s1", "r9", "A", "'a1'"); check(ok, "answering a message deleted a moment ago still sends " + e)
    ok, _, e = psql(read("undo-v126.sql")); check(ok, "undo-v126.sql runs " + e)
    ok, _, e = send("s1", "r10", "A", "'r6'"); check(ok, "sending still works after undo " + e)
    ok, out, e = psql(v126); check(ok and out == "t|1", "update runs again after undo " + e)
finally:
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-m", "immediate", "stop"], capture_output=True)
    shutil.rmtree(DIR, ignore_errors=True)
print(f"\n{passes} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
