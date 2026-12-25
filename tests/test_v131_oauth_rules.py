"""v131: sign in with Google / Telegram, database rules (supabase/update-v131.sql, undo-v131.sql) on a throw-away Postgres with the whole
schema. Never touches the live database. Skipped without PostgreSQL. Run: python3 tests/test_v131_oauth_rules.py
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": "MD,SYSADMIN", "s35": "HR", "s13": "", "s14": "", "s15": ""}
db = PG(upto=131)
try:
    phone = {s: "0120000" + s[1:] for s in STAFF}
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', 'SITE', '%s', '9%s');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855' || substr('%s', 2), 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, t, s[1:], phone[s], s, s) for s, t in STAFF.items())
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1') on conflict (key) do update set value = excluded.value;")
    acc = {s: db.must("select id from private.accounts where staff_id = '%s'" % s) for s in STAFF}
    for n in (1, 2):
        ok, _, e = db.run(read("update-v131.sql")); check(ok, "update-v131.sql runs again (time %d)" % n, e)

    def ticket(p, sub, email="", ph="", name="Dara"): return db.must("select public.gid_oauth_ticket('%s', '%s', '%s', '%s', '%s', '%s')" % (p, sub, email or name, name, email, ph))
    def go(t, trust=""): return db.rpc(None, "gid_oauth_sign_in('%s', '', '%s', 'Android phone')" % (t, trust))
    def pw(s, p="Pass1234", trust=""): return db.rpc(None, "gid_sign_in('%s', '%s', '', '%s', 'PC')" % (phone[s], p, trust))
    def link(tok, t, p="Pass1234"): return db.rpc(tok, "gid_oauth_link('%s', '%s', '%s')" % (tok, t, p))
    def full(s, r=None):
        r = r or pw(s)
        if r.get("error") == "code":
            m = db.must("select body ->> 'text' from net.sent where body ->> 'chat_id' = '9%s' and body ->> 'text' like '%%sign-in code%%' order by id desc limit 1" % s[1:])
            r = db.rpc(None, "gid_sign_in_code('%s', '%s', '', 'PC')" % (r["challenge"], re.search(r"<code>(\d{6})</code>", m).group(1)))
        return r
    count = lambda q: int(db.must("select count(*) from " + q))

    # ---- who may do what ----
    check("permission denied" in str(db.rpc(None, "gid_oauth_ticket('google', 'x', '', '', '', '')").get("error")), "the app cannot make its own proof")
    for r_ in ("anon", "authenticated"):
        ok, _, e = db.run("set role %s; select * from private.identities" % r_); check(not ok and "permission denied" in e, r_ + " cannot read the connections")
    check(go("nonsense")["error"] == "ticket_old" and go("f" * 64)["error"] == "ticket_old", "a made-up proof opens nothing")

    # ---- connect once, then one tap ----
    t = ticket("google", "G13", "n13@gmail.com"); r = go(t)
    check(r["ok"] is False and r["error"] == "link" and r["label"] == "n13@gmail.com" and "token" not in r, "unknown Google account: asked to connect", r)
    db.must("update private.accounts set login_email = 'n14@gmail.com' where staff_id = 's14'")
    check(go(ticket("google", "G14", "n14@gmail.com"))["error"] == "link", "the same email alone never signs anybody in")
    s13 = pw("s13")
    check(link(None, t)["error"] == "no_session" and link(s13["token"], t, "bad")["error"] == "wrong" and count("private.identities") == 0, "connecting needs a sign-in and the right password")
    r = link(s13["token"], t); check(r["ok"] and r["label"] == "n13@gmail.com", "connected", r)
    check(link(s13["token"], t)["error"] == "ticket_old" and go(t)["error"] == "ticket_old", "a proof works once")
    check(count("public.notifications where to_id = 's13' and title like 'Google was connected%'") == 1 and count("net.sent where body ->> 'chat_id' = '913' and body ->> 'text' like '%Google was connected%'") == 1, "the person gets an alert in GID and Telegram")
    check(count("public.audit_log where action = 'Google sign-in connected' and summary not like '%@%'") == 1, "activity log without the email")
    r = go(ticket("google", "G13", "changed@gmail.com")); check(r["ok"] and r["staff_id"] == "s13" and db.rpc(r["token"], "gid_session('%s')" % r["token"])["ok"], "one tap signs in, also after the email changed", r)
    t = ticket("google", "G13", "n13@gmail.com"); db.must("update private.oauth_tickets set created_at = now() - interval '16 minutes'"); check(go(t)["error"] == "ticket_old", "a proof ends after 15 minutes")
    m = db.rpc(s13["token"], "gid_my_sign_in('%s')" % s13["token"]); check(m["list"] == [{"label": "n13@gmail.com", "provider": "google"}] and m["no_password"] is False, "My account shows it", m)
    s14 = pw("s14"); check(link(s14["token"], ticket("google", "G13"))["error"] == "taken", "one Google account, one GID account")
    for _ in range(5): link(s14["token"], ticket("google", "G14"), "bad")
    check(link(s14["token"], ticket("google", "G14"))["error"] == "locked", "five wrong passwords: wait"); db.must("delete from private.sign_in_log")
    check(link(s13["token"], ticket("google", "G13b", "other@gmail.com"))["ok"] and go(ticket("google", "G13"))["error"] == "link" and go(ticket("google", "G13b"))["ok"], "connecting another Google replaces the first")

    # ---- MD, admins, HR keep the code ----
    md = full("s01"); check(link(md["token"], ticket("google", "G01"))["ok"] and link(md["token"], ticket("telegram", "T01"))["ok"], "the MD connects both")
    r = go(ticket("google", "G01")); check(r["error"] == "code" and "token" not in r, "Google on a new device: still the code", r)
    r = full("s01", r); check(r["ok"], "Google and the code: in", r)
    check(go(ticket("google", "G01"), md["trust"])["ok"] and go(ticket("telegram", "T01"), md["trust"])["ok"], "on a known device: one tap")
    r = go(ticket("telegram", "T01")); check(r["error"] == "use_password" and "token" not in r, "Telegram alone never opens a new device for the MD", r)
    check(go(ticket("telegram", "T01"), s13["trust"])["error"] == "use_password", "the mark of another person does not help")
    unv = db.must("update private.trusted_devices set verified = false where account_id = '%s' returning 1" % acc["s01"]); check(go(ticket("telegram", "T01"), md["trust"])["error"] == "use_password", "a device that never typed a code counts as new")
    s15 = pw("s15"); link(s15["token"], ticket("telegram", "T15")); check(go(ticket("telegram", "T15"))["ok"], "other staff: Telegram signs in on a new device")

    # ---- closed doors ----
    check(db.rpc(s15["token"], "gid_oauth_unlink('%s', 'telegram')" % s15["token"])["ok"] and go(ticket("telegram", "T15"))["error"] == "link", "removed: no longer signs in")
    link(s15["token"], ticket("telegram", "T15")); db.must("update public.staff set left_on = current_date where id = 's15'"); check(go(ticket("telegram", "T15"))["error"] in ("disabled", "link"), "somebody who left cannot come in")
    hr = full("s35"); r = db.rpc(hr["token"], "gid_reset_password('%s', '%s')" % (hr["token"], acc["s13"]))
    check(r["ok"] and go(ticket("google", "G13b"))["error"] == "link", "password reset by HR takes the connection away", r)
    link(s14["token"], ticket("google", "G14")); check(db.rpc(s14["token"], "gid_change_password('%s', 'Pass1234', 'Newpass99')" % s14["token"])["ok"] and go(ticket("google", "G14"))["error"] == "link", "a changed password takes it away too: a stranger's Google cannot stay")
    db.must("update public.staff set left_on = null where id = 's15'; update private.accounts set status = 'active' where staff_id = 's15'"); d1 = db.rpc(None, "gid_sign_in('%s', 'Pass1234', 'dA')" % phone["s15"])
    on = lambda: link(d1["token"], ticket("google", "G15"))["ok"]; gone = lambda: go(ticket("google", "G15")).get("error") == "link"
    dev = lambda i: db.must("insert into public.device_sessions (id, staff_id, status) values ('%s', 's15', 'active') on conflict (id) do update set status = 'active'" % i)
    dev("dA"); dev("dB"); ok1 = on(); db.app(d1["token"], "update public.device_sessions set status = 'signed out' where id = 'dA'"); check(ok1 and not gone(), "my own Sign out keeps the connection")
    r = db.app(d1["token"], "update public.device_sessions set status = 'signed out', ended_by = 's15' where id = 'dB'"); check(gone(), "a phone signed out from another one: connect again", r)
    check(on() and db.rpc(d1["token"], "gid_sign_out_others()")["ok"] and gone(), "Sign out everywhere else: connect again")
    on(); md2 = full("s01"); check(db.rpc(md2["token"], "gid_sign_out_person('s15', 'lost phone')")["ok"] and gone(), "lost phone signed out by the System Admin: its Google opens nothing")
    pw14 = pw("s14", "Newpass99"); link(pw14["token"], ticket("google", "G14"), "Newpass99"); db.must("update private.accounts set status = 'disabled' where staff_id = 's14'"); check(go(ticket("google", "G14"))["error"] == "link" and count("private.identities where subject = 'G14'") == 0, "a disabled account loses it")

    # ---- new staff ----
    t = ticket("google", "GN", "new@gmail.com"); r = db.rpc(None, "gid_oauth_sign_up('%s', 'New Person', '', 'Site')" % t)
    check(r["ok"] and r["status"] == "pending" and go(ticket("google", "GN"))["error"] == "pending", "new account waits for approval", r)
    check(count("public.notifications where to_id = 's35' and title like 'New account waiting%'") == 1, "HR gets the alert")
    check(db.rpc(None, "gid_oauth_sign_up('%s', 'Again', '', '')" % ticket("google", "GN"))["error"] == "exists" and db.rpc(None, "gid_oauth_sign_up('%s', 'Thief', '', '')" % ticket("google", "GX", "new@gmail.com"))["error"] == "exists", "no second account, not for a used email either")
    db.must("insert into public.staff (id, name, groups, tags) values ('s50', 'New', 'SITE', '')"); new = db.must("select id from private.accounts where login_email = 'new@gmail.com'")
    check(db.rpc(hr["token"], "gid_decide_account('%s', '%s', 'approve', 's50')" % (hr["token"], new))["ok"], "HR approves"); r = go(ticket("google", "GN")); check(r["ok"] and r["staff_id"] == "s50", "then one tap signs in", r)
    check(db.rpc(r["token"], "gid_my_sign_in('%s')" % r["token"])["no_password"] is True and db.rpc(r["token"], "gid_oauth_unlink('%s', 'google')" % r["token"])["error"] == "no_password", "the only way in cannot be removed")
    check(link(r["token"], ticket("telegram", "TN"))["error"] == "no_password", "no password yet: nothing else can be connected")
    p = db.rpc(hr["token"], "gid_reset_password('%s', '%s')" % (hr["token"], new)); check(p["ok"] and db.must("select no_password from private.accounts where id = '%s'" % new) == "f", "HR gives a password")
    r = db.rpc(None, "gid_oauth_sign_up('%s', 'Tel', '', '')" % ticket("telegram", "TP", "", "+85599111222")); check(r["ok"] and count("private.accounts where login_phone = '85599111222' and no_password") == 1, "new account with Telegram uses its phone number", r)
    check(db.rpc(None, "gid_oauth_sign_up('%s', 'Tel', '', '')" % ticket("telegram", "TQ"))["error"] == "invalid_login", "Telegram without a number: the number is asked")
    check(go(ticket("telegram", "TF", "", "+14155550123"))["phone"] == "", "a foreign number: GID asks for one it can use")
    db.rpc(None, "gid_oauth_sign_up('%s', 'Typed', '099333444', 'Site')" % ticket("telegram", "TF2")); n = db.must("select note from private.accounts where login_phone = '85599333444'"); check("Telegram" in n and "not checked" in n and n.endswith("Site"), "HR sees that the number was only typed", n)

    # ---- back to version 130 and again ----
    ok, _, e = db.run(read("undo-v131.sql")); check(ok, "undo-v131.sql runs", e); check(pw("s13", "x")["error"] == "wrong" and "does not exist" in str(go(t)), "after the undo: password only")
    ok, _, e = db.run(read("update-v131.sql")); check(ok and go(ticket("google", "GN"))["error"] == "link", "update again after the undo", e)
finally:
    db.stop()
print("\n%d failed" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)
