"""v142: early warning and "Sign everybody out" (supabase/update-v142.sql, undo-v142.sql), on a throw-away Postgres. Never touches the live database.
Run: python3 tests/test_v142_early_warning.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pg_full import PG, read
fails = []
def check(ok, name, more=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(more)[:300]))
    if not ok: fails.append(name)
STAFF = {"s01": ("EXEC", "MD,SYSADMIN", "101"), "s33": ("QS", "SYSADMIN", "133"), "s30": ("ENG", "DOC,BACKUPADMIN", "130"), "s13": ("SITE", "", "113"), "s31": ("QS", "HEAD", ""), "s35": ("ADMIN", "HR", "135")}
p = PG(); v = p.must
def sent(): return json.loads(v("select coalesce(json_agg(json_build_object('to',body->>'chat_id','t',body->>'text') order by id),'[]') from net.sent where url like '%telegram%'"))
def clear(): v("delete from net.sent")
def me(who, sql): return p.app("t-" + who, sql)
try:
    v(read("update-v142.sql"))   # a second time: safe
    v("delete from public.staff;" + "".join("insert into public.staff (id,name,groups,tags,telegram_chat_id) values ('%s','N-%s','%s','%s','%s');" % (i, i, g, t, c) for i, (g, t, c) in STAFF.items()))
    v("insert into private.settings (key,value) values ('telegram_bot_token','1:x') on conflict (key) do update set value=excluded.value; delete from private.warnings")
    v("".join("insert into private.accounts (staff_id,status,full_name,login_phone,pass_hash) values ('%s','active','N-%s','0%s',extensions.crypt('Right1234',extensions.gen_salt('bf',4)));" % (i, i, i[1:]) for i in STAFF)
      + "insert into public.device_sessions (id,staff_id,status) select 'd-'||staff_id, staff_id, 'active' from private.accounts;"
      + "insert into private.sessions (token_hash,account_id,expires_at,device_id,trust_hash) select private.token_hash('t-'||staff_id), id, now()+interval '1 day','d-'||staff_id,'tr-'||staff_id from private.accounts;"
      + "insert into private.trusted_devices (token_hash,account_id) select 'tr-'||staff_id, id from private.accounts;"
      + "insert into public.projects (id,code,name,pm_id,status) values ('p1','GID-A-001','A','s31','Active');"
      + "update public.app_settings set value='{\"on\":false}' where key='price_block';")
    clear()
    # wrong passwords
    acc = lambda s: v("select id from private.accounts where staff_id='%s'" % s)
    wrong = lambda s, n, ip="2.2.2.2": [p.app(None, "select set_config('x.y','',true)", ip) and v("select set_config('request.headers','{\"cf-connecting-ip\":\"%s\"}',false); select private.sign_in_note(%s,'wrong')" % (ip, "'" + acc(s) + "'" if s else "null")) for _ in range(n)]
    wrong("s13", 9); check(not sent(), "a colleague who forgets the password: no warning", sent())
    wrong("s13", 1); m = sent(); check(sorted(x["to"] for x in m) == ["101", "130", "133"] and "10 wrong passwords" in m[0]["t"] and "N-s13" in m[0]["t"], "10 in an hour: the MD and the admins get a message", m)
    clear(); wrong("s13", 3); check(not sent(), "not the same message again and again", sent())
    wrong("s01", 5); check(len(sent()) == 3, "an admin's account: after 5", sent())
    clear(); wrong(None, 20, "3.3.3.3"); check(len(sent()) == 3 and "3.3.3.3" in sent()[0]["t"], "20 from one internet connection", sent())
    # many changes
    clear(); r = me("s31", "insert into public.suppliers (id,name) select 'u'||g,'U' from generate_series(1,150) g"); check(r[0] and not sent(), "150 records: no warning", r)
    r = me("s31", "update public.suppliers set phone='1' where id in (select 'u'||g from generate_series(1,60) g)"); m = sent(); check(r[0] and len(m) == 3 and "N-s31 changed 210 records" in m[0]["t"], "over 200 in ten minutes: a warning, and the work goes on", m or r)
    clear(); me("s31", "update public.suppliers set phone='2'"); check(not sent(), "one message, not one for every save", sent())
    v("insert into private.settings (key,value) values ('warn_changes','20')"); me("s13", "insert into public.suppliers (id,name) select 'w'||g,'U' from generate_series(1,25) g"); check(len(sent()) == 3, "the number can be changed", sent())
    clear(); v("update public.suppliers set phone='3'"); check(not sent(), "work of the server itself does not count")
    # new admin
    v("update public.staff set tags='HEAD,X' where id='s31'"); check(not sent(), "another tag: nothing")
    r = me("s01", "update public.staff set tags='HEAD,SYSADMIN' where id='s31'"); m = sent(); check(r[0] and len(m) >= 3 and "N-s31 is now System Admin, given by N-s01" in m[0]["t"], "a new System Admin: a message with who gave it", m or r)
    v("update public.staff set tags='HEAD' where id='s31'"); clear()
    # the screen
    st = p.rpc("t-s01", "gid_security_status()"); check(st["ok"] and st["can_all"] and st["wrong"] >= 38 and st["people"] == 6 and len(st["list"]) >= 5 and "at" in st["list"][0], "Settings shows the warnings", st)
    check(p.rpc("t-s30", "gid_security_status()")["can_all"] is False, "the backup admin sees them, without the emergency button")
    check(not p.rpc("t-s13", "gid_security_status()")["ok"] and not p.rpc("t-s35", "gid_security_status()")["ok"] and not p.rpc(None, "gid_security_status()")["ok"], "nobody else sees them")
    check(not me("s01", "select * from private.warnings")[0], "the app cannot read the list itself")
    # an outsider who makes noise cannot hide the important warnings
    v("delete from private.sign_in_log; delete from private.warnings")
    for i in range(14): wrong(None, 20, "4.4.4.%d" % i)
    clear(); me("s01", "update public.staff set tags='HEAD,SYSADMIN' where id='s31'"); check(any("N-s31 is now System Admin" in x["t"] for x in sent()), "many wrong passwords from many places: the new admin is still told", sent()); v("update public.staff set tags='HEAD' where id='s31'")
    v("update public.staff set left_on=current_date where id='s30'"); clear(); v("delete from private.warnings"); me("s01", "update public.staff set left_on=null where id='s30'"); check(any("N-s30 is now backup admin" in x["t"] for x in sent()), "a former admin who comes back: a message", sent())
    # emergency button
    code = re.sub(r"--[^\n]*", "", read("update-v142.sql") + read("undo-v142.sql"))
    bare = [x[:90] for x in re.findall(r"(?:delete from [\w.]+|(?<!do )update [\w.]+ set)[^;]*;", code) if " where " not in x]
    check(not bare, "every delete and update has a condition (the live database refuses the others)", bare)
    v("update public.device_sessions set status='terminated' where id='d-s13'; update private.accounts set temp_hash='x', temp_expires=now()+interval '1 day' where staff_id='s35'; insert into private.backup_codes (account_id,code_hash) select id,'h' from private.accounts where staff_id='s35'")
    v("update private.accounts set status='active' where status<>'active'; update private.sessions set revoked_at=null, device_id=case when device_id='d-s13' then null else device_id end; update public.device_sessions set status='active' where id='d-s30'"); clear()
    clear(); v("delete from private.sign_in_log"); call = lambda s, pw, tok=None: p.rpc("t-" + s, "gid_sign_out_everyone('%s','%s','test')" % (tok or "t-" + s, pw))
    live = lambda: v("select string_agg(a.staff_id, ',' order by a.staff_id) from private.sessions s join private.accounts a on a.id=s.account_id where s.revoked_at is null")
    check(call("s13", "Right1234")["error"] == "not_allowed" and call("s30", "Right1234")["error"] == "not_allowed" and call("s35", "Right1234")["error"] == "not_allowed", "only the MD and the System Admin")
    check(call("s33", "Wrong")["error"] == "wrong" and live().count("s") == 6, "not without the password"); check(call("s33", "Right1234", "nonsense")["error"] == "no_session", "not without a sign-in")
    v("insert into private.identities (provider,subject,account_id) select 'google','g1',id from private.accounts where staff_id='s13'")
    r = call("s33", "Right1234"); check(r == {"ok": True, "people": 5}, "everybody signed out", r); check(live() == "s33", "only the person who pressed stays", live())
    check(v("select string_agg(id, ',') from public.device_sessions where status='active'") == "d-s33", "the devices list says the same"); check(v("select string_agg(token_hash, ',') from private.trusted_devices where revoked_at is null") == "tr-s33", "known devices are forgotten")
    check(v("select count(*) from private.identities") == "0", "connected Google sign-ins must be connected again, also without an active device"); check(v("select count(*) from private.accounts where temp_hash is not null") == "0" and v("select count(*) from private.backup_codes where used_at is null") == "0", "unused temporary passwords and emergency codes end too"); m = sent(); check(len(m) == 3 and "N-s33 signed everybody out (5 people): test" in m[0]["t"], "the MD and the admins are told", m)
    check(v("select actor_id||action from public.audit_log order by at desc limit 1") == "s33Everybody signed out", "written in the activity log"); check(not me("s13", "update public.suppliers set phone='9'")[0] or v("select count(*) from public.suppliers where phone='9'") == "0", "a signed-out phone changes nothing")
    for _ in range(5): call("s33", "Wrong")
    check(call("s33", "Right1234")["error"] == "locked", "guessing the password does not work")
    # unused sign-ins: off until it is switched on
    v("update private.sessions set revoked_at=null, last_seen=now()-interval '40 days' where token_hash=private.token_hash('t-s13')"); v("select private.security_night()"); check("s13" in live(), "unused sign-ins stay: the rule is off")
    v("insert into private.settings (key,value) values ('end_unused_days','30'); select private.security_night()"); check(live() == "s33", "switched on: 40 days unused ends, the one in use stays", live())
    # never in the way
    v("alter table private.change_count rename to cc; alter table private.warnings rename to ww"); check(me("s33", "insert into public.suppliers (id,name) values ('zz','Z')")[0], "a broken warning never stops a save"); v("alter table private.cc rename to change_count; alter table private.ww rename to warnings")
    check(v("select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='private' and p.proname in ('warn','warn_sign_in','count_changes','warn_new_admin','security_night') and has_function_privilege('anon',p.oid,'execute')") == "0", "the app cannot call the inside functions")
    v(read("undo-v142.sql")); check(me("s33", "insert into public.suppliers (id,name) values ('zy','Z')")[0] and v("select count(*) from pg_trigger where tgname like 'z\\_count%'") == "0" and v("select private.sign_in_note(null,'wrong')") == "", "undo: everything works as before")
finally: p.stop()
print("\nALL PASS" if not fails else "\n%d FAILED: %s" % (len(fails), "; ".join(fails))); sys.exit(1 if fails else 0)
