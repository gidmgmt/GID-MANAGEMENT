"""v152: what the database checks on site mobilization plans (supabase/update-v152.sql, undo-v152.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v152_plan_rules.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s03": ("PM", ""), "s04": ("PM", ""), "s12": ("SITE", ""), "s20": ("DESIGN", ""), "s30": ("ENG", "DOC,BACKUPADMIN"), "s31": ("QS", ""), "s34": ("FIN", "")}
db = PG()
try:
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '');"
                    "insert into private.accounts (id, login_phone, full_name, pass_hash, staff_id, status) values (gen_random_uuid(), '855120000%s', 'N%s', 'x', '%s', 'active');" % (s, s, g, t, s[1:], s, s) for s, (g, t) in STAFF.items()))
    db.must("insert into public.projects (id, code, name, pm_id, status) values ('p1', 'GID-HOTEL-001', 'Hotel', 's03', 'Active'), ('p2', 'GID-SHOP-002', 'Shop', 's04', 'Active'); insert into public.project_members (id, project_id, staff_id, role) values ('m1', 'p1', 's12', 'Site Engineer');")
    T = {}
    def tok(s):
        if s and not T.get(s): T[s] = "tok-" + s + "-" + "x" * 40; db.must("insert into private.sessions (token_hash, account_id, expires_at) select encode(extensions.digest('%s', 'sha256'), 'hex'), id, now() + interval '1 day' from private.accounts where staff_id = '%s'" % (T[s], s))
        return T.get(s)
    def q(s, sql): return db.app(tok(s), sql)
    J = lambda x: "'" + json.dumps(x).replace("'", "''") + "'::jsonb"
    PLAN = {"items": [{"id": "a", "k": "office", "x": 1, "y": 1}]}; P2 = {"items": [{"id": "a", "k": "office", "x": 2, "y": 2}]}
    def add(s, i, no="MOB-HOTEL-001", st="Draft", pid="p1", plan=PLAN, rounds=None): return q(s, "insert into public.mob_plans (id, plan_no, project_id, title, status, plan, rounds, raised_by, edit_n) values ('%s', '%s', '%s', 'T', '%s', %s, %s, 's99', 7)" % (i, no, pid, st, J(plan), J(rounds or [])))
    def st(s, i, to, rounds=None, more=""): return q(s, "update public.mob_plans set status = '%s'%s%s where id = '%s' returning status" % (to, ", rounds = " + J(rounds) if rounds is not None else "", more, i))
    def draw(s, i, plan, n): return q(s, "update public.mob_plans set plan = %s, edit_n = %d where id = '%s' returning edit_n" % (J(plan), n, i))
    val = lambda i, c: db.must("select %s from public.mob_plans where id = '%s'" % (c, i))
    for n in (1, 2):
        ok, out, e = db.run(read("update-v152.sql")); check(ok and out.endswith("1|4"), "update-v152.sql runs again (time %d)" % n, out + e)
    ok, o, e = add("s12", "a1"); check(ok, "a site engineer makes a plan", e); add("s20", "a2")
    check(db.must("select string_agg(plan_no || ' ' || raised_by || ' ' || edit_n, ',' order by id) from public.mob_plans") == "MOB-HOTEL-001 s12 1,MOB-HOTEL-002 s20 1", "own number each, the maker is the signed-in person")
    check(not any(add(s, "x" + str(s))[0] for s in ("s31", "s34", None)), "QS, Finance and people who are not signed in cannot make one")
    check(q(None, "select count(*) from public.mob_plans")[1] in ("0", ""), "nobody reads without a sign-in")
    check(not add("s03", "x3", st="Ready to hand over")[0] and not add("s12", "x5", "ABC-1")[0] and not add("s12", "x6", pid="zz")[0] and not add("s12", "x7", rounds=[{"n": 1}])[0], "a new plan starts as a draft, with a good number and project")
    check(draw("s12", "a1", P2, 2)[0] and not draw("s20", "a1", PLAN, 2)[0], "a save on top of somebody else's newer drawing is refused")
    check(not q("s12", "update public.mob_plans set base = %s, edit_n = 3 where id = 'a1'" % J({"ref": "data:" + "x" * 4000}))[0], "the picture itself never goes into the table")
    check(not st("s12", "a1", "Ready to hand over")[0] and not st("s04", "a1", "Ready to hand over")[0] and not st("s12", "a1", "Approved")[0] and st("s12", "a1", "PM to check")[0], "the maker sends it to the PM; steps cannot be jumped")
    check(not draw("s12", "a1", PLAN, 3)[0] and draw("s03", "a1", PLAN, 3)[0] and not draw("s04", "a1", P2, 4)[0], "with the PM only the project's PM changes the drawing")
    check(not q("s12", "update public.mob_plans set setup = %s where id = 'a1'" % J({"a": {"on": True}}))[0], "nothing is ticked on site before the PM check")
    check(not st("s12", "a1", "Ready to hand over")[0] and st("s03", "a1", "Ready to hand over", more=", checked_by = 's01'")[0] and val("a1", "checked_by") == "s03", "only the project's PM checks it, with his own name")
    r1 = {"n": 1, "rev": 0, "to": "Client", "name": "Mr. A", "out_on": "2026-12-29", "snap": {"plan": PLAN}}; bk = dict(r1, back_on="2026-12-30", res="C", answer="x", files=[{"url": "gd:1"}])
    check(not st("s12", "a1", "Paper outside", [])[0] and not st("s12", "a1", "Paper outside", [dict(r1, snap={"plan": P2})])[0] and st("s12", "a1", "Paper outside", [r1])[0], "the paper goes out with a name and the same plan as in the system")
    check(q("s12", "update public.mob_plans set setup = %s where id = 'a1'" % J({"a": {"on": True, "by": "s01"}}))[0] and q("s20", "update public.mob_plans set setup = %s where id = 'a1'" % J({"b": {"on": True}}))[0]
          and db.must("select setup -> 'a' ->> 'by' || (setup -> 'b' ->> 'by') || (setup -> 'a' ? 'at')::text from public.mob_plans where id = 'a1'") == "s12s20true", "ticks of two people are both kept, each with the real name and time")
    check(not draw("s03", "a1", P2, 4)[0] and q("s03", "update public.mob_plans set reminded_at = current_date where id = 'a1'")[0], "while the paper is outside the drawing cannot change")
    check(not st("s12", "a1", "Approved", [r1])[0] and not st("s12", "a1", "Approved", [dict(bk, files=[])])[0], "no answer without the signed paper")
    check(not st("s12", "a1", "To correct", [])[0] and not st("s12", "a1", "To correct", [dict(bk, snap={"plan": P2})])[0] and st("s12", "a1", "To correct", [bk])[0] and val("a1", "rev") == "1", "back with the scan to correct: next revision; trip and its plan stay as they were")
    check(not q("s12", "update public.mob_plans set rounds = %s where id = 'a1'" % J([dict(bk, answer="changed")]))[0] and not q("s12", "update public.mob_plans set rev = 0, history = '[]', plan_no = 'X' where id = 'a1' returning rev")[1] == "0", "a finished trip and the revision cannot change")
    r2 = dict(r1, n=2, rev=1, snap={"plan": P2}); b2 = dict(r2, back_on="2026-12-31", res="A", files=[{"url": "gd:2"}])
    check(draw("s12", "a1", P2, 4)[0] and st("s12", "a1", "PM to check")[0] and st("s01", "a1", "Ready to hand over")[0] and st("s30", "a1", "Paper outside", [bk, r2])[0] and st("s30", "a1", "Approved", [bk, b2])[0], "corrected, checked by the MD, out again and approved")
    check(not draw("s01", "a1", PLAN, 5)[0] and st("s12", "a1", "Draft")[0] and val("a1", "rev") == "2" and draw("s12", "a1", PLAN, 5)[0], "an approved plan changes only as a new revision")
    check(st("s12", "a2", "PM to check")[0] is True and st("s20", "a2", "Cancelled")[0] and not draw("s03", "a2", P2, 2)[0], "a cancelled plan is closed")
    add("s12", "a3", "MOB-HOTEL-003", plan={"items": []}); check(not st("s12", "a3", "PM to check")[0], "an empty plan cannot be sent")
    check(not q("s01", "delete from public.mob_plans where id = 'a1'")[0], "nothing can be deleted from the app")
    db.must("insert into public.mob_plans (id, plan_no, project_id, title, status) values ('a9', 'MOB-SHOP-001', 'p2', 'S', 'Approved'); update public.projects set archived_on = current_date - 400 where id = 'p2'")
    db.must("select private.gid_closeout_project_do('p2', 's01', 'old', 'pkg')"); check(db.must("select count(*) from public.mob_plans where project_id = 'p2'") == "0", "close-out of a project takes its plans along")
    check(db.must("select en || '|' || code from private.tg_module('mob', 'mob_plans')") == "Site mobilization|mob", "Telegram names the module")
    check("mob_plans" in db.must("select string_agg(tbl, ',') from private.backup_tables()"), "the nightly backup has the table")
    db.must(read("update-v26.sql")); check(q("s12", "select count(*) from public.mob_plans")[1] == "3" and q(None, "select count(*) from public.mob_plans")[1] in ("0", ""), "running update-v26.sql again keeps the rule")
    ok, o, e = db.run(read("undo-v152.sql")); check(ok and not q("s12", "select 1 from public.mob_plans")[0] and db.must("select count(*) from public.mob_plans") == "3", "undo closes it and keeps the plans", e)
    db.must(read("update-v152.sql")); check(q("s12", "select count(*) from public.mob_plans")[1] == "3", "update-v152.sql opens it again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
