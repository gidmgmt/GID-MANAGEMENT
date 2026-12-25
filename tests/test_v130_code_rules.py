"""v130: code from Telegram, backup codes, known devices, alerts (supabase/update-v130.sql, undo-v130.sql), on a throw-away Postgres
with the whole schema. Never touches the live database. Skipped without PostgreSQL. Run: python3 tests/test_v130_code_rules.py
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s33": ("QS", "SYSADMIN,GOLD"), "s35": ("ADMIN", "HR,GOLD"), "s36": ("ADMIN", "HR"), "s30": ("ENG", "DOC,BACKUPADMIN"), "s13": ("SITE", ""), "s14": ("SITE", "")}
db = PG(upto=130)
try:
    phone = {s: "0120000" + s[1:] for s in STAFF}
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '9%s');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855' || substr('%s', 2), 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, g, t, s[1:], phone[s], s, s) for s, (g, t) in STAFF.items())
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1') on conflict (key) do update set value = excluded.value;")
    acc = {s: db.must("select id from private.accounts where staff_id = '%s'" % s) for s in STAFF}
    for n in (1, 2):
        ok, out, e = db.run(read("update-v130.sql")); check(ok and out.count("|t") == 5, "update-v130.sql runs again on live rows (time %d)" % n, e or out)

    def sign_in(s, pw="Pass1234", trust="", fnc="gid_sign_in"): return db.rpc(None, "%s('%s', '%s', '', '%s', 'Android phone · Chrome<b>')" % (fnc, phone.get(s, s), pw, trust))
    def code(ch, c): return db.rpc(None, "gid_sign_in_code('%s', '%s', '', 'iPhone · Safari')" % (ch, c))
    def tg(chat): return db.must("select coalesce((select body ->> 'text' from net.sent where body ->> 'chat_id' = '%s' order by id desc limit 1), '')" % chat)
    def tg_code(chat): return re.search(r"<code>(\d{6})</code>", tg(chat)).group(1)
    def live(t): return db.rpc(t, "gid_session('%s')" % t).get("ok") is True
    def alerts(s): return int(db.must("select count(*) from public.notifications where to_id = '%s' and tbl = 'device_sessions'" % s))
    def full(s):
        r = sign_in(s)
        if r.get("error") == "code": r = code(r["challenge"], tg_code("9" + s[1:]))
        return r
    fresh = lambda: db.must("delete from private.sign_in_codes; delete from private.sign_in_log; update private.accounts set failed_count = 0, locked_until = null")

    # ---- ordinary staff: no code, an alert only on a new device ----
    r = sign_in("s13"); check(r["ok"] and len(r["trust"]) == 64 and alerts("s13") == 0, "first sign-in ever: no code, no alert", r)
    r2 = sign_in("s13", trust=r["trust"]); check(r2["ok"] and "trust" not in r2 and alerts("s13") == 0, "same phone again: no alert")
    r3 = sign_in("s13", trust="x," + r["trust"] + ",y"); check(r3["ok"] and alerts("s13") == 0, "a phone with marks of several accounts")
    r4 = sign_in("s13"); n = db.must("select title || '|' || body from public.notifications where to_id = 's13' and tbl = 'device_sessions'")
    check(r4["ok"] and alerts("s13") == 1 and "Android phone · Chromeb" in n and "New sign-in" in tg("913"), "new phone: alert in GID and on Telegram, no code", n)
    check("<b>'" not in tg("913") and "Chrome<b>" not in tg("913"), "the device name cannot carry markup")
    check(sign_in("s14", trust=r["trust"])["ok"] and db.must("select private.trust_of('%s', '%s') is null" % (acc["s14"], r["trust"])) == "t", "a mark works for its own account only")
    check(sign_in("s13", "bad", trust=r["trust"])["error"] == "wrong", "a mark never replaces the password")
    check(db.rpc(None, "gid_sign_in('%s', 'Pass1234', '')" % phone["s13"])["ok"], "older app versions still sign staff in")

    # ---- the code ----
    fresh()
    for s in ("s01", "s33", "s30", "s35"):
        r = sign_in(s); check(r["ok"] is False and r["error"] == "code" and r["sent"] and "token" not in r, s + " is asked for a code", r)
    check(db.rpc(None, "gid_sign_in('%s', 'Pass1234', '')" % phone["s01"])["error"] == "code", "also from an older app")
    check(sign_in("s01", "bad")["error"] == "wrong", "wrong password: no code is sent")
    fresh(); r = sign_in("s01"); c = tg_code("901"); wrong = "%06d" % ((int(c) + 1) % 1000000)
    check(code(r["challenge"], wrong)["error"] == "code_wrong", "wrong code refused")
    good = code(r["challenge"], c); check(good["ok"] and live(good["token"]) and good["code_on"] and len(good["trust"]) == 64, "right code signs in", good)
    check(code(r["challenge"], c)["error"] == "code_old", "a code works once")
    check(sign_in("s01", trust=good["trust"])["ok"], "same phone again: password only")
    r = sign_in("s01"); c = tg_code("901"); wrong = "%06d" % ((int(c) + 1) % 1000000)
    res = [code(r["challenge"], wrong)["error"] for _ in range(5)]
    check(res[-1] == "code_old" and code(r["challenge"], c)["error"] == "code_old", "five wrong codes: that code is finished", res)
    fresh(); r = sign_in("s01"); db.must("update private.sign_in_codes set created_at = now() - interval '11 minutes'"); check(code(r["challenge"], tg_code("901"))["error"] == "code_old", "a code ends after 10 minutes")
    a, b = sign_in("s33"), sign_in("s01"); check(code(b["challenge"], tg_code("933")).get("ok") is not True, "a code of someone else does not work")
    check(code("nonsense", "123456")["error"] == "code_old" and code("' or 1=1", "1") != {"ok": True}, "a made-up request is refused")
    fresh(); r = sign_in("s01"); c = tg_code("901"); db.must("update private.accounts set pass_hash = extensions.crypt('Other123', extensions.gen_salt('bf', 4)) where staff_id = 's01'")
    check(code(r["challenge"], c)["error"] == "code_old", "a changed password ends a waiting code"); db.must("update private.accounts set pass_hash = extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)) where staff_id = 's01'")
    fresh(); res = [sign_in("s01") for _ in range(7)]; check(res[5]["error"] == "code" and res[6]["error"] == "locked" and 1 <= res[6]["minutes"] <= 60, "at most 6 codes an hour", res[6])
    db.rpc(None, "gid_forgot_password('%s')" % phone["s01"]); tmp = re.search(r"password: <code>(.*?)</code>", tg("901")).group(1); check(sign_in("s01", tmp)["error"] == "code", "a temporary password is not held up by that"); db.must("update private.accounts set temp_hash = null, temp_expires = null")
    check(sign_in("s01", trust=good["trust"])["ok"], "a known phone is not stopped by that")

    # ---- administrator screen ----
    fresh(); r = sign_in("s13", fnc="gid_admin_sign_in"); check(r["error"] == "not_admin", "administrator screen: staff refused")
    check(sign_in("s35", fnc="gid_admin_sign_in")["error"] == "not_admin", "HR is not an administrator")
    r = sign_in("s33", fnc="gid_admin_sign_in"); r = code(r["challenge"], tg_code("933"))
    check(r["ok"] and r["admin"] and db.must("select count(*) from public.audit_log where action = 'Administrator sign-in' and actor_id = 's33'") == "1", "administrator with a code, recorded")

    # ---- backup codes ----
    t33 = r["token"]
    check(db.rpc(t33, "gid_backup_codes('%s', 'bad')" % t33)["error"] == "wrong", "backup codes ask for the password")
    bc = db.rpc(t33, "gid_backup_codes('%s', 'Pass1234')" % t33)["codes"]; check(len(set(bc)) == 5 and all(re.fullmatch(r"[A-Z2-9]{5}-[A-Z2-9]{5}", x) for x in bc), "five codes", bc)
    fresh(); db.must("update public.staff set telegram_chat_id = '' where id = 's33'")
    r = sign_in("s33"); check(r["error"] == "code" and r["sent"] is False and r["backup"] is True, "no Telegram: asks for a backup code", r)
    check(code(r["challenge"], bc[0].lower())["ok"], "a backup code works, small letters too")
    r = sign_in("s33"); check(code(r["challenge"], bc[0])["error"] == "code_wrong" and code(r["challenge"], bc[1])["ok"], "only once each")
    check(db.rpc(t33, "gid_session('%s')" % t33)["backup_left"] == 3, "the number left is shown")
    db.rpc(t33, "gid_backup_codes('%s', 'Pass1234')" % t33); fresh(); r = sign_in("s33"); check(code(r["challenge"], bc[2])["error"] == "code_wrong", "new codes stop the old ones")
    t13 = r4["token"]; check(db.rpc(t13, "gid_backup_codes('%s', 'Pass1234')" % t13)["error"] == "not_allowed", "not for ordinary staff")

    # ---- nobody is shut out for good ----
    db.must("update public.staff set telegram_chat_id = '' where id = 's36'"); r = sign_in("s36")
    check(r["ok"] and db.must("select count(*) from private.sign_in_log where result = 'no_code'") == "1", "no Telegram and no backup codes yet: signs in, and it is recorded", r)
    db.must("update public.staff set telegram_chat_id = '936' where id = 's36'"); check(sign_in("s36", trust=r["trust"])["error"] == "code", "once Telegram is linked that phone must pass the code too")
    fresh(); em = re.search(r": (.{5}-.{5})$", db.must("select private.give_code('%s')" % phone["s30"])).group(1); r = sign_in("s30"); check(r["error"] == "code" and code(r["challenge"], em)["ok"] and code(sign_in("s30")["challenge"], em)["error"] == "code_wrong", "the emergency code works once", r)
    em = re.search(r": (.{5}-.{5})$", db.must("select private.give_code('%s')" % phone["s30"])).group(1); db.must("update private.backup_codes set expires_at = now() - interval '1 minute' where expires_at is not null"); check(code(sign_in("s30")["challenge"], em)["error"] == "code_wrong", "and only for a day")
    check(not db.app(t33, "select private.give_code('012')")[0] and not db.app(t33, "select * from private.backup_codes")[0] and not db.app(t33, "select private.finish_sign_in('%s', false, false, '', '', null, true)" % acc["s01"])[0], "the inner parts are closed to the app")

    # ---- forgetting devices ----
    fresh(); g = full("s01"); g2 = sign_in("s01", trust=g["trust"])
    db.app(g["token"], "select public.device_beat('dA', 'x', 'P', 'o', 'b', 'Phone', 'u')"); db.app(g2["token"], "select public.device_beat('dB', 'x', 'P', 'o', 'b', 'Phone', 'u')")
    ok, out, e = db.app(g2["token"], "update public.device_sessions set status = 'signed out' where id = 'dA' returning 1")
    check(ok and not live(g["token"]) and live(g2["token"]), "My devices: another own device is signed out at once", e)
    check(sign_in("s01", trust=g["trust"])["error"] == "code", "that device must pass the code again")
    fresh(); g = full("s01"); check(db.rpc(g["token"], "gid_sign_out('%s')" % g["token"])["ok"] and sign_in("s01", trust=g["trust"])["ok"], "own sign-out keeps the phone known")
    x, y = full("s01"), full("s01"); r = db.rpc(x["token"], "gid_sign_out_others()")
    check(r["ok"] and live(x["token"]) and not live(y["token"]) and sign_in("s01", trust=x["trust"])["ok"] and sign_in("s01", trust=y["trust"])["error"] == "code", "sign out everywhere else", r)
    check(db.rpc(None, "gid_sign_out_others()")["error"] == "no_session", "not without a sign-in")
    fresh(); x, y = full("s30"), full("s30"); db.rpc(x["token"], "gid_change_password('%s', 'Pass1234', 'NewPass99')" % x["token"])
    check(sign_in("s30", "NewPass99", trust=x["trust"])["ok"] and sign_in("s30", "NewPass99", trust=y["trust"])["error"] == "code", "a new password forgets the other phones")
    m = full("s01"); db.rpc(m["token"], "gid_sign_out_person('s30', 'lost')"); check(sign_in("s30", "NewPass99", trust=x["trust"])["error"] == "code", "lost phone: every phone of the person must pass the code")
    r = db.rpc(m["token"], "gid_reset_password('%s', '%s')" % (m["token"], acc["s13"])); check(alerts("s13") >= 1 and sign_in("s13", r["temp_password"], trust=r2.get("trust", ""))["must_change_password"], "reset still works")

    # ---- forgot password + code ----
    fresh(); db.rpc(None, "gid_forgot_password('%s')" % phone["s01"]); tmp = re.search(r"password: <code>(.*?)</code>", tg("901")).group(1)
    r = sign_in("s01", tmp); check(r["error"] == "code", "a temporary password also needs the code"); c = tg_code("901")
    check(sign_in("s01", trust=m["trust"])["ok"], "until then the old password works")
    r = code(r["challenge"], c); check(r.get("ok") and r["must_change_password"] and not live(m["token"]), "then a new password must be chosen, other phones are signed out", r)
    db.must("update private.accounts set pass_hash = extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), must_change_password = false where staff_id = 's01'")

    # ---- Telegram link ----
    fresh(); h = full("s35"); upd = lambda t, who, v: db.app(t, "update public.staff set telegram_chat_id = '%s' where id = '%s' returning 1" % (v, who))[1] == "1"
    check(not upd(h["token"], "s36", "666") and not upd(h["token"], "s01", "666") and upd(h["token"], "s14", "777"), "HR cannot move the Telegram of HR or the MD")
    check(not upd(h["token"], "s35", "93500") and db.rpc(h["token"], "gid_link_telegram('%s', 'Pass1234', '93500')" % h["token"])["ok"] and "was changed" in tg("935"), "the earlier Telegram is told when it is changed")

    # ---- from the security review ----
    check(not upd(h["token"], "s01", "") and not upd(h["token"], "s36", ""), "HR cannot empty them either")
    tag = lambda v: db.app(h["token"], "update public.staff set tags = '%s' where id = 's36' returning 1" % v)[1] == "1"
    check(tag("") and not upd(h["token"], "s36", "666") and sign_in("s36")["error"] == "code" and tag("HR"), "nor by taking the HR role away for a moment")
    check(db.app(h["token"], "update public.staff set telegram_chat_id = '', left_on = current_date where id = 's36' returning 1")[1] == "1", "HR can still remove an HR person from the staff list")
    db.must("update private.accounts set code_since = null where staff_id = 's36'; update public.staff set left_on = null where id = 's36'; update public.staff set left_on = current_date where id = 's36'; update public.staff set left_on = null where id = 's36'; update private.accounts set status = 'active' where staff_id = 's36'")
    r = sign_in("s36"); check(r.get("error") == "code", "somebody removed and restored needs a code", r)
    fresh(); m = full("s01"); link = lambda pw, c: db.rpc(m["token"], "gid_link_telegram('%s', '%s', '%s')" % (m["token"], pw, c))
    check(not upd(m["token"], "s01", "77777") and link("bad", "77777")["error"] == "wrong" and link("Pass1234", "-10012345")["error"] == "bad_chat" and link("Pass1234", "77777")["ok"] and "was changed" in tg("901"), "own Telegram: with the password only, never a group")
    db.must("update public.staff set telegram_chat_id = '933' where id = 's33'"); check(not upd(full("s33")["token"], "s01", "666"), "not even another administrator can move it")
    check(sign_in("s01")["sent"] and "code" in tg("77777"), "codes go to the new Telegram")
    db.must("update public.staff set telegram_chat_id = '' where id = 's01'"); r = sign_in("s01"); check(r["error"] == "code" and not r["sent"] and not r["backup"], "used a code once: never again without one", r)
    db.must("update public.staff set telegram_chat_id = '-100123' where id = 's01'"); check(sign_in("s01")["sent"] is False, "a group never gets a code"); db.must("update public.staff set telegram_chat_id = '901' where id = 's01'")
    fresh(); x = sign_in("s14"); db.must("update public.staff set tags = 'SYSADMIN' where id = 's14'"); check(sign_in("s14", trust=x["trust"])["error"] == "code", "a new administrator needs the code on phones known before")
    db.must("update public.staff set tags = '' where id = 's14'")
    db.rpc(m["token"], "gid_backup_codes('%s', 'Pass1234')" % m["token"]); fresh(); res = [sign_in("s01") for _ in range(9)]; check(res[8]["error"] == "code" and res[8]["sent"] is False and res[8]["backup"], "after 6 codes the backup codes still work", res[8])
    db.must("update private.accounts set pass_hash = extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), must_change_password = false where staff_id = 's13'")
    x = sign_in("s13"); db.rpc(m["token"], "gid_decide_account('%s', '%s', 'disable', null)" % (m["token"], acc["s13"])); check(db.must("select private.trust_of('%s', '%s') is null" % (acc["s13"], x["trust"])) == "t", "a disabled account forgets its phones")
    db.must("select private.finish_sign_in('%s', false, false, '', 'go to evil-gid.com', null, true)" % acc["s33"]); check("evil-gid.com" not in db.must("select string_agg(body ->> 'text', '') from net.sent"), "no web address in messages")

    # ---- the way back ----
    ok, out, e = db.run(read("undo-v130.sql")); check(ok, "undo-v130.sql runs", e); fresh()
    check(db.rpc(None, "gid_sign_in('%s', 'Pass1234', '')" % phone["s01"])["ok"] and live(h["token"]), "undo: password only again, people stay signed in")
    ok, out, e = db.run(read("update-v130.sql")); check(ok and db.rpc(None, "gid_sign_in('%s', 'Pass1234', '')" % phone["s01"])["error"] == "code", "the update can be put back", e)
finally:
    db.stop()
print("\n%d failed" % len(fails) if fails else "\nALL PASSED"); sys.exit(1 if fails else 0)
