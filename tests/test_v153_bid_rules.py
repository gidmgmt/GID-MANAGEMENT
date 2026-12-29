"""v153: what the database checks on site mobilization plans of bidding projects (supabase/update-v153.sql, undo-v153.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v153_bid_rules.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s03": ("PM", ""), "s04": ("PM", ""), "s12": ("SITE", ""), "s31": ("QS", ""), "s34": ("FIN", "")}
db = PG()
try:
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '');"
                    "insert into private.accounts (id, login_phone, full_name, pass_hash, staff_id, status) values (gen_random_uuid(), '855120000%s', 'N%s', 'x', '%s', 'active');" % (s, s, g, t, s[1:], s, s) for s, (g, t) in STAFF.items()))
    db.must("insert into public.projects (id, code, name, pm_id, status) values ('p1', 'GID-HOTEL-001', 'Hotel', 's03', 'Active')")
    T = {}
    def q(s, sql):
        if s and not T.get(s): T[s] = "tok-" + s + "-" + "x" * 40; db.must("insert into private.sessions (token_hash, account_id, expires_at) select encode(extensions.digest('%s', 'sha256'), 'hex'), id, now() + interval '1 day' from private.accounts where staff_id = '%s'" % (T[s], s))
        return db.app(T.get(s), sql)
    J = lambda x: "'" + json.dumps(x).replace("'", "''") + "'::jsonb"
    PLAN = {"items": [{"id": "a", "k": "office", "x": 1, "y": 1}]}
    def add(s, i, bid="Tower", chk="s04", pid=""): return q(s, "insert into public.mob_plans (id, plan_no, project_id, bid_name, checker, title, status, plan) values ('%s', 'MOB-BID-001', '%s', '%s', '%s', 'T', 'Draft', %s)" % (i, pid, bid, chk, J(PLAN)))
    def up(s, i, x): ok, out, e = q(s, "update public.mob_plans set %s where id = '%s' returning 1" % (x, i)); return ok and out.startswith("1")
    val = lambda i, c: db.must("select %s from public.mob_plans where id = '%s'" % (c, i))
    for n in (1, 2):
        ok, out, e = db.run(read("update-v153.sql")); check(ok and out.endswith("3|1|4"), "update-v153.sql runs again (time %d)" % n, out + e)
    ok, o, e = add("s31", "b1"); check(ok and add("s12", "b2")[0], "QS and a site engineer make a bidding plan", e)
    check(val("b2", "plan_no") == "MOB-BID-002", "each has its own number")
    check(not add("s34", "x1")[0] and not add(None, "x2")[0], "Finance and people who are not signed in cannot")
    check(not add("s31", "x3", bid=" ")[0] and not add("s31", "x4", chk="")[0], "a bid needs a name and somebody who checks it")
    check(not add("s31", "x5", pid="p1")[0], "QS cannot make a plan of an awarded project")
    check(add("s12", "n1", pid="p1")[0] and val("n1", "coalesce(bid_name, checker, 'none')") == "none", "a plan of a project keeps no bid details")
    check(up("s31", "b1", "bid_name = 'Tower 2', edit_n = 2") and not up("s31", "b1", "bid_name = '', edit_n = 3"), "the name can be corrected, never emptied")
    check(up("s31", "b1", "status = 'PM to check'") and not up("s31", "b1", "status = 'Ready to hand over'") and not up("s03", "b1", "status = 'Ready to hand over'"), "only the chosen PM checks it, not QS and not another PM")
    check(not up("s31", "b1", "checker = 's03', edit_n = 3"), "nobody changes who checks after it was sent")
    check(up("s04", "b1", "status = 'Ready to hand over'") and val("b1", "checked_by") == "s04", "the chosen PM checks it")
    r1 = {"n": 1, "name": "Mr. A", "snap": {"plan": PLAN}}
    check(not up("s04", "b1", "status = 'Paper outside', rounds = " + J([r1])) and not up("s04", "b1", "setup = " + J({"a": {"on": True}})), "no paper trip and nothing set up on site before the award")
    check(not up("s31", "b1", "project_id = 'zz'") and not up("s34", "b1", "project_id = 'p1'") and not up("s31", "b1", "project_id = 'p1', plan = '{}', edit_n = 3"), "it moves only to a real project, and the drawing stays the same")
    check(up("s31", "b1", "project_id = 'p1', status = 'Paper outside'") and val("b1", "project_id || status || plan_no || bid_name || checker") == "p1PM to checkMOB-BID-001Tower 2s04", "GID won: in the project, to be checked again, same number", val("b1", "status"))
    check(not up("s31", "b1", "status = 'Cancelled'") and not up("s04", "b1", "status = 'Ready to hand over'") and up("s03", "b1", "status = 'Ready to hand over'"), "now only the PM of that project checks it, and QS only reads")
    up("s12", "b1", "project_id = ''"); check(val("b1", "project_id") == "p1", "it never goes back to a bid")
    check(up("s12", "b1", "status = 'Paper outside', rounds = " + J([r1])) and up("s12", "b1", "setup = " + J({"a": {"on": True}})), "then the normal steps go on")
    check(up("s01", "b2", "status = 'Ready to hand over'") and up("s01", "b2", "status = 'Cancelled'") and not up("s12", "b2", "project_id = 'p1'"), "the MD can always check; a cancelled bid does not move")
    n = db.must("select count(*) from public.mob_plans")
    db.must(read("update-v152.sql")); ok, o, e = db.run(read("undo-v153.sql")); check(ok and q("s12", "select count(*) from public.mob_plans")[1] == str(int(n) - 1), "undo hides only the bidding plans", e)
    db.must(read("update-v153.sql")); check(q("s12", "select count(*) from public.mob_plans")[1] == n, "update-v153.sql opens them again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
