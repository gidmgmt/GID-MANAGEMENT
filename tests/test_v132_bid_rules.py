"""v132: who may read and change Bidding org charts in the database (supabase/update-v132.sql, undo-v132.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v132_bid_rules.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s31": ("QS", ""), "s30": ("ENG", "DOC,BACKUPADMIN"), "s02": ("PM", "PM"), "s13": ("SITE", ""), "s18": ("DESIGN", "HEAD"), "s34": ("FIN", ""), "s35": ("ADMIN", "HR")}
db = PG()
try:
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855120000%s', 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');" % (s, s, g, t, s[1:], s, s) for s, (g, t) in STAFF.items()))
    T = {}
    for s in STAFF:
        T[s] = "tok-" + s + "-" + "x" * 40
    r = {s: db.rpc(None, "gid_sign_in('0120000%s', 'Pass1234', '')" % s[1:]) for s in STAFF}
    check(all(x.get("token") for x in r.values()), "everyone signs in", r); T = {s: x.get("token") for s, x in r.items()}
    def q(s, sql): return db.app(T.get(s), sql)
    def add(s, i, more=""): return q(s, "insert into public.bid_charts (id, name, md_id, pm_id, team, author_id%s) values ('%s', 'School', 's01', 's02', '[\"s13\"]', 's99'%s)" % (", chart_no" if more else "", i, more))

    for n in (1, 2):
        ok, out, e = db.run(read("update-v132.sql")); check(ok and out.split("\n")[-1] in ("1|2", "1|4"), "update-v132.sql runs again (time %d)" % n, out + e)
    for i, s in enumerate(("s31", "s30", "s01")): ok, o, e = add(s, "b%d" % i, ", 'BOC-2026-0001'"); check(ok, s + " makes a chart", e)
    nos = db.must("select string_agg(chart_no, ',' order by chart_no) from public.bid_charts").split(","); check(len(set(nos)) == 3, "three charts, three numbers", nos)
    check(db.must("select string_agg(author_id, ',' order by id) from public.bid_charts") == "s31,s30,s01", "the maker is the signed-in person, not the name sent")
    for s in ("s02", "s13", "s18", "s34", "s35", None):
        check(q(s, "select count(*) from public.bid_charts")[1] in ("0", ""), "%s reads nothing" % s); check(not add(s, "x" + str(s))[0], "%s cannot make one" % s)
        check(not q(s, "update public.bid_charts set name = 'x' where id = 'b0' returning 1")[1], "%s cannot change one" % s)
    ok, o, e = q("s30", "update public.bid_charts set layout = '[{\"g\":\"SITE\",\"rows\":[[\"s13\"]]}]', author_id = 's30', chart_no = 'X' where id = 'b0' returning author_id || chart_no || updated_by"); check(ok and o == "s31" + db.must("select chart_no from public.bid_charts where id='b0'") + "s30" and "X" not in o, "another of the three saves the layout; maker and number stay", o + e)
    check(q("s31", "update public.bid_charts set layout = null where id = 'b0' returning 1")[1] == "1" and not q("s31", "update public.bid_charts set layout = '{}' where id = 'b0'")[0], "layout: empty is fine, something else is refused")
    for n in (1, 2): ok, out, e = db.run(read("update-v147.sql")); check(ok and out.endswith("1|t"), "update-v147.sql runs again (time %d)" % n, out + e)
    def phones(v): return q("s31", "update public.bid_charts set phones = %s where id = 'b0' returning 1" % v)
    check(phones("""'{"s13": "+855 12 (0) 34-5/6", "s02": ""}'""")[1] == "1" and phones("null")[1] == "1", "phone numbers: a number, an empty one and none are fine")
    check(not any(phones(v)[0] for v in ("""'["1"]'""", """'{"s13": "call me"}'""", """'{"s13": 12}'""", """'{"s13": "%s"}'""" % ("1" * 41))), "phone numbers: anything else is refused")
    check(q("s13", "update public.bid_charts set phones = '{}' returning 1")[1] == "", "site staff cannot change them")
    for n in (1, 2): ok, out, e = db.run(read("update-v149.sql")); check(ok and out.endswith("1|t"), "update-v149.sql runs again (time %d)" % n, out + e)
    def plan(v): return q("s31", "update public.bid_charts set plan = %s where id = 'b0' returning 1" % v)
    check(plan("""'{"on": true, "start": "2027-03", "n": 24, "people": {"s13": {"m": "full", "on": "111"}}}'""")[1] == "1" and plan("null")[1] == "1", "team schedule: a good one and none are fine")
    check(not any(plan(v)[0] for v in ("'[]'", """'{"start": "2027-13"}'""", """'{"n": 25}'""", """'{"people": []}'""", "jsonb_build_object('x', repeat('y', 21000))")), "team schedule: anything else is refused")
    check(not phones("""'["1"]'""")[0], "the phone numbers are still checked")
    check(not q("s31", "delete from public.bid_charts where id = 'b0'")[0], "nothing can be deleted")
    check(q("s31", "update public.bid_charts set removed_at = now(), removed_by = 's01' where id = 'b0' returning removed_by")[1] == "s31" and not q("s31", "update public.bid_charts set removed_at = null where id = 'b0'")[0], "Remove keeps who did it and is final")
    check(db.must("select count(*) from public.notifications") == "0" and db.must("select count(*) from public.project_members") == "0", "no alert and no project team line")
    ok, o, e = db.run(read("undo-v132.sql")); check(ok and not q("s31", "select 1 from public.bid_charts")[0] and db.must("select count(*) from public.bid_charts") == "3", "undo closes the page and keeps the charts", e)
    db.must(read("update-v26.sql")); check(db.must("select count(*) from pg_policies where tablename = 'bid_charts'") == "0", "running update-v26.sql again does not open it")
    db.must(read("update-v132.sql")); check(q("s31", "select count(*) from public.bid_charts")[1] == "3", "update-v132.sql opens it again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
