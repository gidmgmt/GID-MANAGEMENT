"""v129: sign-in rules in the database (supabase/update-v129.sql, undo-v129.sql), on a throw-away Postgres with the whole schema.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v129_signin_rules.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s33": ("QS", "SYSADMIN,GOLD"), "s35": ("ADMIN", "HR,GOLD"), "s30": ("ENG", "DOC,BACKUPADMIN"), "s13": ("SITE", ""), "s14": ("SITE", ""), "s15": ("SITE", "")}
db = PG(upto=129)
try:
    phone = {s: "0120000" + s[1:] for s in STAFF}
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '%s');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855' || substr('%s', 2), 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, g, t, "9" + s[1:] if s != "s15" else "", phone[s], s, s) for s, (g, t) in STAFF.items())
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1'), ('email_api_key', 'k'), ('admin_email', 'a@example.com') on conflict (key) do update set value = excluded.value;")
    acc = {s: db.must("select id from private.accounts where staff_id = '%s'" % s) for s in STAFF}

    def sign_in(s, pw="Pass1234", dev="", ip="1.1.1.1"): return db.rpc(None, "gid_sign_in('%s', '%s', '%s')" % (phone.get(s, s), pw, dev), ip)
    def live(tok): return db.rpc(tok, "gid_session('%s')" % tok).get("ok") is True
    def beat(tok, d, who="s99"): return db.app(tok, "select public.device_beat('%s', '%s', 'Phone', 'Android phone', 'Chrome', 'Phone', 'ua')" % (d, who))[1]
    def reads(tok): return db.app(tok, "select count(*) from public.staff")[1]
    def upd(tok, d, sets): ok, out, e = db.app(tok, "update public.device_sessions set %s where id = '%s' returning 1" % (sets, d)); return ok and out == "1"

    T = {s: sign_in(s)["token"] for s in STAFF}
    check(all(live(t) for t in T.values()), "everyone signs in")
    for n in (1, 2):
        ok, out, e = db.run(read("update-v129.sql")); check(ok and out.count("|O") == 3, "update-v129.sql runs again on the live rows (time %d)" % n, e)
    check(all(live(t) for t in T.values()) and int(reads(T["s13"])) >= len(STAFF), "nobody is signed out by the update, data still opens")

    # ---- devices ----
    check(beat(T["s13"], "d13") == "active", "device reports in")
    check(db.must("select staff_id from public.device_sessions where id = 'd13'") == "s13", "the device is listed under the person signed in, not the name sent")
    check(db.must("select device_id from private.sessions s join private.accounts a on a.id = s.account_id where a.staff_id = 's13'") == "d13", "an older sign-in is linked to its device")
    beat(T["s33"], "d33"); beat(T["s30"], "d30")
    check(beat(T["s14"], "d33") == "new id" and db.must("select staff_id from public.device_sessions where id = 'd33'") == "s33", "a device in use cannot be taken over")
    beat(T["s14"], "d14")
    check(db.app(T["s13"], "select string_agg(id, ',' order by id) from public.device_sessions")[1] == "d13", "a person sees only their own devices")
    check(db.app(T["s30"], "select count(*) from public.device_sessions")[1] == "4", "the backup admin sees all devices")
    for f in ("status = 'terminated'", "label = 'x'"): check(not upd(T["s13"], "d33", f), "site engineer cannot change another device: " + f)
    check(not upd(T["s13"], "d13", "staff_id = 's01'") and not upd(T["s13"], "d13", "status = 'terminated'"), "own device: only name and sign-out")
    check(not db.app(T["s13"], "delete from public.device_sessions where id = 'd13' returning 1")[1], "devices are not deleted")
    check(not db.app(T["s13"], "insert into public.device_sessions (id, staff_id, status) values ('zz', 's13', 'active')")[0], "devices are not added by hand")
    check(upd(T["s13"], "d13", "label = 'My phone'"), "own device can be named")
    check(upd(T["s33"], "d13", "status = 'terminated', ended_by = 's01', ended_note = 'lost'"), "System Admin signs a device out")
    check(not live(T["s13"]) and reads(T["s13"]) == "0", "its sign-in ends on the server at once")
    check(db.must("select ended_by from public.device_sessions where id = 'd13'") == "s33", "the name of who signed it out is the real one")
    check(live(T["s14"]), "other people stay signed in")
    check(beat(T["s13"], "d13") == "terminated" and beat(T["s13"], "other") == "signed out", "the app on that phone is told within a minute")
    u1, u2 = sign_in("s15")["token"], sign_in("s15")["token"]; beat(u1, "d15a")
    check(beat(T["s14"], "d15a") == "new id", "nor a device whose owner has sign-ins not linked yet")
    check(upd(T["s33"], "d15a", "status = 'terminated'") and not live(u1) and not live(u2), "signing out a device also ends sign-ins not linked to a device yet")
    T["s15"] = sign_in("s15")["token"]
    check(not upd(T["s33"], "d13", "status = 'active'"), "a signed-out device cannot be switched on again")
    T["s13"] = sign_in("s13", dev="d13")["token"]
    check(beat(T["s13"], "d13") == "terminated" and live(T["s13"]) and beat(T["s13"], "d13b") == "active", "the person signs in again on that phone with a new device id")
    check(upd(T["s14"], "d14", "status = 'signed out'") and live(T["s14"]), "own sign-out: the app still finishes its own steps")
    check(db.rpc(T["s14"], "gid_sign_out('%s')" % T["s14"])["ok"] and not live(T["s14"]), "then the sign-in ends")
    a, b = sign_in("s14")["token"], sign_in("s14")["token"]
    check(db.rpc(a, "gid_sign_out_person('s14', '')").get("error") == "not_allowed", "only an admin signs a person out everywhere")
    r = db.rpc(T["s30"], "gid_sign_out_person('s14', 'lost phone')"); check(r.get("ok") and r["ended"] == 2 and not live(a) and not live(b), "all sign-ins of one person end, linked to a device or not", r)
    x = sign_in("s33")["token"]; r = db.rpc(T["s33"], "gid_sign_out_person('s33', '')")
    check(r["ok"] and live(T["s33"]) and not live(x) and beat(T["s33"], "d33") == "active", "an admin's own current sign-in stays", r)

    # ---- activity log ----
    ins = "insert into public.audit_log (id, at, actor_id, action, tbl, record_id, summary) values ('%s', %s, '%s', 'Updated', '%s', 'r', 'x') returning 1"
    check(db.app(T["s13"], ins % ("l1", "now()", "s01", "tasks"))[1] == "1" and db.must("select actor_id from public.audit_log where id = 'l1'") == "s13", "a line is added under the real name")
    check(db.app(T["s13"], ins % ("l2", "now() - interval '3 days'", "s13", "tasks"))[0] and db.must("select at < now() - interval '2 days' from public.audit_log where id = 'l2'") == "t", "a line written without internet keeps its time")
    check(db.app(T["s13"], ins % ("l3", "now() - interval '90 days'", "s13", "tasks"))[0] and db.must("select at > now() - interval '1 minute' from public.audit_log where id = 'l3'") == "t", "an old date is not accepted")
    for t in ("s13", "s33", "s01"):
        check(not db.app(T[t], "update public.audit_log set summary = 'y' where id = 'l1' returning 1")[1] and not db.app(T[t], "delete from public.audit_log where id = 'l1' returning 1")[1], t + " cannot change or delete a line")
    check(not db.app(T["s13"], ins % ("l4", "now()", "s13", "accounts"))[0], "account lines come from the system only")

    # ---- key accounts ----
    reset = lambda who, whom: db.rpc(T[who], "gid_reset_password('%s', '%s')" % (T[who], acc[whom]))
    decide = lambda who, whom, act, st="": db.rpc(T[who], "gid_decide_account('%s', '%s', '%s', '%s')" % (T[who], acc[whom], act, st))
    for who in ("s35", "s30"):
        for whom in ("s01", "s33", "s30"):
            if who == whom: continue
            check(reset(who, whom).get("error") == "key_account", "%s cannot reset %s" % (who, whom))
            check(decide(who, whom, "disable").get("error") == "key_account", "%s cannot disable %s" % (who, whom))
    check(db.must("select count(*) from private.accounts where status <> 'active'") == "0" and live(T["s01"]), "nothing changed for them")
    db.rpc(None, "gid_sign_up('012999888', 'Pass1234', 'New', '')"); new = db.must("select id from private.accounts where full_name = 'New'"); acc["new"] = new
    db.must("update private.accounts set status = 'disabled' where staff_id = 's30'")
    check(decide("s35", "new", "approve", "s30").get("error") == "key_account", "HR cannot link a new account to a key person")
    db.must("update private.accounts set status = 'active' where staff_id = 's30'")
    db.must("insert into public.staff (id, name, groups, tags) values ('s16', 'N16', 'SITE', '')")
    check(decide("s35", "new", "approve", "s16").get("ok"), "HR still approves other people")
    r = reset("s35", "s15"); check(r.get("ok") and not live(T["s15"]), "HR still resets other people", r)
    check(reset("s01", "s30").get("ok") and not live(T["s30"]), "the MD resets the backup admin")
    tg = lambda who, whom, v: db.app(T[who], "update public.staff set telegram_chat_id = '%s' where id = '%s' returning 1" % (v, whom))[1] == "1"
    check(not tg("s35", "s01", "666") and tg("s35", "s14", "777") and tg("s01", "s01", "901") and tg("s33", "s01", "9011"), "Telegram link of a key person: only that person, MD, System Admin")

    left = lambda who, whom, v: db.app(T[who], "update public.staff set left_on = %s where id = '%s' returning 1" % (v, whom))[1] == "1"
    check(not left("s35", "s01", "current_date") and not left("s35", "s33", "current_date") and live(T["s01"]), "HR cannot remove the MD or a System Admin")
    check(left("s35", "s14", "current_date") and left("s35", "s14", "null"), "HR still removes and restores others")
    db.must("update private.accounts set status = 'active' where staff_id = 's14'")

    # ---- temporary password ----
    t2 = sign_in("s15", r["temp_password"])
    check(t2["ok"] and t2["must_change_password"] and live(t2["token"]) and reads(t2["token"]) == "0", "a temporary password opens no data")
    db.must("grant usage on schema public to service_role")
    check(db.run("select public.gid_files_check('%s') is null" % t2["token"])[1] == "t", "and no files")
    check(db.rpc(t2["token"], "gid_change_password('%s', '%s', '%s')" % (t2["token"], r["temp_password"], r["temp_password"])).get("error") == "weak_password", "the temporary password cannot be kept")
    check(db.rpc(t2["token"], "gid_change_password('%s', '%s', 'NewPass99')" % (t2["token"], r["temp_password"]))["ok"] and reads(t2["token"]) != "0", "after choosing a new password everything opens")
    r = reset("s01", "s35"); h = sign_in("s35", r["temp_password"])["token"]
    check(db.rpc(h, "gid_accounts('%s')" % h).get("error") == "not_allowed", "HR with a temporary password cannot manage accounts yet")

    # ---- forgot password ----
    def forgot(s): db.must("truncate net.sent"); db.rpc(None, "gid_forgot_password('%s')" % phone[s]); return db.must("select string_agg(case when url like '%telegram%' then body ->> 'chat_id' else 'email' end, ',' order by url, body ->> 'chat_id') from net.sent")
    check(forgot("s01") == "9011", "key person: only their own Telegram", forgot("s01"))
    check(forgot("s13") == "email,9011,930,933", "others: the admins and email, as before", forgot("s13"))
    pw = db.must("select substring(body ->> 'text' from '<code>(.*)</code>') from net.sent where url like '%telegram%' limit 1")
    o13 = sign_in("s13")["token"]
    check(len(pw) == 11 and sign_in("s13", pw)["must_change_password"] and not live(o13), "the temporary password works, the other phones must sign in again", pw)
    db.must("update public.staff set telegram_chat_id = '' where id = 's30'")
    check(forgot("s30") == "9011,933", "key person without Telegram: the MD and System Admin", forgot("s30"))

    # ---- wrong tries ----
    for i in range(5): r = sign_in("s14", "bad", ip="2.2.2.2")
    check(r["error"] == "wrong" and sign_in("s14", ip="3.3.3.3")["error"] == "locked", "five wrong passwords lock the account")
    check(db.must("select count(*) from public.audit_log where action = 'Account locked'") == "1", "the lock is in the activity log")
    for i in range(24): sign_in("0119999%02d" % i, "x", ip="2.2.2.2")
    check(sign_in("s33", ip="2.2.2.2").get("ok"), "29 wrong tries from one connection: others still sign in")
    sign_in("011999999", "x", ip="2.2.2.2")
    check(sign_in("s33", ip="2.2.2.2").get("ok"), "a person who signed in from that connection before still can")
    r = sign_in("s01", ip="2.2.2.2"); check(r.get("error") == "locked" and 1 <= r["minutes"] <= 15, "30 wrong tries: that connection waits", r)
    sign_in("s01", ip="2.2.2.2")
    check(db.must("select count(*) from public.audit_log where action = 'Sign-in paused'") == "1", "one line about it, not one for each try")
    check(sign_in("s33", ip="4.4.4.4").get("ok") and live(T["s33"]), "another connection and people already signed in are not touched")
    db.must("update private.sign_in_log set at = at - interval '16 minutes'"); check(sign_in("s01", ip="2.2.2.2").get("ok"), "after 15 minutes it opens again")
    ok, out, e = db.run("begin; select set_config('request.headers', '', true); select public.gid_sign_in('x', 'x', ''); commit;"); check(ok, "works when the address is unknown", e)
    db.must("update private.accounts set locked_until = null, failed_count = 0")
    for i in range(5): r = db.rpc(T["s33"], "gid_change_password('%s', 'nope', 'NewPass99')" % T["s33"])
    r = db.rpc(T["s33"], "gid_change_password('%s', 'Pass1234', 'NewPass99')" % T["s33"]); check(r.get("error") == "locked", "wrong current passwords must wait too", r)
    check(sign_in("s33").get("ok"), "that does not stop signing in")
    check(not db.app(T["s33"], "select * from private.sign_in_log")[0] and not db.app(T["s33"], "select private.sign_in_wait()")[0], "the record of tries is not open to the app")

    # ---- the way back ----
    ok, out, e = db.run(read("undo-v129.sql")); check(ok, "undo-v129.sql runs", e)
    check(live(T["s33"]) and upd(T["s33"], "d33", "label = 'z'") and db.app(T["s33"], "update public.audit_log set summary = 'y' where id = 'l1' returning 1")[1] == "1", "undo: the earlier rules are back, people stay signed in")
    db.must("update private.accounts set temp_hash = 'x' where staff_id in ('s01', 's14')")
    ok, out, e = db.run(read("update-v129.sql")); check(ok, "the update can be put back", e)
    check(db.must("select string_agg(staff_id, ',') from private.accounts where temp_hash = 'x'") == "s14", "earlier temporary passwords of key people are cleared")
finally:
    db.stop()
print("\n%d failed" % len(fails) if fails else "\nALL PASSED"); sys.exit(1 if fails else 0)
