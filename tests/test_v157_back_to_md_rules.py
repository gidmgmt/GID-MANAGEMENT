"""v157: a total higher than the MD approved goes back to the MD (supabase/update-v157.sql, undo-v157.sql), on a throw-away Postgres.
Never touches the live database. Run: python3 tests/test_v157_back_to_md_rules.py"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from pg_full import PG
SQL = os.path.join(HERE, "..", "supabase"); read = lambda f: open(os.path.join(SQL, f)).read()
fails = []
def check(ok, name, more=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(more)[:220]))
    if not ok: fails.append(name)
def j(x): return "'" + json.dumps(x).replace("'", "''") + "'::jsonb"
STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s03": ("PM", ""), "s31": ("QS", "HEAD"), "s33": ("QS", "SYSADMIN"), "s39": ("ADMIN", "PROC"), "s13": ("SITE", "")}
p = PG(upto=156)
def do(who, sql): return p.app("t-" + who, sql)
def ok(who, sql, name): r = do(who, sql); check(r[0], name, r[2]); return r[0]
def no(who, sql, name, why=""): r = do(who, sql); check(not r[0] and why in r[2] and "syntax" not in r[2] and "does not exist" not in r[2], name, r)
def h(*l): return [{"at": "2026-12-31T01:00:00Z", "by": b, "action": a, "note": ""} for b, a in l]
S = lambda *r: [{"role": x, "label": x} for x in r]
FULL = S("PM", "QS", "MD", "PROC")
def item(rate=60, qty=10, stock=0): return [{"item_id": "", "name": "Pipe", "qty": qty, "from_stock": stock, "to_order": qty - stock, "unit_cost": rate}]
def upd(id_, **k): return "update public.requests set %s where id='%s'" % (",".join("%s=%s" % (c, j(v) if isinstance(v, (list, dict)) else "'%s'" % v if isinstance(v, str) else "null" if v is None else str(v)) for c, v in k.items()), id_)
def po(id_, req, amt): return "insert into public.purchase_orders (id,po_no,request_id,project_id,amount,status) values ('%s','PO-%s','%s','p1',%s,'Ordered')" % (id_, id_, req, amt)
def put(id_, step, amount, items, steps=FULL, status="Pending"):
    p.must("insert into public.requests (id,ref_no,type,project_id,requester_id,title,status,amount,steps,step_index,items,history) values ('%s','REQ-%s','Material','p1','s13','Pipe','%s',%s,%s,%s,%s,%s)" % (id_, id_, status, amount, j(steps), step, j(items), j(H0)))
val = lambda sql: p.must(sql)
H0 = h(("s13", "Submitted"))
HIGH = "higher than the MD approved"
try:
    p.must("delete from public.staff;" + "".join("insert into public.staff (id,name,groups,tags) values ('%s','%s','%s','%s');" % (i, i, g, t) for i, (g, t) in STAFF.items()))
    p.must("".join("insert into private.accounts (staff_id,status,full_name,login_phone,pass_hash) values ('%s','active','%s','0%s','x');" % (i, i, i[1:]) for i in STAFF)
           + "insert into private.sessions (token_hash,account_id,expires_at) select private.token_hash('t-'||staff_id), id, now()+interval '1 day' from private.accounts;"
           + "insert into public.projects (id,code,name,pm_id,status) values ('p1','GID-A-001','A','s03','Active');insert into public.project_members (id,project_id,staff_id,role) values ('m1','p1','s13','Site Engineer');"
           + "update private.settings set value='on' where key in ('money_guard','records_guard');")
    put("old1", 3, 600, item()); put("old2", 1, 600, item()); put("old3", 4, 600, item(), status="Approved")
    p.must(read("update-v157.sql"))
    check(val("select string_agg(id||':'||coalesce(md_amount::text,'-'), ' ' order by id) from public.requests") == "old1:600 old2:- old3:-", "requests already approved by the MD keep today's total as approved")
    # the way through: QS → MD → Procurement raises the price → MD again → order
    put("r1", 2, 600, item()); H = H0 + h(("s01", "Approved"))
    no("s33", upd("r1", step_index=3, history=H0 + h(("s33", "Approved"))), "nobody else does the MD step")
    no("s01", upd("r1", step_index=3, history=H, md_amount=550), "the MD approves only the total he saw", "This record changed")
    for g in (550, 600): no("s13", upd("r1", step_index=3, history=H0 + h(("s13", "Approved")), md_amount=g), "others get the same answer for any total (%s)" % g, "waiting for someone else")
    ok("s01", upd("r1", step_index=3, history=H, md_amount=600), "the MD approves")
    check(val("select md_amount from public.requests where id='r1'") == "600", "his total is kept")
    up = lambda who, amt, rate, **k: upd("r1", items=item(rate), amount=amt, history=H + h((who, "Unit rates updated")), **k)
    no("s39", up("s39", 700, 70), "Procurement cannot simply raise the total", HIGH)
    no("s31", up("s31", 700, 70), "QS cannot either", HIGH)
    no("s39", up("s39", 700, 70, md_amount=700), "also not by sending another approved total", HIGH)
    no("s39", po("o1", "r1", 700), "no order above what the MD approved", HIGH)
    no("s39", upd("r1", step_index=4, status="Approved", proc_status="Ordered", items=item(70), history=H + h(("s39", "Approved"))), "no closing with higher prices")
    back = lambda who, amt, rate, **k: upd("r1", **{**dict(items=item(rate), amount=amt, step_index=2, proc_status="", history=H + h((who, "Back to the MD"))), **k})
    no("s13", back("s13", 700, 70), "site staff cannot send it back"); no("s39", back("s39", 600, 60), "not back without a higher total")
    no("s39", back("s39", 700, 70, step_index=1), "only to the MD step"); no("s39", back("s39", 700, 70, step_index=-2), "and to a real step number"); no("s39", back("s39", 650, 70), "the total must match the items", "does not match")
    no("s39", back("s39", 700, 70, title="x", needed_by="2027-01-01"), "nothing else changes with it"); no("s39", back("s31", 700, 70), "always in the own name")
    no("s39", back("s39", 1400, 70, items=[dict(item(70)[0], qty=20, to_order=20)]), "not with another quantity")
    ok("s39", back("s39", 700, 70), "Procurement sends it back to the MD"); H += h(("s39", "Back to the MD"))
    check(val("select step_index||':'||amount||':'||md_amount||':'||status from public.requests where id='r1'") == "2:700:600:Pending", "it waits for the MD, who sees both totals")
    no("s39", po("o1", "r1", 700), "no order while it waits"); no("s39", upd("r1", step_index=3, history=H + h(("s39", "Approved"))), "Procurement cannot approve it himself")
    no("s01", upd("r1", step_index=3, history=H + h(("s01", "Approved")), md_amount=600), "an old approval of 600 does not count for 700", "This record changed")
    ok("s01", upd("r1", step_index=3, history=H + h(("s01", "Approved")), md_amount=700), "the MD approves again"); H += h(("s01", "Approved"))
    ok("s39", up("s39", 650, 65), "a lower total needs no new approval"); H += h(("s39", "Unit rates updated"))
    ok("s39", up("s39", 690, 69), "up again, still not more than the MD approved"); H += h(("s39", "Unit rates updated"))
    check(val("select md_amount from public.requests where id='r1'") == "700", "the approved total stays")
    ok("s39", po("o1", "r1", 690), "the order is made"); ok("s39", upd("r1", step_index=4, status="Approved", proc_status="Ordered", history=H + h(("s39", "Approved"))), "and the request is closed")
    ok("s13", upd("r1", proc_status="Delivered to site"), "the site receives it")
    # less in the store than expected
    put("r2", 3, 300, item(60, 10, 5)); p.must("update public.requests set md_amount=300 where id='r2'")
    no("s39", po("o2", "r2", 600), "the store has less: a bigger order is refused", HIGH)
    ok("s39", upd("r2", items=item(60), amount=600, step_index=2, history=H0 + h(("s39", "Back to the MD"))), "and goes back to the MD")
    # the MD himself, and requests without an MD step
    put("r3", 3, 600, item()); p.must("update public.requests set md_amount=600 where id='r3'")
    ok("s01", upd("r3", items=item(80), amount=800, history=H0 + h(("s01", "Unit rates updated"))), "the MD raises it himself")
    check(val("select md_amount from public.requests where id='r3'") == "800", "that counts as his approval"); ok("s39", po("o3", "r3", 800), "Procurement orders it")
    put("r4", 2, 200, item(20), S("PM", "QS", "PROC")); ok("s39", upd("r4", items=item(30), amount=300, history=H0 + h(("s39", "Unit rates updated"))), "under USD 500 with no MD step: as before")
    ok("s39", po("o4", "r4", 300), "and ordered")
    no("s39", upd("old1", items=item(61), amount=610, history=H0 + h(("s39", "x"))), "older requests follow the rule too", HIGH)
    half = item(58.91, 8.5) + [dict(item(0, 3)[0], name="Bend")]; put("r6", 3, 500.73, half); p.must("update public.requests set md_amount=500.73 where id='r6'")
    ok("s39", po("o6", "r6", 500.73), "a half cent rounded the other way: ordered"); half[1].update(from_stock=3, to_order=0)
    ok("s39", upd("r6", step_index=4, status="Approved", proc_status="Ordered", items=half, history=H0 + h(("s39", "Approved"))), "and closed")
    # prices hidden, switches, again, undo
    p.must("delete from public.app_settings where key='price_block'; insert into public.app_settings (id,key,value) values ('pb157','price_block','{\"on\":true}')")
    r = p.app("t-s13", "select public.gid_price_rows('requests', array['r1'])"); check(r[0] and '"md_amount": null' in r[1], "site staff do not see the approved total", r)
    check(not p.app("t-s13", "select md_amount from public.requests")[0], "also not by reading the table")
    p.must("update private.settings set value='watch' where key='money_guard'"); ok("s39", upd("old1", items=item(61), amount=610, history=H0 + h(("s39", "x"))), "watching only: nothing refused")
    check("higher than" in val("select string_agg(why,' ') from private.guard_log"), "but written down"); p.must("update private.settings set value='on' where key='money_guard'")
    p.must(read("update-v157.sql")); check(val("select md_amount from public.requests where id='r3'") == "800", "running the file again changes nothing")
    p.must(read("undo-v157.sql")); put("r5", 3, 600, item()); ok("s39", upd("r5", items=item(70), amount=700, history=H0 + h(("s39", "Unit rates updated"))), "undo: as in version 156")
    no("s39", upd("r5", amount=1), "and the other checks still work"); p.must("update public.requests set md_amount=99999 where id='r5'; update public.requests set amount=600 where id='r5'"); p.must(read("update-v157.sql"))
    check(val("select md_amount from public.requests where id='r5'") == "600", "put back: starts from today's totals")
finally: p.stop()
print("\nALL PASS" if not fails else "\nFAILED: %s" % fails); sys.exit(1 if fails else 0)
