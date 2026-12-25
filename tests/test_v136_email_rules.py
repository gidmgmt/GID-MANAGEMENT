"""v136: sign-in code by email, Telegram as the spare: database rules (supabase/update-v136.sql, undo-v136.sql) on a throw-away Postgres with
the whole schema. Nothing is really sent. Skipped without PostgreSQL. Run: python3 tests/test_v136_email_rules.py
"""
import json, os, re, sys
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
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1'), ('email_api_key', 're_test'), ('admin_email', 'Boss@gmail.com'), ('email_from', 'GID <gid@example.com>') on conflict (key) do update set value = excluded.value;")
    acc = {s: db.must("select id from private.accounts where staff_id = '%s'" % s) for s in STAFF}
    for n in (1, 2):
        ok, _, e = db.run(read("update-v136.sql")); check(ok, "update-v136.sql runs again (time %d)" % n, e)

    def pw(s, p="Pass1234", trust="", admin=""): return db.rpc(None, "gid_%ssign_in('%s', '%s', '', '%s', 'PC')" % (admin, phone[s], p, trust))
    def code(ch, c): return db.rpc(None, "gid_sign_in_code('%s', '%s', '', 'PC')" % (ch, c))
    def tele(ch): return db.rpc(None, "gid_code_telegram('%s', 'PC')" % ch)
    def tg(s): return re.search(r"<code>(\d{6})</code>", db.must("select body ->> 'text' from net.sent where body ->> 'chat_id' = '9%s' and body ->> 'text' like '%%sign-in code: %%' order by id desc limit 1" % s[1:])).group(1)
    def mail():
        b = json.loads(db.must("select body from net.sent where url like '%resend.com%' order by id desc limit 1")); t = b["text"]
        return {"raw": b, "b": {"to": b["to"][0] if len(b["to"]) == 1 else b["to"], "code": re.search(r": (\d{6})\n", t).group(1), "kind": "check" if "Confirm" in b["subject"] else "code"}}
    def mails(): return int(db.must("select count(*) from net.sent where url like '%resend.com%'"))
    def ask(tok, em, p="Pass1234"): return db.rpc(tok, "gid_code_email_ask('%s', '%s', '%s')" % (tok, p, em))
    def put(tok, c): return db.rpc(tok, "gid_code_email_set('%s', '%s')" % (tok, c))
    def mine(tok): return db.rpc(tok, "gid_my_code_email('%s')" % tok)
    def ticket(p, sub): return db.must("select public.gid_oauth_ticket('%s', '%s', 'x', 'x', '', '')" % (p, sub))
    def goog(sub, trust=""): return db.rpc(None, "gid_oauth_sign_in('%s', '', '%s', 'PC')" % (ticket("google", sub), trust))
    def clear(): db.must("delete from private.sign_in_codes; delete from private.sign_in_log; delete from private.email_checks")
    count = lambda q: int(db.must("select count(*) from " + q))

    # ---- emails not switched on: exactly as before ----
    r = pw("s01"); check(r["error"] == "code" and r["via"] == "telegram" and not r["telegram"] and mails() == 0, "before mail_on: Telegram, as in version 130", r)
    md = code(r["challenge"], tg("s01"))["token"]; check(mine(md) == {"ok": True, "on": False, "email": None} and ask(md, "md@gmail.com")["error"] == "not_allowed", "and no address can be saved yet")
    db.must("insert into private.settings (key, value) values ('mail_on', '1')"); check(mine(md)["on"] is True, "switched on")
    r = pw("s01"); check(r["via"] == "telegram", "no address saved yet: still Telegram", r)

    # ---- saving the address ----
    check(ask(md, "md@gmail.com", "bad")["error"] == "wrong" and mails() == 0, "saving an address asks for the password")
    check(all(ask(md, x)["error"] == "bad_email" for x in ("md", "a@b", "a@b.com,c@d.com", "a b@c.com", "a@b.com%0ABcc")), "only one normal address")
    check(ask(md, " MD@Gmail.com ")["ok"], "a check code goes out"); m = mail(); check(m["b"]["to"] == "md@gmail.com" and m["b"]["kind"] == "check" and re.fullmatch(r"\d{6}", m["b"]["code"]) and m["raw"]["from"] == "GID <gid@example.com>", "to that address only", m["b"].get("kind"))
    check(mine(md)["email"] is None and pw("s01")["via"] == "telegram", "nothing changes before the code is typed")
    bad = "000000" if m["b"]["code"] != "000000" else "111111"
    check(put(md, bad)["error"] == "code_wrong" and put(md, "")["error"] == "code_wrong" and put(md, m["b"]["code"])["ok"] and mine(md)["email"] == "md@gmail.com", "the right code saves it")
    check(put(md, m["b"]["code"])["error"] == "code_old", "the check code works once"); check(count("private.accounts where staff_id = 's01' and code_since is not null") == 1, "from now on never without a code")
    check(count("public.audit_log where action = 'Email for sign-in codes saved' and summary not like '%@%'") == 1 and count("net.sent where body ->> 'chat_id' = '901' and body ->> 'text' like '%Codes now go to m•••@gmail.com%'") == 1 and count("public.notifications where to_id = 's01' and title like 'The email for your GID%'") == 1, "activity log without the address, and a Telegram warning")
    ask(md, "other@gmail.com"); c = mail()["b"]["code"]; bad = "000000" if c != "000000" else "111111"; [put(md, bad) for _ in range(5)]; check(put(md, c)["error"] == "code_old" and mine(md)["email"] == "md@gmail.com", "five wrong codes: over")
    ask(md, "other@gmail.com"); db.must("update private.email_checks set created_at = now() - interval '11 minutes' where done_at is null"); check(put(md, mail()["b"]["code"])["error"] == "code_old", "a check ends after 10 minutes")
    [ask(md, "x@gmail.com") for _ in range(3)]; n = mails(); check(ask(md, "x@gmail.com")["error"] == "locked" and mails() == n, "at most five checks an hour"); clear()
    s13 = pw("s13")["token"]; check(mine(s13)["on"] is False and ask(s13, "s@gmail.com")["error"] == "not_allowed" and ask("nope", "s@gmail.com")["error"] == "no_session", "not for other staff, not without a sign-in")
    for r_ in ("anon", "authenticated"):
        no = [db.run("set role %s; %s" % (r_, q)) for q in ("select * from private.code_emails", "select private.mail_code('a@b.com','123456','','code')", "select private.mail_can('x')")]
        check(all(not o and "permission denied" in e for o, _, e in no), r_ + " cannot read addresses, send mail or test an address", no)

    # ---- signing in ----
    n = mails(); r = pw("s01"); m = mail(); check(r["via"] == "email" and r["to"] == "m•••@gmail.com" and r["telegram"] and "token" not in r and mails() == n + 1 and m["b"]["to"] == "md@gmail.com" and m["b"]["kind"] == "code", "the code goes to the email, the screen shows only part of it", r)
    check(m["b"]["code"] not in json.dumps(r), "the code is never in the answer")
    w = m["raw"]; check(not re.search(r"\d", w["subject"]) and "លេខកូដ" in w["text"] and m["b"]["code"] in w["html"] and "Asked on PC" in w["text"], "the words: no code in the subject, English and Khmer", w)
    x = code(r["challenge"], m["b"]["code"]); check(x["ok"] and x["staff_id"] == "s01", "typed: in", x); check(pw("s01", trust=x["trust"])["ok"], "this device is known now")
    check(code(r["challenge"], m["b"]["code"])["error"] == "code_old", "a code works once")
    db.rpc(None, "gid_sign_in('%s', 'Pass1234', '', '', '<img src=x>\"https://evil.example/a')" % phone["s01"]); w = mail()["raw"]; check(not re.search(r"<img|https?://|evil\.example/", w["html"] + w["text"]), "a device name cannot carry a link or HTML", w["text"])

    # ---- no own domain: Resend sends only to its owner ----
    db.must("delete from private.settings where key = 'email_from'"); n = mails(); clear()
    check(pw("s01")["via"] == "telegram" and mails() == n, "no domain: other people get Telegram")
    check(ask(md, "md@gmail.com")["error"] == "mail_owner" and mails() == n, "and cannot save an address that gets nothing")
    db.must("update private.code_emails set email = 'boss@gmail.com'"); r = pw("s01"); check(r["via"] == "email" and mail()["raw"]["from"] == "GID Management <onboarding@resend.dev>", "the owner's address gets the email", r)
    db.must("insert into private.settings (key, value) values ('email_from', 'GID <onboarding@resend.dev>')"); check(ask(md, "md@gmail.com")["error"] == "mail_owner", "the test sender is not an own domain"); db.must("delete from private.settings where key = 'email_from'")
    db.must("update private.settings set value = '' where key = 'email_api_key'"); check(pw("s01")["via"] == "telegram", "no key: Telegram")
    db.must("update private.settings set value = 're_test' where key = 'email_api_key'; insert into private.settings (key, value) values ('email_from', 'GID <gid@example.com>'); update private.code_emails set email = 'md@gmail.com'"); clear()
    r = pw("s01"); c1 = mail()["b"]["code"]; t0 = count("net.sent where body ->> 'chat_id' = '901'"); check(tele(r["challenge"])["ok"] and tele(r["challenge"])["ok"] and count("net.sent where body ->> 'chat_id' = '901'") == t0 + 1, "Telegram instead: one more code, once")
    check(code(r["challenge"], tg("s01"))["ok"], "the Telegram one works"); r = pw("s01"); c1 = mail()["b"]["code"]; tele(r["challenge"]); check(code(r["challenge"], c1)["ok"], "and the email one still does")
    r = pw("s01"); c1 = mail()["b"]["code"]; tele(r["challenge"]); c2 = tg("s01"); bad = next(z for z in ("000000", "111111", "222222") if z not in (c1, c2)); [code(r["challenge"], bad) for _ in range(5)]; check(code(r["challenge"], c1)["error"] == "code_old" and code(r["challenge"], c2)["error"] == "code_old", "five tries together for both codes"); clear()
    r = pw("s01"); db.must("update private.sign_in_codes set created_at = now() - interval '11 minutes'"); check(tele(r["challenge"])["error"] == "code_old" and tele("nonsense")["error"] == "code_old", "too late, or made up: no Telegram code"); clear()
    db.must("update public.staff set telegram_chat_id = '' where id = 's01'"); r = pw("s01"); check(r["via"] == "email" and not r["telegram"] and tele(r["challenge"])["error"] == "no_telegram", "no Telegram: email only", r); db.must("update public.staff set telegram_chat_id = '901' where id = 's01'"); clear()
    [pw("s01") for _ in range(6)]; n = mails(); check(pw("s01")["error"] == "locked" and mails() == n, "at most six codes an hour"); clear()
    r = pw("s01", admin="admin_"); check(code(r["challenge"], mail()["b"]["code"]).get("admin") is True, "administrator screen"); clear()
    db.must("update public.staff set email = 'thief@gmail.com' where id = 's01'"); pw("s01"); check(mail()["b"]["to"] == "md@gmail.com", "the email in the staff list is never used"); clear()

    # ---- Google first ----
    link = lambda tok, s: db.rpc(tok, "gid_oauth_link('%s', '%s', 'Pass1234')" % (tok, ticket("google", "G" + s)))
    r = pw("s01"); md = code(r["challenge"], mail()["b"]["code"])["token"]; link(md, "01"); n = mails(); r = goog("G01"); check(r["error"] == "code" and r["via"] == "telegram" and mails() == n, "came with Google: the code never goes to the mailbox", r)
    db.must("update public.staff set telegram_chat_id = '' where id = 's01'; update private.accounts set code_since = null where staff_id = 's01'"); clear(); r = goog("G01"); check(r["error"] == "password_first" and "token" not in r and mails() == n, "no Telegram: the password is asked, Google alone opens nothing", r)
    r = pw("s01"); check(r["error"] == "code" and r["via"] == "email", "then password and email", r); db.must("update public.staff set telegram_chat_id = '901' where id = 's01'")

    # ---- emergency code, no paper codes ----
    ec = db.must("select private.give_code('%s')" % phone["s30"]).split()[-1]; r = pw("s30"); check(code(r["challenge"], ec)["ok"], "the emergency code still works")
    check("does not exist" in str(db.rpc(md, "gid_backup_codes('%s', 'Pass1234')" % md)), "backup codes on paper are gone")

    # ---- forgot password: the temporary password came by Telegram, so the code must not ----
    tmp = lambda s: db.must("update private.accounts set temp_hash = extensions.crypt('Temp1234', extensions.gen_salt('bf', 4)), temp_expires = now() + interval '1 day' where staff_id = '%s'" % s)
    clear(); tmp("s01"); r = pw("s01", "Temp1234"); check(r["via"] == "email" and not r["telegram"] and tele(r["challenge"])["error"] == "no_telegram", "MD and admins with a temporary password: the code by email only", r)
    x = code(r["challenge"], mail()["b"]["code"]); check(x["ok"] and x["must_change_password"], "and it lets them in, a new password is asked", x)
    db.must("update private.accounts set pass_hash = extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), must_change_password = false where staff_id = 's01'")
    db.must("update private.accounts set no_password = true, code_since = null where staff_id = 's35'; update public.staff set telegram_chat_id = '' where id = 's35'; insert into private.identities (provider, subject, account_id) values ('google', 'G35', '%s')" % acc["s35"]); check(goog("G35")["error"] == "password_first", "HR with only Google and no password yet: not in on a new device")
    db.must("update private.accounts set no_password = false where staff_id = 's35'; update public.staff set telegram_chat_id = '935' where id = 's35'")

    db.must("insert into private.code_emails (account_id, email) values ('%s', 'boss@gmail.com')" % acc["s35"]); tmp("s35"); clear(); r = pw("s35", "Temp1234"); check(r["via"] == "telegram", "HR with a temporary password: the code never goes to the mailbox that got the password", r)
    db.must("delete from private.code_emails where email = 'boss@gmail.com'; update private.accounts set temp_hash = null where staff_id = 's35'"); clear()

    # ---- password changed ----
    r = pw("s01"); c1 = mail()["b"]["code"]; db.must("update private.accounts set pass_hash = extensions.crypt('Other999', extensions.gen_salt('bf', 4)) where staff_id = 's01'"); check(code(r["challenge"], c1)["error"] == "code_old" and tele(r["challenge"])["error"] == "code_old", "password changed in between: the request is dead")
    check(pw("s01", "Other999")["via"] == "email", "the address stays after a new password")

    # ---- an earlier file again; undo; again ----
    clear(); ok, _, e = db.run(read("update-v130.sql")); r = pw("s35"); check(ok and r["error"] == "code" and code(r["challenge"], tg("s35"))["ok"], "update-v130.sql again by mistake: sign-in still works", e)
    ok, _, e = db.run(read("update-v131.sql") + read("update-v136.sql")); check(ok and pw("s01", "Other999")["via"] == "email", "then the later files again", e); clear()
    ok, _, e = db.run(read("undo-v136.sql")); check(ok, "undo-v136.sql runs", e); r = pw("s35"); x = code(r["challenge"], tg("s35")); check(x["ok"] and "via" not in r, "after the undo: Telegram only", r)
    check(len(db.rpc(x["token"], "gid_backup_codes('%s', 'Pass1234')" % x["token"])["codes"]) == 5, "and backup codes as before")
    ok, _, e = db.run(read("update-v136.sql")); check(ok and pw("s35")["via"] == "telegram", "update again after the undo", e)
finally:
    db.stop()
print("\n%d failed" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)
