"""v139: the app cannot delete records (supabase/update-v139.sql, undo-v139.sql) on a throw-away Postgres with the whole schema.
Skipped without PostgreSQL. Run: python3 tests/test_v139_no_delete.py"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read, ROOT
fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
    if not ok: fails.append(name)


DEL = "select coalesce(string_agg(c.relname, ' '), '') from pg_class c where relkind = 'r' and relnamespace = 'public'::regnamespace and has_table_privilege('anon', c.oid, 'delete')"
KEEP = {"project_members", "holidays"}
GR = "select coalesce(string_agg(c.relname, ' '), '') from pg_class c where relkind = 'r' and relnamespace = 'public'::regnamespace and (has_table_privilege('%s', c.oid, 'delete') or has_table_privilege('%s', c.oid, 'truncate'))"
before = PG(upto=138); was = set(before.must(DEL).split()); before.stop()
db = PG(upto=139)
try:
    for n in (1, 2): ok, _, e = db.run(read("update-v139.sql")); check(ok, "update-v139.sql runs again (time %d)" % n, e)
    for r in ("anon", "authenticated"): got = set(db.must(GR % (r, r)).split()); check(got == KEEP, "%s: only the team list and the holidays" % r, got)
    db.must("insert into public.staff (id, name, tags) values ('s01', 'MD', 'MD,SYSADMIN') on conflict (id) do update set tags = excluded.tags; insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('85512000001', 'MD', 'x', 's01', 'active');"
            "insert into private.sessions (token_hash, account_id, expires_at) select private.token_hash('tok'), id, now() + interval '1 day' from private.accounts;"
            "insert into public.projects (id, code, status) values ('p1', 'GID-A-001', 'Active'); insert into public.tasks (id, title) values ('t1', 'T'); insert into public.project_members (id, project_id, staff_id) values ('m1', 'p1', 's01');"
            "insert into public.site_assessments (id, sa_no, removed_at) values ('a1', 'SA-1', now())")
    for t, i in (("projects", "p1"), ("tasks", "t1"), ("staff", "s01"), ("requests", "x"), ("invoices", "x")):
        ok, _, e = db.app("tok", "delete from public.%s where id = '%s'" % (t, i)); check(not ok and "permission denied" in e, "even the MD's sign-in cannot delete from " + t, e)
    ok, _, e = db.app("tok", "truncate public.tasks"); check(not ok, "no emptying of a table")
    ok, _, e = db.app("tok", "delete from public.project_members where id = 'm1'"); check(ok and db.must("select count(*) from public.project_members") == "0", "taking somebody off a team still works", e)
    ok, _, e = db.app("tok", "update public.tasks set title = 'New' where id = 't1'"); check(ok and db.must("select title from public.tasks") == "New", "changing a record still works", e)
    r = db.rpc("tok", "gid_sa_delete('a1', 'test')"); check(db.must("select count(*) from public.site_assessments") == "0", "Delete forever of a removed site assessment still works", r)
    db.must("create table public.new_one (id text primary key)"); check(db.must("select has_table_privilege('anon', 'public.new_one', 'delete')") == "f", "new tables are closed too")
    own = db.must("select coalesce(string_agg(proname, ' '), '') from pg_proc where pronamespace = 'public'::regnamespace and not prosecdef and prosrc ~* 'delete\\s+from\\s+public'"); check(own == "", "no database function deletes with the person's own rights", own)
    db.must("drop table public.new_one"); ok, _, e = db.run(read("undo-v139.sql")); now = set(db.must(DEL).split()); later = {"site_forms", "mob_plans"}; check(ok and now == was - later, "undo-v139.sql puts it back as it was", now ^ was)   # later = tables made after v139, never opened for deleting
finally: db.stop()
app = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read(); used = set(re.findall(r'Store\.remove\("(\w+)"', app))
check(used - {"site_assessments"} == KEEP, "the app deletes only from these two lists", used)   # site_assessments: only in the demo on the device
print("\n%s" % ("ALL PASS" if not fails else "%d FAILED" % len(fails))); sys.exit(1 if fails else 0)
