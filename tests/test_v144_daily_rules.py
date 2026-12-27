"""v144: who may read the daily executive report in the database, and the 18:30 job (supabase/update-v144.sql, undo-v144.sql), on a throw-away Postgres.
Never touches the live database. Needs PostgreSQL installed (skipped if it is not). Run: python3 tests/test_v144_daily_rules.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


STAFF = {"s01": ("EXEC", "MD"), "s33": ("QS", "SYSADMIN"), "s31": ("QS", ""), "s02": ("PM", "PM"), "s30": ("ENG", "DOC,BACKUPADMIN"), "s13": ("SITE", ""), "s18": ("DESIGN", "HEAD"), "s34": ("FIN", ""), "s35": ("ADMIN", "HR")}
READERS = ["s01", "s02", "s31", "s33"]
db = PG()
try:
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', '%s', '%s', '%s');"
                    "insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('855120000%s', 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, g, t, "9" + s[1:] if s != "s31" else "", s[1:], s, s) for s, (g, t) in STAFF.items()))
    db.must("delete from public.holidays; insert into public.exec_reports (id, day, data) values ('der-2026-12-24', '2026-12-24', '{\"v\": 1}')")
    T = {s: db.rpc(None, "gid_sign_in('0120000%s', 'Pass1234', '')" % s[1:]).get("token") for s in STAFF if s not in ("s01", "s33", "s35", "s30")}
    # people with a key role get a code first: here they get a session straight from the database
    for s in ("s01", "s33", "s35", "s30"):
        r = db.rpc(None, "gid_sign_in('0120000%s', 'Pass1234', '')" % s[1:]); T[s] = r.get("token")
    for n in (1, 2):
        ok, out, e = db.run(read("update-v144.sql")); check(ok, "update-v144.sql runs again (time %d)" % n, e)
    def q(s, sql): return db.app(T.get(s), sql)
    signed = [s for s in STAFF if T.get(s)]; check(set(signed) >= {"s31", "s02", "s13", "s18", "s34"}, "people sign in", signed)
    for s in signed: check(q(s, "select count(*) from public.exec_reports")[1] == ("1" if s in READERS else "0"), "%s %s" % (s, "reads it" if s in READERS else "reads nothing"), q(s, "select count(*) from public.exec_reports"))
    check(q(None, "select count(*) from public.exec_reports")[1] in ("0", ""), "nobody signed in: nothing")
    for sql, what in (("insert into public.exec_reports (id, day, data) values ('x', '2026-01-01', '{}')", "add"), ("update public.exec_reports set data = '{}'", "change"), ("delete from public.exec_reports", "delete")):
        check(not q("s02", sql)[0], "the app cannot %s a report" % what)
    hook = db.must("select value from private.settings where key = 'daily_hook_secret'"); check(len(hook) == 64, "a secret for the job")
    for f in ("gid_exec_job('%s', '')" % hook, "gid_exec_claim('%s', current_date, 's02', 'd')" % hook, "gid_exec_me('x', false, '')", "gid_exec_done('%s', current_date, 's02', 'd', true, '')" % hook): check(not q("s02", "select public." + f)[0], "the app cannot call " + f.split("(")[0])
    svc = lambda f: db.must("begin; set local role service_role; select public.%s; commit;" % f)
    check(json.loads(svc("gid_exec_job('%s', '')" % ("x" * 64))) == {"ok": False}, "wrong secret: refused")
    j = json.loads(svc("gid_exec_job('%s', '')" % hook)); check([x["id"] for x in j["to"]] == READERS and j["to"][2]["chat"] == "", "the job goes to MD, System Admin, QS and PM only", j["to"])
    check(len(j["active"]) == len(STAFF), "people with an open account")
    day = j["day"]; claim = lambda s, h=hook, f="d": svc("gid_exec_claim('%s', '%s', '%s', '%s')" % (h, day, s, f))
    check(claim("s02") == "t" and claim("s02") == "f" and claim("s31", f="x") == "f", "one person, one day, one file, one time"); check(claim("s13") == "f" and claim("s01", "y" * 64) == "f", "not for a site engineer, not with a wrong secret")
    to = lambda f: [x["id"] for x in json.loads(svc("gid_exec_job('%s', '%s')" % (hook, f)))["to"]]
    check(to("d") == ["s01", "s31", "s33"] and to("p") == READERS and to("") == READERS, "the next call leaves out who got this file", (to("d"), to("p"), to("")))
    check(claim("s02", f="p") == "t" and to("") == ["s01", "s31", "s33"], "both files: finished for that person")
    me = lambda s, send, f='d': json.loads(svc("gid_exec_me('%s', %s, '%s')" % (T[s], send, f)))
    check(me("s31", "false")["id"] == "s31" and me("s02", "true").get("wait") is None and me("s02", "true")["wait"] and me("s02", "true", "p").get("wait") is None and not me("s13", "false")["ok"], "Send to my Telegram: readers only, each file once in 2 minutes")
    check(hook not in json.dumps(me("s02", "false")), "the secret never comes back")
    # GID Chat
    label = "'Daily executive report', '- Clients owe us'"; post = lambda h=hook: svc("gid_exec_chat('%s', '%s', %s)" % (h, day, label)); db.must("insert into public.exec_reports (id, day, data) values ('der-%s', '%s', '{}')" % (day, day))
    mem = lambda: db.must("select string_agg(staff_id, ',' order by staff_id) from public.chat_members where room_id = 'exec-daily' and left_at is null")
    check(post("z" * 64) == "f" and post() == "t" and post() == "f", "chat: one message a day, only with the secret"); check(mem() == ",".join(READERS), "the group = the readers", mem())
    check(q("s02", "select sender_id is null and record ->> 'id' = 'der-%s' from public.chat_messages where room_id = 'exec-daily'" % day)[1] == "t" and q("s13", "select count(*) from public.chat_messages where room_id = 'exec-daily'")[1] == "0", "a PM reads the message, a site engineer does not")
    check(db.must("select count(*) from public.notifications where tbl = 'chat_messages'") == "0", "no second Telegram message for it")
    q("s02", "insert into public.chat_members (room_id, staff_id) values ('exec-daily', 's13')"); check(mem() == ",".join(READERS), "nobody in the group can add another person", mem())
    send = lambda s, tbl: q(s, "insert into public.chat_messages (room_id, sender_id, kind, record) values ('exec-daily', '%s', 'record', '{\"tbl\": \"%s\", \"id\": \"der-%s\", \"label\": \"x\"}')" % (s, tbl, day))
    check(send("s02", "exec_reports")[0] and not send("s02", "invoices")[0], "Send to chat: this card is allowed, other tables are not"); check(int(db.must("select count(*) from public.notifications where tbl = 'chat_messages'")) == 3, "a person's own message alerts as always")
    db.must("update public.staff set groups = 'SITE', tags = '' where id = 's02'; delete from public.chat_messages where id = 'exec-%s'" % day); post(); check(mem() == "s01,s31,s33", "no longer a PM: out of the group with the next report", mem()); db.must("update public.staff set groups = 'PM', tags = 'PM' where id = 's02'")
    db.must("insert into public.app_settings (id, key, value) values ('set-daily_report', 'daily_report', '{\"chat\": false}'); delete from public.chat_messages where id = 'exec-%s'" % day); check(post() == "f", "switched off in Settings: nothing in the chat"); db.must("delete from public.app_settings where key = 'daily_report'; delete from public.exec_reports where day = '%s'" % day)
    dow = db.must("select extract(dow from (now() at time zone 'Asia/Phnom_Penh')::date)::int")
    sent = lambda: int(db.must("select count(*) from net.sent where url like '%/gid-daily/run'")); go = "select private.exec_start()"
    db.must(go); check(sent() == (0 if dow == "0" else 1), "18:30: the function is called on a working day"); n = sent()
    db.must("insert into public.holidays (id, date, name) values ('h1', (now() at time zone 'Asia/Phnom_Penh')::date, 'Holiday')"); db.must(go); check(sent() == n, "not on a holiday"); db.must("delete from public.holidays")
    db.must("insert into public.exec_reports (id, day, data) values ('der-%s', '%s', '{}')" % (day, day)); [claim(s) for s in READERS]; db.must(go); step = 0 if dow == "0" else 1; check(sent() == n + step, "18:45: called again when the presentation is not sent yet"); n = sent()
    # Settings → Daily report: only the MD and the System Admin
    val = '{"send": "d", "parts": {"money": {"d": false, "p": false}}}'; put = lambda s: q(s, "insert into public.app_settings (id, key, value) values ('set-daily_report', 'daily_report', '%s')" % val)
    check(not any(put(s)[0] for s in ("s31", "s02", "s13", "s34", None)), "QS, PM, site and Finance cannot change what the report shows")
    key = [s for s in ("s01", "s33") if T.get(s)]; check(put(key[0])[0] if key else False, "the MD / System Admin can", key)
    check(db.must("select updated_by from public.app_settings where key = 'daily_report'") == (key or [""])[0], "the change carries the name")
    check(not q("s02", "update public.app_settings set value = '{}' where key = 'daily_report' returning 1")[1], "a PM cannot change it back")
    db.must(go); check(sent() == n, "only the full document chosen: nothing to do when everybody has it"); db.must("delete from public.app_settings where key = 'daily_report'")
    [claim(s, f="p") for s in READERS]; db.must(go); check(sent() == n, "both files sent: nothing to do")
    # v145: one file, the daily report of about 3 pages
    for n_ in (1, 2):
        ok, o, e = db.run(read("update-v145.sql")); check(ok, "update-v145.sql runs (time %d)" % n_, e)
    files = lambda: db.must("select array_to_string(private.exec_files(), ',')"); check(files() == "s", "nothing chosen: only the daily report", files())
    check(to("s") == READERS and to("") == READERS and claim("s02", f="s") == "t" and claim("s02", f="s") == "f" and to("") == ["s01", "s31", "s33"] and claim("s31", f="x") == "f" and claim("s13", f="s") == "f", "the daily report: one time for each reader")
    db.must(go); check(sent() == n + step, "18:45: called for who has not got it"); n = sent(); [claim(s, f="s") for s in READERS]; db.must(go); check(sent() == n, "everybody has it: nothing to do")
    check(me("s02", "true", "s").get("wait") is None and me("s02", "true", "s")["wait"], "Send to my Telegram: the daily report too")
    for v, w in (("both", "d,p"), ("d", "d"), ("p", "p"), ("s", "s")):
        db.must("insert into public.app_settings (id, key, value) values ('set-daily_report', 'daily_report', '{\"send\": \"%s\"}')" % v); check(files() == w, "chosen %s: sends %s" % (v, w)); db.must("delete from public.app_settings where key = 'daily_report'")
    for f_ in ("gid_exec_job('%s', 's')" % hook, "gid_exec_claim('%s', current_date, 's02', 's')" % hook, "gid_exec_me('x', false, 's')"): check(not q("s02", "select public." + f_)[0], "still closed for the app: " + f_.split("(")[0])
    ok, o, e = db.run(read("undo-v145.sql")); check(ok and files() == "d,p" and claim("s01", f="s") == "f", "undo-v145.sql goes back", e)
    check(db.must("select schedule from cron.job where jobname = 'gid-daily'") == "30,45 11 * * 1-6", "18:30 and 18:45, Monday to Saturday")
    db.must("update public.staff set left_on = current_date where id = 's02'"); check(q("s02", "select count(*) from public.exec_reports")[1] in ("0", ""), "somebody who left reads nothing"); db.must("update public.staff set left_on = null where id = 's02'")
    db.must(read("update-v26.sql")); check(q("s13", "select count(*) from public.exec_reports")[1] == "0", "running update-v26.sql again does not open it")
    ok, o, e = db.run(read("undo-v144.sql")); check(ok and not q("s02", "select 1 from public.exec_reports")[0] and db.must("select count(*) from public.exec_reports") == "2" and db.must("select count(*) from cron.job where jobname = 'gid-daily'") == "0", "undo stops it and keeps the reports", e)
    db.must(read("update-v144.sql")); check(q("s31", "select count(*) from public.exec_reports")[1] == "2", "update-v144.sql opens it again")
finally:
    db.stop()
print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
