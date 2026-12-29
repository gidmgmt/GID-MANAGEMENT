"""v150: what the database checks on Site forms (supabase/update-v150.sql, undo-v150.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v150_form_rules.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s03": ("PM", ""), "s04": ("PM", ""), "s12": ("SITE", ""), "s20": ("DESIGN", ""), "s30": ("ENG", "DOC,BACKUPADMIN"), "s34": ("FIN", ""), "s39": ("ADMIN", "PROC")}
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
    def add(s, i, no="RFI-HOTEL-001", st="PM to check", pid="p1", typ="RFI", rounds=None): return q(s, "insert into public.site_forms (id, form_type, form_no, project_id, subject, body, status, rounds, history, raised_by) values ('%s', '%s', '%s', '%s', 'S', 'B', '%s', %s, '[{}]', 's99')" % (i, typ, no, pid, st, J(rounds or [])))
    def st(s, i, to, rounds=None, more=""): return q(s, "update public.site_forms set status = '%s'%s%s where id = '%s' returning status" % (to, ", rounds = " + J(rounds) if rounds is not None else "", more, i))
    for n in (1, 2):
        ok, out, e = db.run(read("update-v150.sql")); check(ok and out.endswith("1|4"), "update-v150.sql runs again (time %d)" % n, out + e)
    ok, o, e = add("s12", "f1"); check(ok, "a site engineer makes an RFI", e); add("s20", "f2"); add("s39", "f3", "RFA-HOTEL-001", typ="RFA")
    check(db.must("select string_agg(form_no || ' ' || raised_by, ',' order by id) from public.site_forms") == "RFI-HOTEL-001 s12,RFI-HOTEL-002 s20,RFA-HOTEL-001 s39", "own number each, the maker is the signed-in person")
    check(not add("s34", "x1")[0] and not add(None, "x2")[0], "Finance and people who are not signed in cannot make one")
    check(q(None, "select count(*) from public.site_forms")[1] in ("0", ""), "nobody reads without a sign-in")
    check(not add("s12", "x3", st="Ready to hand over")[0] and not add("s04", "x4", st="Ready to hand over")[0] and add("s03", "f4", "RFI-HOTEL-009", st="Ready to hand over")[0], "only the project's own PM skips the check")
    check(not add("s12", "x5", "ABC-1")[0] and not add("s12", "x6", pid="zz")[0] and not add("s12", "x7", rounds=[{"n": 1}])[0], "wrong number, project or trips are refused")
    check(not st("s12", "f1", "Ready to hand over")[0] and not st("s04", "f1", "Ready to hand over")[0] and not st("s12", "f1", "Closed")[0], "the maker and another project's PM cannot check it; steps cannot be jumped")
    check(st("s03", "f1", "Ready to hand over")[0], "the project's PM checks it")
    out1 = {"n": 1, "rev": 0, "to": "Client", "name": "Mr. A", "out_on": "2026-12-29"}; bk = dict(out1, back_on="2026-12-30", res="More", answer="x", files=[{"url": "gd:1"}])
    B2 = lambda s: q(s, "update public.site_forms set body = 'B', subject = 'S2' where id = 'f1'")[0]
    check(not B2("s12") and B2("s03"), "after the check only the PM changes the text")
    check(not st("s12", "f1", "Paper outside", [])[0] and st("s12", "f1", "Paper outside", [out1])[0], "the paper goes out only with the name of the person who takes it")
    check(not q("s03", "update public.site_forms set body = 'other' where id = 'f1'")[0] and not q("s12", "update public.site_forms set answer = 'fake' where id = 'f1'")[0] and q("s12", "update public.site_forms set reminded_at = current_date where id = 'f1'")[0], "while the paper is outside its text and answer cannot change")
    check(not st("s12", "f1", "Answered", [out1])[0] and not st("s12", "f1", "Answered", [dict(bk, files=[])])[0], "no answer without the signed paper")
    check(not st("s12", "f1", "To correct", [])[0] and st("s12", "f1", "To correct", [bk])[0], "a trip cannot be removed; back with the scan is saved")
    check(not q("s12", "update public.site_forms set rounds = %s where id = 'f1'" % J([dict(bk, answer="changed")]))[0], "a finished trip cannot change")
    check(not q("s12", "update public.site_forms set history = '[]' where id = 'f1'")[0], "the history cannot be made shorter")
    ok, o, e = q("s12", "update public.site_forms set form_no = 'X', raised_by = 's20', project_id = 'p2', body = 'B2' where id = 'f1' returning form_no || raised_by || project_id || body"); check(o == "RFI-HOTEL-001s12p1B2", "the text can be corrected, not the number, maker or project", (o, e))
    check(not st("s12", "f1", "Ready to hand over")[0] and st("s12", "f1", "PM to check")[0] and st("s01", "f1", "With design team")[0], "corrected goes to the PM again; the MD can do every step")
    ans = dict(out1, n=2, inside=True, back_on="2026-12-31", answer="Build it so"); check(not st("s20", "f1", "Answered", [bk])[0] and st("s20", "f1", "Answered", [bk, ans])[0], "the design team answers with words")
    check(not st("s20", "f1", "Closed")[0] and st("s12", "f1", "Closed")[0], "the person who asked closes it")
    check(not q("s01", "update public.site_forms set body = 'x' where id = 'f1'")[0], "a finished form is closed for changes, also for the MD")
    check(not q("s01", "delete from public.site_forms where id = 'f1'")[0], "nothing can be deleted from the app")
    db.must("insert into public.site_forms (id, form_type, form_no, project_id, subject, body, status) values ('f9', 'RFI', 'RFI-SHOP-001', 'p2', 'S', 'B', 'Closed'); update public.projects set archived_on = current_date - 400 where id = 'p2'")
    db.must("select private.gid_closeout_project_do('p2', 's01', 'old', 'pkg')"); check(db.must("select count(*) from public.site_forms where project_id = 'p2'") == "0", "close-out of a project takes its forms along")
    check(db.must("select en || '|' || code from private.tg_module('forms', 'site_forms')") == "Site forms|forms", "Telegram names the module")
    check("site_forms" in db.must("select string_agg(tbl, ',') from private.backup_tables()"), "the nightly backup has the table")
    db.must(read("update-v26.sql")); check(q("s12", "select count(*) from public.site_forms")[1] == "4" and q(None, "select count(*) from public.site_forms")[1] in ("0", ""), "running update-v26.sql again keeps the rule")
    ok, o, e = db.run(read("undo-v150.sql")); check(ok and not q("s12", "select 1 from public.site_forms")[0] and db.must("select count(*) from public.site_forms") == "4", "undo closes it and keeps the forms", e)
    db.must(read("update-v150.sql")); check(q("s12", "select count(*) from public.site_forms")[1] == "4", "update-v150.sql opens it again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
