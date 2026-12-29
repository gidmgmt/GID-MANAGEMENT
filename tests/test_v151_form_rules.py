"""v151: what the database checks on INS, SI and EOT (supabase/update-v151.sql, undo-v151.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v151_form_rules.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s03": ("PM", ""), "s04": ("PM", ""), "s12": ("SITE", ""), "s20": ("DESIGN", ""), "s30": ("ENG", "DOC,BACKUPADMIN"), "s34": ("FIN", ""), "s39": ("ADMIN", "PROC"), "s29": ("ENG", "QAQC"), "s31": ("QS", "")}
db = PG()
try:
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855120000%s', 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');" % (s, s, g, t, s[1:], s, s) for s, (g, t) in STAFF.items()))
    db.must("insert into public.projects (id, code, name, pm_id, status) values ('p1', 'GID-HOTEL-001', 'Hotel', 's03', 'Active'), ('p2', 'GID-SHOP-002', 'Shop', 's04', 'Active'); insert into public.project_members (id, project_id, staff_id, role) values ('m1', 'p1', 's12', 'Site Engineer');")
    T = {s: db.rpc(None, "gid_sign_in('0120000%s', 'Pass1234', '')" % s[1:]).get("token") for s in STAFF}
    check(sum(1 for x in T.values() if x) >= 6, "people sign in", T)
    def tok(s):
        if s and not T.get(s): T[s] = "tok-" + s + "-" + "x" * 40; db.must("insert into private.sessions (token_hash, staff_id) select encode(extensions.digest('%s', 'sha256'), 'hex'), '%s'" % (T[s], s))
        return T.get(s)
    def q(s, sql): return db.app(tok(s), sql)
    J = lambda x: "'" + json.dumps(x).replace("'", "''") + "'::jsonb"
    IT = {"list": "rebar", "kind": "Rebar", "before": "concrete", "items": ["a", "b"], "on": "2027-01-05", "at": "09:00", "checks": []}
    def add(s, i, typ, no, st, det, pid="p1"): return q(s, "insert into public.site_forms (id, form_type, form_no, project_id, subject, body, status, details, rounds, history, raised_by) values ('%s', '%s', '%s', '%s', 'S', 'B', '%s', %s, '[]', '[{}]', 's99')" % (i, typ, no, pid, st, J(det)))
    def st(s, i, to, det=None, rounds=None): return q(s, "update public.site_forms set status = '%s'%s%s where id = '%s' returning status" % (to, ", details = " + J(det) if det is not None else "", ", rounds = " + J(rounds) if rounds is not None else "", i))[0]
    def seen(s, i): return q(s, "select count(*) from public.site_forms where id = '%s'" % i)[1] == "1"
    db.must("update public.app_settings set value = '{\"on\": true}' where key = 'price_block'")
    for n in (1, 2):
        ok, out, e = db.run(read("update-v151.sql")); check(ok and out.endswith("2|4|t"), "update-v151.sql runs again (time %d)" % n, out + e)
    out1 = lambda n, r: {"n": n, "rev": r, "to": "Client", "name": "Mr. A", "out_on": "2026-12-29"}; back = lambda t, **k: dict(t, back_on="2026-12-30", answer="x", files=[{"url": "gd:1"}], **k)
    ck = lambda *v: dict(IT, checks=[{"v": x, "t": ""} for x in v])
    # INS
    check(add("s12", "i1", "INS", "INS-HOTEL-001", "GID to check", IT)[0] and not add("s12", "x1", "INS", "INS-HOTEL-002", "Ready to hand over", IT)[0] and not add("s03", "x2", "INS", "INS-HOTEL-002", "Ready to hand over", IT)[0] and not add("s12", "x3", "INS", "INS-HOTEL-002", "GID to check", {})[0], "an INS starts with the GID check, also for the PM, and needs its list")
    check(not st("s12", "i1", "Ready to hand over", ck("y", "y")) and not st("s04", "i1", "Ready to hand over", ck("y", "y")) and not q("s12", "update public.site_forms set details = %s where id = 'i1'" % J(ck("y", "y")))[0], "site and another project's PM cannot pass the check or fill in the list")
    check(not st("s29", "i1", "Ready to hand over", ck("y", "")) and not st("s29", "i1", "Ready to hand over", ck("y")) and not st("s29", "i1", "Ready to hand over", ck("y", "n")) and not st("s29", "i1", "Ready to hand over"), "every line must be answered and OK")
    check(st("s29", "i1", "To correct", ck("y", "n")) and not st("s12", "i1", "Ready to hand over") and st("s12", "i1", "GID to check") and st("s29", "i1", "Ready to hand over", ck("y", "x")), "not OK goes back to site, then the inspector passes it")
    check(not q("s03", "update public.site_forms set body = 'other' where id = 'i1'")[0], "after the check the text cannot change, also not by the PM")
    check(st("s12", "i1", "Paper outside", None, [out1(1, 0)]) and not st("s12", "i1", "Passed", None, [out1(1, 0)]) and not st("s12", "i1", "To correct", dict(ck("y", "n"), kind="Other"), [back(out1(1, 0), res="F")]), "no result without the signed paper; only the ticks change when it failed")
    check(st("s12", "i1", "To correct", ck("y", "n"), [back(out1(1, 0), res="F")]) and st("s12", "i1", "GID to check") and st("s03", "i1", "Ready to hand over", ck("y", "y")) and st("s12", "i1", "Paper outside", None, [back(out1(1, 0), res="F"), out1(2, 1)]) and st("s12", "i1", "Passed", None, [back(out1(1, 0), res="F"), back(out1(2, 1), res="P")]) and not st("s01", "i1", "GID to check"), "failed, corrected, passed, then closed for changes")
    # SI
    SI = {"from": "Client", "cost": "", "time": ""}; yes = dict(SI, cost="Yes", time="No")
    check(add("s12", "s1", "SI", "SI-HOTEL-001", "PM to check", SI)[0] and not st("s12", "s1", "Ready to hand over", yes) and not st("s03", "s1", "Ready to hand over") and st("s03", "s1", "Ready to hand over", yes), "only the PM lets an SI go out, with cost and time answered")
    check(st("s12", "s1", "Paper outside", None, [out1(1, 0)]) and not st("s12", "s1", "Passed", None, [back(out1(1, 0))]) and st("s12", "s1", "Confirmed", None, [back(out1(1, 0), res="Y")]), "an SI ends with its own answers")
    # EOT
    E = {"cause": "Other", "since": "2026-12-01", "lost": 4, "proof": []}; C = dict(E, days=6, cost=1250.5, finish="2027-03-01")
    check(not add("s12", "x4", "EOT", "EOT-HOTEL-001", "QS to count", E)[0] and not add("s30", "x5", "EOT", "EOT-HOTEL-001", "QS to count", E)[0] and not add("s03", "x6", "EOT", "EOT-HOTEL-001", "QS to count", C)[0] and add("s03", "e1", "EOT", "EOT-HOTEL-001", "QS to count", E)[0] and add("s31", "e2", "EOT", "EOT-HOTEL-002", "QS to count", E)[0], "a PM or a QS makes an EOT, without days and cost")
    check(not st("s03", "e1", "MD to approve", C) and not st("s31", "e1", "MD to approve") and not st("s31", "e1", "Ready to hand over", C) and st("s31", "e1", "MD to approve", C), "only a QS counts, and the MD step cannot be skipped")
    check(not st("s31", "e1", "Ready to hand over") and not st("s03", "e1", "Ready to hand over") and not q("s31", "update public.site_forms set details = %s where id = 'e1'" % J(dict(C, days=60)))[0] and st("s01", "e1", "Ready to hand over"), "only the MD approves, the numbers stay")
    check(not q("s31", "update public.site_forms set details = %s where id = 'e1'" % J(dict(C, days=60)))[0] and not q("s03", "update public.site_forms set details = %s where id = 'e1'" % J(dict(C, days=60)))[0], "after the approval nobody changes the numbers")
    t = out1(1, 0); check(st("s30", "e1", "Paper outside", None, [t]) and not st("s30", "e1", "PM to confirm", None, [back(t, res="G")]) and not st("s30", "e1", "PM to confirm", None, [back(t, res="G", got=9)]) and st("s30", "e1", "PM to confirm", None, [back(t, res="GP", got=5)]), "the days granted are written, not more than asked")
    m = dict(C, moved_from="2027-03-01", moved_to="2027-03-06"); check(not st("s31", "e1", "Granted in part", m) and not st("s03", "e1", "Granted in part", dict(m, days=1)) and st("s03", "e1", "Granted in part", m), "the PM confirms the new finish date")
    check(not seen("s12", "e1") and not seen("s20", "e1") and seen("s12", "i1") and seen("s30", "e1") and seen("s03", "e1") and seen("s31", "e1"), "site and design cannot read an EOT while prices are hidden")
    q("s12", "update public.site_forms set status = 'Cancelled' where id = 'e2'"); check(db.must("select status from public.site_forms where id = 'e2'") == "QS to count", "nor change one")
    db.must("update public.app_settings set value = '{\"on\": false}' where key = 'price_block'"); check(seen("s12", "e1"), "with prices open they can read it")
    check(add("s12", "r1", "RFI", "RFI-HOTEL-001", "PM to check", {})[0] and not st("s29", "r1", "Ready to hand over") and st("s03", "r1", "Ready to hand over"), "RFI works as before; the inspector is not the PM")
    # the checklists and the days of the contract
    ls = "insert into public.app_settings (id, key, value) values ('set-ins_lists', 'ins_lists', '{}')"; check(not q("s12", ls)[0] and not q("s03", ls)[0] and q("s29", ls)[0] and q("s01", "update public.app_settings set value = '{\"a\": 1}' where key = 'ins_lists' returning 1")[1] == "1" and not q("s29", "update public.app_settings set value = '{}' where key = 'permissions' or key = 'price_block' returning 1")[1], "only the inspector, the MD and the System Admin change the checklists, the inspector nothing else")
    check(q("s03", "update public.projects set eot_days = 14 where id = 'p1'")[0] and db.must("select eot_days from public.projects where id = 'p1'") == "14" and '"eot_days": 14' in q("s03", "select public.gid_price_rows('projects')")[1], "days for a delay on the project")
    db.must(read("update-v26.sql")); check(q(None, "select count(*) from public.site_forms")[1] in ("0", ""), "running update-v26.sql again keeps the rule")
    db.must("update public.app_settings set value = '{\"on\": true}' where key = 'price_block'"); check(not seen("s12", "e1"), "and the EOT stays hidden")
    db.must(read("update-v150.sql")); ok, o, e = db.run(read("undo-v151.sql")); check(ok and not seen("s01", "i1") and not seen("s01", "e1") and seen("s12", "r1") and db.must("select count(*) from public.site_forms") == "5", "undo closes INS, SI and EOT, keeps them, and RFI goes on", e)
    check(not q("s29", "update public.app_settings set value = '{\"b\": 1}' where key = 'ins_lists' returning 1")[1], "undo takes the checklist right back")
    db.must(read("update-v151.sql")); check(seen("s01", "i1") and not seen("s12", "e1"), "update-v151.sql opens them again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
