"""v124: site and design staff do not read prices (supabase/update-v124.sql, undo-v124.sql), run on a throw-away Postgres on
this machine. Never touches the live database. Needs PostgreSQL installed (skipped if it is not).
Run: python3 tests/test_v124_price_block.py
"""
import json
import glob, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
bins = sorted(glob.glob("/usr/lib/postgresql/*/bin")) or ([os.path.dirname(shutil.which("initdb"))] if shutil.which("initdb") else [])
if not bins:
    print("SKIPPED: PostgreSQL is not installed here"); sys.exit(0)
BIN = bins[-1]
AS = ["runuser", "-u", "postgres", "--"] if os.geteuid() == 0 else []  # Postgres refuses to run as root
DIR = tempfile.mkdtemp(prefix="gid-pg-"); os.chmod(DIR, 0o777)
fails = []


def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)


def read(f): return open(os.path.join(ROOT, "supabase", f), encoding="utf-8").read()


def fn(sql, name):  # one "create or replace function <name>(...) ... $$;" out of a file
    m = re.search(r"create or replace function " + re.escape(name) + r"\(.*?\$\$.*?\$\$;", sql, re.S)
    return m.group(0)


def psql(sql):
    r = subprocess.run(AS + [BIN + "/psql", "-h", DIR, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"], input=sql, capture_output=True, text=True)
    return r.returncode == 0, r.stdout.strip(), r.stderr.strip()


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TYPES = {"text": "text", "int": "int", "numeric": "numeric", "jsonb": "jsonb", "date": "date", "timestamptz": "timestamptz", "boolean": "boolean"}


def as_app(who, sql):
    h = '{"x-gid-session":"tok-%s"}' % who if who else "{}"
    return psql("begin; set local role anon; select set_config('request.headers', '%s', true) \\g /dev/null\n%s; commit;" % (h, sql))


def rows(who, t, ids=None):
    ok, out, e = as_app(who, "select public.gid_price_rows('%s', %s)" % (t, "array['%s']" % ids if ids else "null")); assert ok, e
    return json.loads(out)


def admin(sql): return psql(sql)[1]
def yes(who, sql, name): ok, out, e = as_app(who, sql); check(ok, name + " " + e); return out


MONEY = ["projects", "requests", "purchase_orders", "variations", "stock_items", "site_visits", "plan_versions", "sub_contracts", "sub_payments", "cost_lines", "claims", "invoices", "monthly_costs"]
STAFF = {"s01": ("EXEC", "MD,SYSADMIN"), "s31": ("QS", ""), "s03": ("PM", ""), "s35": ("FIN,ADMIN", "HR"), "s30": ("ENG", "DOC,BACKUPADMIN"), "s13": ("SITE", ""), "s14": ("SITE", "QAQC"), "s18": ("DESIGN", "HEAD"), "s19": ("DESIGN", ""), "s20": ("SITE,PM", ""), "s21": ("SITE", "PROC"), "s22": ("SITE,DESIGN", ""), "s43": ("", "")}
SECRET = "7777"  # every price in the test data contains it
try:
    subprocess.run(AS + [BIN + "/initdb", "-D", DIR + "/d", "-U", "postgres", "-A", "trust"], check=True, capture_output=True)
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-w", "-o", "-k %s -c listen_addresses=''" % DIR, "-l", DIR + "/log", "start"], check=True, capture_output=True)
    v20, v26, schema = read("update-v20.sql"), read("update-v26.sql"), read("schema.sql")
    tables = [m for m in re.findall(r"create table if not exists public\.(\w+) \([^;]*?\n\);", schema)] or []
    make = "".join(m.group(0) for m in re.finditer(r"create table (?:if not exists )?public\.(\w+) \(.*?\);", schema, re.S) if m.group(1) in MONEY + ["staff", "app_settings", "audit_log", "notifications"])
    ok, _, e = psql("create role anon; create role authenticated; create schema private; create schema extensions;" + make + """
create table private.accounts (id uuid primary key default gen_random_uuid(), staff_id text, status text);
create table private.sessions (token_hash text primary key, account_id uuid, expires_at timestamptz, revoked_at timestamptz);
""" + fn(v20, "private.token_hash") + fn(v20, "private.session_account") + fn(v26, "public.gid_req_staff") + schema[schema.index("create or replace function public.check_md_step"):].split("execute function public.check_md_step();")[0] + "execute function public.check_md_step();"
      + "revoke all on function public.gid_req_staff() from public; grant execute on function public.gid_req_staff() to anon, authenticated; grant usage on schema public to anon; grant all on all tables in schema public to anon, authenticated;"
      + "".join("alter table public.%s enable row level security; create policy \"signed-in staff\" on public.%s for all to anon, authenticated using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);" % (t, t) for t in MONEY + ["staff", "app_settings", "audit_log", "notifications"])
      + "".join("insert into public.staff (id, name, groups, tags) values ('%s', '%s', '%s', '%s'); insert into private.accounts (staff_id, status) values ('%s', 'active');" % (i, i, g, t, i) for i, (g, t) in STAFF.items())
      + "insert into private.sessions select private.token_hash('tok-' || staff_id), id, now() + interval '1 day' from private.accounts;" + """
insert into public.projects (id, code, contract_value, budget, progress) values ('p1', 'GID-A-001', 7777, 17777, 10);
insert into public.stock_items (id, code, name, unit_cost) values ('i1', 'C1', 'Cement', 777.70), ('i2', 'C2', 'Tape', 2.50);
insert into public.requests (id, ref_no, type, requester_id, amount, status, step_index, items, history, steps) values
 ('r1', 'REQ-1', 'Material', 's13', 7777, 'Pending', 0, '[{"item_id":"i1","name":"Cement","qty":10,"to_order":10,"unit_cost":777.70}]', '[{"action":"Unit rates updated","note":"Cement: no rate → $7,777.70 · total $77,770"}]', '[{"role":"MD"}]'),
 ('r2', 'REQ-2', 'Petty cash', 's13', 45, 'Pending', 0, '[]', '[]', '[]'), ('r3', 'REQ-3', 'Payment', 's14', 7777, 'Pending', 0, '[]', '[]', '[{"role":"MD"}]');
insert into public.purchase_orders (id, po_no, request_id, project_id, amount, status, items) values ('o1', 'PO-1', 'r1', 'p1', 7777, 'Ordered', '[{"item_id":"i1","name":"Cement","qty":10,"unit_cost":777.70}]');
insert into public.variations (id, vo_no, amount, markup_pct, lines, history) values ('v1', 'VO-1', 7777, 5, '[{"item":"Pipe","qty":1,"rate":7777}]', '[{"action":"Priced","note":"$7,777"}]');
insert into public.site_visits (id, svr_no, author_id, budget_min, budget_max, est_value, quote_value) values ('sv1', 'SVR-1', 's13', 1, 2, 3, 4), ('sv2', 'SVR-2', 's31', 7777, 7777, 7777, 7777);
insert into public.plan_versions (id, project_id, version, packages) values ('pv1', 'p1', 1, '[{"scope":"MEP","weight":100,"boq_amount":7777}]');
insert into public.sub_contracts (id, contract_value, scope) values ('k1', 7777, 'Tiles'); insert into public.sub_payments (id, claimed, certified, retention_amt) values ('sp1', 7777, 7777, 7777);
insert into public.cost_lines (id, budget) values ('c1', 7777); insert into public.claims (id, claimed) values ('cl1', 7777); insert into public.invoices (id, inv_no, amount) values ('n1', 'AP-0001', 7777); insert into public.monthly_costs (id, spent) values ('m1', 7777);
insert into public.audit_log (id, actor_id, tbl, summary) values ('a1', 's31', 'cost_lines', 'BOQ MEP: $7,777'), ('a2', 's03', 'projects', 'GID-A-001 progress 40% (MEP 40%)');
insert into public.notifications (id, to_id, title, amount, tbl) values ('x1', 's31', 'bill', '$7,777', 'invoices'), ('x2', 's13', 'hello', '', 'tasks');""")
    check(ok, "test database ready " + e)
    before = {t: admin("select jsonb_agg(to_jsonb(q) order by id) from public.%s q" % t) for t in MONEY}
    for n in (1, 2):
        ok, out, e = psql(read("update-v124.sql")); check(ok and "9|1|2|t" in out, "update-v124.sql runs (time %d) %s %s" % (n, out[-20:], e))
    BLOCKED, OPEN = ["s13", "s14", "s18", "s19", "s22"], ["s01", "s31", "s03", "s35", "s30", "s20", "s21", "s43"]
    for w in BLOCKED:
        seen = {t: rows(w, t) for t in MONEY}; txt = json.dumps({t: [r for r in v if not (w == "s14" and r["id"] == "r3")] for t, v in seen.items()})
        check(SECRET not in txt and "777.7" not in txt and "7,777" not in txt and "77,770" not in txt, w + " reads no price in any table")
        check(all(len(seen[t]) == (0 if t in ("cost_lines", "claims", "invoices", "monthly_costs") else len(json.loads(before[t]))) for t in MONEY), w + " still sees the records themselves")
        check(as_app(w, "select count(*) from public.audit_log")[1] == "1" and "progress 40%" in as_app(w, "select summary from public.audit_log")[1], w + " sees the progress log, not the amounts")
        check(as_app(w, "select count(*) from public.notifications where to_id <> '%s'" % w)[1] == "0", w + " does not read other people's alerts")
    for w in OPEN: check(all(json.dumps(rows(w, t), sort_keys=True) == json.dumps(json.loads(before[t]), sort_keys=True) for t in MONEY), w + " reads everything, unchanged")
    check(rows("", "projects") == [], "not signed in: nothing")
    for t in MONEY:
        check(not as_app("s13", "select * from public.%s" % t)[0] and not as_app("s01", "select * from public.%s" % t)[0] and as_app("s13", "select id, created_at from public.%s" % t)[0], t + ": direct reading gives only the id")
    check(not as_app("s13", "select 1 from public.projects where contract_value > 1")[0], "a price cannot be guessed with a filter")
    check(not as_app("s13", "select public.gid_price_rows('staff')")[0] and not as_app("s13", "select private.price_blocked('s13')")[0], "no other table, no private function")
    r = {x["id"]: x for x in rows("s13", "requests")}
    check(r["r2"]["amount"] == 45 and r["r3"]["amount"] is None and rows("s14", "requests", "r3")[0]["amount"] == 7777, "own petty cash / payment amount stays, other people's is hidden")
    check(r["r1"]["items"][0]["qty"] == 10 and "unit_cost" not in r["r1"]["items"][0], "item names and quantities stay")
    v = {x["id"]: x for x in rows("s13", "site_visits")}; check(v["sv1"]["quote_value"] == 4 and v["sv2"]["quote_value"] is None, "own site visit keeps its numbers")
    # saving
    yes("s13", "update public.requests set status = 'Cancelled', amount = 0, items = '[]', history = '[{\"action\":\"Unit rates updated\",\"note\":\"…\"},{\"action\":\"Cancelled\"}]' where id = 'r1'", "site cancels a request")
    x = json.loads(admin("select to_jsonb(q) from public.requests q where id = 'r1'"))
    check(x["status"] == "Cancelled" and x["amount"] == 7777 and x["items"][0]["unit_cost"] == 777.7 and "$7,777.70" in x["history"][0]["note"] and len(x["history"]) == 2 and x["history"][1]["action"] == "Cancelled", "the prices and the old history stay on it")
    yes("s14", "update public.requests set requester_id = 's14' where id = 'r2'", "update runs"); check(rows("s14", "requests", "r2")[0]["amount"] is None, "nobody becomes the requester to read an amount")
    yes("s13", "update public.projects set progress = 55, contract_value = null, budget = 1 where id = 'p1'", "site updates progress")
    check(admin("select progress || ' ' || contract_value || ' ' || budget from public.projects") == "55 7777 17777", "contract value and budget stay")
    yes("s13", "update public.purchase_orders set status = 'Delivered', amount = 0, items = '[]' where id = 'o1'", "site confirms a delivery")
    out = yes("s13", "insert into public.invoices (id, inv_no, source_type, source_id, amount, status) values ('n2', 'AP-0002', 'po', 'o1', null, 'Unpaid') returning id, created_at, inv_no", "the supplier bill is made")
    check(admin("select amount from public.invoices where id = 'n2'") == "7777" and admin("select amount from public.purchase_orders") == "7777", "with the amount of the order"); check("AP-0002" in out and SECRET not in out, "and only its number comes back")
    ST = '[{"role":"PM"},{"role":"QS"},{"role":"PROC"}]'
    yes("s13", "insert into public.requests (id, ref_no, type, requester_id, amount, items, steps) values ('r9', 'REQ-9', 'Material', 's13', 0, '[{\"item_id\":\"i1\",\"qty\":2,\"to_order\":1,\"unit_cost\":null},{\"item_id\":\"\",\"name\":\"Rope\",\"to_order\":2,\"unit_cost\":3}]', '%s') returning id, created_at, ref_no" % ST, "site sends a material request")
    x = json.loads(admin("select to_jsonb(q) from public.requests q where id = 'r9'"))
    check(x["amount"] == 783.7 and [s["role"] for s in x["steps"]] == ["PM", "QS", "MD", "PROC"], "the database works out the amount and adds the MD step")
    y = rows("s13", "requests", "r9")[0]; check(y["amount"] is None and len(y["steps"]) == 4, "the person sees the route, not the amount")
    yes("s13", "insert into public.requests (id, ref_no, type, requester_id, amount, items, steps) values ('r8', 'REQ-8', 'Material', 's13', 0, '[{\"item_id\":\"i2\",\"to_order\":2}]', '%s')" % ST, "small request"); check(admin("select amount || ' ' || jsonb_array_length(steps) from public.requests where id = 'r8'") == "5.00 3", "USD 5: no MD step")
    yes("s31", "update public.requests set amount = 12, items = '[{\"unit_cost\":6}]' where id = 'r8'", "QS sets rates"); check(admin("select amount from public.requests where id = 'r8'") == "12", "QS still changes prices")
    # alerts
    yes("s13", "insert into public.notifications (id, to_id, actor_id, title, body, amount, tbl, record_id) values ('y1', 's31', 's13', 'PO-1 delivered', '', '', 'purchase_orders', 'o1'), ('y2', 's13', 's13', 'PO-1 $7,777', 'x USD 7,777.50', '$7,777', 'purchase_orders', 'o1'), ('y3', 's19', 's13', 't', '', '', 'purchase_orders', 'o1')", "site causes alerts for others")
    check(admin("select amount from public.notifications where id = 'y1'") == "$7,777", "QS gets the amount in the alert")
    check("7,777" not in admin("select title || body || amount from public.notifications where id = 'y2'") and admin("select amount from public.notifications where id = 'y3'") == "", "site and design staff do not")
    # the switch
    S = "update public.app_settings set value = '{\"on\": %s}' where key = 'price_block'"
    # (the rule triggers of version 123 are not part of this small database: the guard function is checked on its own)
    psql("create or replace function public.gid_req_roles() returns text[] language sql stable security definer set search_path = pg_catalog, public as $f$ select string_to_array(tags, ',') || ('G:' || groups) from public.staff where id = public.gid_req_staff() $f$; grant execute on function public.gid_req_roles() to anon; create trigger app_settings_guard before insert or update or delete on public.app_settings for each row execute function public.app_settings_guard();")
    for w in ("s13", "s31", "s35", "s30"): check(not as_app(w, S % "false")[0], w + " cannot use the switch")
    yes("s01", S % "false", "the MD switches it off"); check(all(rows("s13", t) == rows("s31", t) for t in MONEY), "off: site staff read prices again")
    ok, _, e = psql(read("update-v124.sql")); check(ok and admin("select private.price_block_on()") == "f", "running the update again keeps the choice")
    yes("s01", S % "true", "on again"); check(rows("s13", "projects")[0]["contract_value"] is None, "on: hidden again")
    ok, _, e = psql(read("undo-v124.sql")); check(ok, "undo-v124.sql runs " + e); check(as_app("s13", "select contract_value from public.projects")[1] == "7777" and as_app("s13", "select count(*) from public.audit_log")[1] == "2", "after undo everything reads as before")
finally:
    subprocess.run(AS + [BIN + "/pg_ctl", "-D", DIR + "/d", "-m", "immediate", "stop"], capture_output=True)
    shutil.rmtree(DIR, ignore_errors=True)
print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)
