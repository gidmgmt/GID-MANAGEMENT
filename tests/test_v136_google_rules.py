"""v136: Google instead of the code from Telegram, database rules (supabase/update-v136.sql, undo-v136.sql) on a throw-away Postgres with the
whole schema. Never touches the live database. Skipped without PostgreSQL. Run: python3 tests/test_v136_google_rules.py
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": "MD,SYSADMIN", "s30": "BACKUPADMIN", "s35": "HR", "s13": ""}
db = PG(upto=136)
try:
    phone = {s: "0120000" + s[1:] for s in STAFF}
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', 'SITE', '%s', '9%s');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855' || substr('%s', 2), 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, t, s[1:], phone[s], s, s) for s, t in STAFF.items())
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1') on conflict (key) do update set value = excluded.value;")
    acc = {s: db.must("select id from private.accounts where staff_id = '%s'" % s) for s in STAFF}
    for n in (1, 2):
        ok, _, e = db.run(read("update-v136.sql")); check(ok, "update-v136.sql runs again (time %d)" % n, e)

    def ticket(p, sub): return db.must("select public.gid_oauth_ticket('%s', '%s', 'x', 'x', '', '')" % (p, sub))
    def pw(s, p="Pass1234", trust="", admin=""): return db.rpc(None, "gid_%ssign_in('%s', '%s', '', '%s', 'PC')" % (admin, phone[s], p, trust))
    def goog(ch, t): return db.rpc(None, "gid_sign_in_google('%s', '%s', '', 'PC')" % (ch, t))
    def one(p, sub): return db.rpc(None, "gid_oauth_sign_in('%s', '', '', 'PC')" % ticket(p, sub))
    def link(tok, p, sub, pass_="Pass1234"): return db.rpc(tok, "gid_oauth_link('%s', '%s', '%s')" % (tok, ticket(p, sub), pass_))
    def full(s, p="Pass1234", r=None):
        r = r or pw(s, p)
        if r.get("error") == "code":
            m = db.must("select body ->> 'text' from net.sent where body ->> 'chat_id' = '9%s' and body ->> 'text' like '%%sign-in code%%' order by id desc limit 1" % s[1:])
            r = db.rpc(None, "gid_sign_in_code('%s', '%s', '', 'PC')" % (r["challenge"], re.search(r"<code>(\d{6})</code>", m).group(1)))
        return r
    count = lambda q: int(db.must("select count(*) from " + q))
    clear = lambda: db.must("delete from private.sign_in_codes; delete from private.sign_in_log")

    # ---- nothing connected: as in version 130 ----
    r = pw("s01"); check(r["error"] == "code" and r["sent"] and r["google"] is False, "no Google connected: the button is not offered", r)
    check(goog(r["challenge"], ticket("google", "G01"))["error"] == "google_wrong", "somebody's unconnected Google does not count")
    md = full("s01", r=r); check(md["ok"], "the code from Telegram still works after that", md)
    hr = full("s35"); ba = full("s30")
    check(link(md["token"], "google", "G01")["ok"] and link(md["token"], "telegram", "T01")["ok"] and link(hr["token"], "google", "G35")["ok"] and link(ba["token"], "google", "G30")["ok"], "connected")

    # ---- password, then Google ----
    r = pw("s01"); check(r["error"] == "code" and r["google"] is True and "token" not in r, "password on a new device: Google is offered, nobody is in yet", r)
    t = ticket("google", "G01"); x = goog(r["challenge"], t); check(x["ok"] and x["staff_id"] == "s01" and x["trust"] and db.rpc(x["token"], "gid_session('%s')" % x["token"])["ok"], "password and Google: in", x)
    check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old" and goog(pw("s01")["challenge"], t)["error"] == "ticket_old", "request and proof each work once")
    check(pw("s01", trust=x["trust"])["ok"], "the device is known after that")
    check(count("public.audit_log where action = 'Google used instead of the code' and actor_id = 's01'") == 1 and count("public.notifications where to_id = 's01' and title like 'New sign-in%'") >= 1, "written in the activity log, and the person gets an alert")

    # ---- what must never work ----
    r = one("google", "G01"); check(r["error"] == "code" and r["google"] is False, "Google first: still the code", r)
    check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old" and goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old", "Google twice never opens anything: no password was typed")
    check(full("s01", r=r)["ok"], "Google and the code: in")
    r = pw("s01"); check(goog(r["challenge"], ticket("telegram", "T01"))["error"] == "google_wrong", "Telegram never replaces the code")
    check(goog(r["challenge"], ticket("google", "G35"))["error"] == "google_wrong", "another person's Google never does")
    check(goog(r["challenge"], "f" * 64)["error"] == "ticket_old" and goog("nonsense", ticket("google", "G01"))["error"] == "code_old", "made-up values open nothing")
    for _ in range(3): goog(r["challenge"], ticket("google", "G35"))
    check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old", "after five wrong ones: sign in again"); clear()
    r = pw("s01"); db.must("update private.sign_in_codes set created_at = now() - interval '11 minutes'"); check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old", "a request ends after 10 minutes")
    check(pw("s01", "bad")["error"] == "wrong", "wrong password: no request at all")
    for r_ in ("anon", "authenticated"):
        ok, _, e = db.run("set role %s; select private.ask_code(null, false, false, '', '', true)" % r_); check(not ok and "permission denied" in e, r_ + " cannot make a request itself")
    r = pw("s01"); db.must("update public.staff set left_on = current_date where id = 's01'"); check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old", "somebody who left cannot come in"); db.must("update public.staff set left_on = null where id = 's01'; update private.accounts set status = 'active' where staff_id = 's01'"); link(full("s01")["token"], "google", "G01")
    r = pw("s13"); check(r["ok"], "other staff: no second step, as before", r)

    # ---- lost phone: no Telegram, no paper ----
    db.must("update public.staff set telegram_chat_id = '' where id = 's30'"); clear(); r = pw("s30"); check(r["error"] == "code" and not r["sent"] and not r["backup"] and r["google"], "no Telegram and no backup codes: Google is offered", r)
    check(goog(r["challenge"], ticket("google", "G30"))["ok"], "and it lets them in")
    db.must("update private.accounts set code_since = null where staff_id = 's30'"); check(pw("s30")["error"] == "code", "Google connected but never typed a code: the password alone is not enough")
    link(ba["token"], "google", "G30"); r = one("google", "G30"); check(r["error"] == "code" and "token" not in r and goog(r["challenge"], ticket("google", "G30"))["error"] == "code_old", "and Google alone is not enough either", r)
    clear(); [pw("s35") for _ in range(6)]; r = pw("s35"); check(r["error"] == "code" and not r["sent"] and r["google"], "six codes in an hour: no more codes, Google still works", r); check(goog(r["challenge"], ticket("google", "G35"))["ok"], "so nobody can shut a person out")
    [pw("s13") for _ in range(2)]; db.must("delete from private.identities where account_id = '%s'" % acc["s35"]); check(pw("s35")["error"] == "locked", "without Google: wait, as before"); clear()

    # ---- administrator screen, temporary and changed passwords ----
    r = pw("s01", admin="admin_"); check(r["error"] == "code" and goog(r["challenge"], ticket("google", "G01")).get("admin") is True, "administrator sign-in", r)
    r = pw("s01", admin="admin_"); db.must("update public.staff set tags = 'HR' where id = 's01'"); check(goog(r["challenge"], ticket("google", "G01"))["error"] == "code_old", "no longer an administrator: refused"); db.must("update public.staff set tags = 'MD,SYSADMIN' where id = 's01'")
    db.must("update private.accounts set temp_hash = extensions.crypt('Temp1234', extensions.gen_salt('bf', 4)), temp_expires = now() + interval '1 day' where staff_id = 's01'")
    r = pw("s01", "Temp1234"); x = goog(r["challenge"], ticket("google", "G01")); check(x["ok"] and x["must_change_password"], "temporary password and Google: in, a new password is asked", x)
    check(count("private.identities where account_id = '%s'" % acc["s01"]) == 0, "after a new password Google is connected again")
    link(ba["token"], "google", "G30"); r = pw("s30"); db.must("update private.accounts set pass_hash = extensions.crypt('Other999', extensions.gen_salt('bf', 4)) where staff_id = 's30'"); check(goog(r["challenge"], ticket("google", "G30"))["error"] == "code_old", "the password changed in between: the request is dead")

    # ---- an earlier file run again by mistake: sign-in keeps working ----
    clear(); ok, _, e = db.run(read("update-v130.sql")); check(ok and pw("s35")["error"] == "code", "update-v130.sql again: the code still works", e)
    ok, _, e = db.run(read("update-v131.sql") + read("update-v136.sql")); check(ok and pw("s35")["error"] == "code", "then the later files again", e)

    # ---- back to version 131 and again ----
    ok, _, e = db.run(read("undo-v136.sql")); check(ok, "undo-v136.sql runs", e); clear()
    r = full("s35"); check(r["ok"] and "does not exist" in str(goog("x", "y")), "after the undo: the code only", r)
    link(r["token"], "google", "G35"); check(one("google", "G35")["error"] == "code", "one tap with Google works as in version 131")
    ok, _, e = db.run(read("update-v136.sql")); r = pw("s35"); check(ok and r["google"] and goog(r["challenge"], ticket("google", "G35"))["ok"], "update again after the undo", e)
finally:
    db.stop()
print("\n%d failed" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)
