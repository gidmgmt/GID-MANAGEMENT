"""v156: limits for new accounts and "Forgot password", and a closed account that does not keep its owner out
(supabase/update-v156.sql, undo-v156.sql), on a throw-away Postgres. Never touches the live database. Run: python3 tests/test_v156_limits.py"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pg_full import PG, read
fails = []
def check(ok, name, more=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(more)[:300]))
    if not ok: fails.append(name)
STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s33": ("QS", "SYSADMIN"), "s35": ("ADMIN", "HR"), "s13": ("SITE", ""), "s14": ("SITE", "")}
p = PG(); v = p.must
sent = lambda: json.loads(v("select coalesce(json_agg(body->>'text'),'[]') from net.sent where url like '%telegram%'"))
clear = lambda: v("delete from net.sent; delete from private.warnings")
old = lambda t="16 minutes": v("update private.sign_in_log set at = at - interval '%s'" % t)
n = lambda s: "0120000" + s[1:]
def sign(s, pw="Right1234", trust="", ip="1.1.1.1"): return p.rpc(None, "gid_sign_in('%s','%s','','%s','Phone')" % (n(s), pw, trust), ip)
def up(i, ip="6.6.6.6", pw="Good12345"): return p.rpc(None, "gid_sign_up('0977%05d','%s','New %d','')" % (i, pw, i), ip)
try:
    v(read("update-v156.sql"))   # a second time: safe
    v("delete from public.staff;" + "".join("insert into public.staff (id,name,groups,tags,telegram_chat_id) values ('%s','N-%s','%s','%s','1%s');" % (i, i, g, t, i[1:]) + "insert into private.accounts (staff_id,status,full_name,login_phone,pass_hash) values ('%s','active','N-%s','855%s',extensions.crypt('Right1234',extensions.gen_salt('bf',4)));" % (i, i, n(i)[1:]) for i, (g, t) in STAFF.items()))
    v("insert into private.settings (key,value) values ('telegram_bot_token','1:x') on conflict (key) do update set value=excluded.value")
    # the account lock
    a = sign("s13"); mark = a.get("trust"); check(a["ok"] and mark, "sign in, the device gets its mark", a)
    r = [sign("s13", "bad%d" % i, ip="9.9.9.9") for i in range(6)]; check(r[4]["error"] == "wrong" and r[5]["error"] == "locked", "a stranger: five wrong passwords close the account", r)
    check(sign("s13", ip="9.9.9.9").get("error") == "locked" and sign("s13", trust="f" * 64, ip="9.9.9.9").get("error") == "locked", "closed for an unknown device, also with a made-up mark")
    check(sign("s13", trust=mark, ip="5.5.5.5")["ok"], "the owner still signs in on the known phone")
    check(sign("s13", ip="9.9.9.9").get("error") == "locked", "that does not open the account for the stranger")
    check(sign("s14", trust=mark, ip="9.9.9.9")["ok"] and sign("s14", "x", trust=mark, ip="9.9.9.9")["error"] == "wrong" and v("select failed_count from private.accounts where staff_id='s14'") == "1", "the mark of one person means nothing for another")
    r = [sign("s13", "bad", mark, "5.5.5.5") for i in range(6)]; check(r[4]["error"] == "wrong" and r[5]["error"] == "locked" and 1 <= r[5]["minutes"] <= 15, "the known phone has five tries of its own", r)
    check(sign("s13", trust=mark, ip="5.5.5.5").get("error") == "locked", "then it waits too, with the right password")
    v("update private.accounts set locked_until=null, failed_count=0"); m2 = sign("s13", ip="5.5.5.6")["trust"]; [sign("s13", "bad", m2) for i in range(5)]; check(sign("s13", trust=m2).get("error") == "locked" and sign("s13", trust=mark)["ok"], "tries on one phone do not close the other phone of the same person")
    old(); check(sign("s13", trust=m2)["ok"], "after 15 minutes it works again")
    [sign("s13", "bad", mark) for i in range(4)]; check(sign("s13", trust=mark)["ok"] and sign("s13", "bad", mark)["error"] == "wrong" and sign("s13", trust=mark)["ok"], "a good sign-in starts the count again")
    v("update private.trusted_devices set revoked_at=now()"); [sign("s13", "bad", ip="9.9.9.8") for i in range(5)]; check(sign("s13", trust=mark).get("error") == "locked", "a device that was signed out for good is not known any more")
    # the pause of a connection
    v("delete from private.sign_in_log; update private.accounts set locked_until=null, failed_count=0; update private.trusted_devices set revoked_at=null"); clear()
    r = [sign("s14", "bad", ip="8.8.8.8") for i in range(31)]; check(r[30]["error"] == "locked" and v("select count(*) from private.sign_in_log where ip='8.8.8.8' and result='ip_limit'") == "1", "tries on a closed account count for the pause of the connection", r[-1])
    k = v("select count(*) from private.sign_in_log"); [sign("s01", "bad", ip="8.8.8.8") for i in range(5)]; check(v("select count(*) from private.sign_in_log") == k and v("select coalesce(failed_count,0) from private.accounts where staff_id='s01'") == "0", "a paused connection cannot touch other accounts and writes nothing")
    check(sign("s33", ip="8.8.8.8").get("error") == "locked" and sign("s13", trust=mark, ip="8.8.8.8")["ok"], "in a paused place a known phone still signs in")
    check(any("one internet connection" in t for t in sent()), "and the admins are told", sent())
    # new accounts
    v("delete from private.sign_in_log"); clear()
    check(up(1, pw="short")["error"] == "weak_password" and v("select count(*) from private.sign_in_log") == "0", "a weak password is refused before anything else")
    r = [up(i) for i in range(1, 12)]; check(all(x["ok"] for x in r[:10]) and r[10]["error"] == "many", "10 new accounts an hour from one connection", r)
    check(sum("10 new accounts" in t for t in sent()) == 2, "the MD and the admins get one warning each", sent())
    check(up(20, "7.7.7.7")["ok"], "another place can still ask")
    check(up(20, "7.7.7.8")["error"] == "exists", "an account twice: the same answer as before")
    r = [up(20, "7.7.7.8") for i in range(20)]; check(r[18]["error"] == "exists" and r[19]["error"] == "many", "asking which numbers have accounts stops after 20", r[17:])
    r = [up(100 + i, "10.0.0.%d" % (i // 5)) for i in range(35)]; check(v("select count(*) from private.accounts where status='pending'") == "40" and r[-1]["error"] == "many", "from many places: 40 waiting accounts a day", r[-1])
    v("update private.accounts set status='rejected' where status='pending'"); check(up(300, "7.7.7.9")["ok"], "after HR cleans up it works again")
    old("2 hours"); check(up(301)["ok"], "and the first connection can ask again after an hour")
    v("delete from private.sign_in_log; update private.accounts set status='rejected' where status='pending'")
    with ThreadPoolExecutor(16) as ex: r = list(ex.map(lambda i: up(400 + i, "11.1.1.1"), range(40)))
    check(sum(x["ok"] is True for x in r) <= 10 and all(x["ok"] or x["error"] in ("many", "busy") for x in r), "40 at the same moment: never more than 10", [x for x in r if not x["ok"]][:2])
    v("delete from private.sign_in_log; update private.accounts set status='rejected' where status='pending'")
    with ThreadPoolExecutor(3) as ex: r = list(ex.map(lambda i: up(450 + i, "11.1.1.2"), range(3)))
    check(all(x["ok"] for x in r), "three colleagues at the same moment in the office: all three", r)
    with ThreadPoolExecutor(30) as ex: r = list(ex.map(lambda i: up(600 + i, "20.0.%d.1" % i), range(90)))
    check(int(v("select count(*) from private.accounts where status='pending'")) <= 40, "90 places at the same moment: never more than 40", v("select count(*) from private.accounts where status='pending'"))
    v("delete from private.sign_in_log; update private.accounts set status='rejected' where status='pending'")
    r = [up(800 + i, "2001:db8:1:2::%x" % (i + 1)) for i in range(12)]; check(sum(x["ok"] is True for x in r) == 10 and up(820, "2001:db8:1:3::1")["ok"], "many addresses of one line count as one connection", r)
    v("update private.accounts set status='rejected' where status='pending'"); up(830, "::ffff:33.1.1.1"); check(v("select ip from private.sign_in_log order by id desc limit 1") == "33.1.1.1", "an address written in two ways is one address")
    v("update private.accounts set status='rejected' where status='pending'")
    # a new account with Google: the same limit
    v("delete from private.sign_in_log"); [up(500 + i, "12.1.1.1") for i in range(10)]
    t = v("select public.gid_oauth_ticket('google','sub1','a@b.com','A','newone@example.com','')"); check(p.rpc(None, "gid_oauth_sign_up('%s','A','','')" % t, "12.1.1.1")["error"] == "many", "Google sign-up has the same limit")
    # forgot password
    v("delete from private.sign_in_log"); clear(); ask = lambda s, ip="4.4.4.4": p.rpc(None, "gid_forgot_password('%s')" % n(s), ip)
    r = [ask(s) for s in STAFF for _ in range(3)]; check(all(x == {"ok": True} for x in r), "Forgot password: always the same answer", r)
    check(v("select sum(reset_count) from private.accounts") == "10" and v("select count(*) from private.sign_in_log where result='forgot'") == "10", "10 an hour from one connection")
    check(any("Forgot password" in t and "times" in t for t in sent()), "a warning to the admins", sent())
    v("delete from private.sign_in_log; update private.accounts set reset_count=0")
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda i: ask(list(STAFF)[i % 5], "4.4.4.6"), range(30)))
    check(int(v("select sum(reset_count) from private.accounts")) <= 10, "30 at the same moment: never more than 10")
    v("delete from private.sign_in_log; update private.accounts set reset_count=0"); check(all(p.rpc(None, "gid_forgot_password('0999888%03d')" % i, "4.4.4.4") == {"ok": True} for i in range(12)) and v("select count(*) from private.sign_in_log where result='forgot_none'") == "10", "numbers without an account: the same answer, always, and the same limit")
    v("update private.accounts set reset_count=0"); ask("s14", "4.4.4.5"); check(v("select reset_count from private.accounts where staff_id='s14'") == "1", "another place still works")
    # a flood
    v("delete from private.traffic"); clear(); w = lambda t: v("select coalesce(private.traffic_watch(%d)::text,'-')" % t); step = lambda m=5: v("update private.traffic set at = at - interval '%d minutes'" % m)
    check(w(1000) == "-" and w(99999999) == "-", "the first look only remembers the number"); step(); check(w(4000) == "3000" and not sent(), "a busy morning: nothing", sent())
    step(); check(29000 < int(w(34000)) <= 30000 and sum("unusually many requests: about 30000" in t for t in sent()) == 2, "a flood: a message to the MD and the admins", sent())
    clear2 = v("delete from net.sent"); step(); w(64000); check(not sent(), "one message in an hour"); step(60); check(w(900000) == "-" and any("did not look" in t for t in sent()), "after a long gap it starts again, and says so", sent()); v("delete from net.sent"); step(); check(w(5) == "-", "and after the counter was reset")
    v("delete from private.warnings; insert into private.settings (key,value) values ('warn_requests','100')"); step(); w(300); check(len(sent()) == 2, "the number can be changed", sent())
    check(v("select private.traffic_watch() is null") == "t" and v("select count(*) from cron.job where jobname='gid-traffic'") == "1", "runs by itself every 5 minutes, once")
    # rights and the way back
    check(v("select bool_or(has_function_privilege('anon', o, 'execute')) from unnest(array['private.sign_in_wait()','private.req_ip()','private.one_at_a_time(text)','private.sign_up_full()','private.traffic_watch(bigint)','private.sign_in(text,text,text,text,text,boolean)']) o") == "f", "the inner parts cannot be called from outside")
    v("delete from private.sign_in_log; update private.accounts set locked_until=null, failed_count=0"); src = lambda: v("select md5(string_agg(md5(prosrc), '' order by proname)) from pg_proc where proname in ('sign_in','sign_in_wait','gid_sign_up','gid_forgot_password','req_ip')")
    new = src(); v(read("undo-v156.sql")); back = src(); check(back != new and sign("s14")["ok"], "undo: the earlier rules again")
    v(read("update-v156.sql")); check(src() == new, "and forward again")
finally: p.stop()
print("\nALL PASS" if not fails else "\n%d FAILED: %s" % (len(fails), "; ".join(fails))); sys.exit(1 if fails else 0)
