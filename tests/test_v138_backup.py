"""v138: the nightly locked copy (supabase/update-v138.sql, undo-v138.sql, functions/gid-backup/pack.js, keep.js, tools/restore-backup.mjs) on two
throw-away Postgres databases: fill every table, copy, lock, open, restore into an empty one, compare every row. Nothing is really sent.
Skipped without PostgreSQL. Run: python3 tests/test_v138_backup.py
"""
import json, os, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from pg_full import PG, ROOT, read

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:600]))
    if not ok: fails.append(name)


def node(code, *args):
    r = subprocess.run(["node", "--input-type=module", "-e", 'import "%s/supabase/functions/gid-backup/pack.js"; import fs from "node:fs"; const P = globalThis.GID_PACK, A = process.argv.slice(1);' % ROOT + code] + list(args), capture_output=True, text=True)
    return r.returncode == 0, r.stdout.strip(), r.stderr[-800:]


FILL = """
set session_replication_role = replica;
do $$ declare t record; c record; cols text; vals text; i int; begin
  for t in select * from private.backup_tables() loop
    for i in 1..7 loop
      cols := ''; vals := '';
      for c in select column_name n, data_type ty from information_schema.columns where table_schema = t.sch and table_name = t.tbl and is_generated = 'NEVER' loop
        cols := cols || ',' || quote_ident(c.n);
        vals := vals || ',' || case c.ty when 'jsonb' then quote_literal('[{"a": 1.50, "n": 12345678901234567.891, "km": "ខ្មែរ $gid$ ''"}]') || '::jsonb' when 'boolean' then (i % 2 = 0)::text when 'date' then 'date ''2026-12-25''' when 'timestamp with time zone' then 'now() - interval ''' || i || ' hours''' 
          when 'integer' then i::text when 'bigint' then i::text when 'smallint' then i::text when 'numeric' then i || '.10' when 'uuid' then 'gen_random_uuid()' when 'ARRAY' then '''{a,b}'''
          else case when t.tbl = 'identities' and c.n = 'provider' then '''google''' when i = 3 and c.n not in ('id', 'full_name', 'pass_hash') and t.sch = 'public' then 'null' else quote_literal('ខ្មែរ é ' || c.n || i || E'\\n"x"') end end;
      end loop;
      begin execute format('insert into %I.%I (%s) values (%s)', t.sch, t.tbl, substr(cols, 2), substr(vals, 2));
      exception when not_null_violation or check_violation or unique_violation then raise notice '% %: %', t.tbl, i, sqlerrm; end;
    end loop;
  end loop; end $$;
"""
db, two = PG(upto=138), PG(upto=138); tmp = tempfile.mkdtemp()
try:
    for n in (1, 2):
        ok, _, e = db.run(read("update-v138.sql")); check(ok, "update-v138.sql runs again (time %d)" % n, e)
    db.must("".join("insert into public.staff (id, name, groups, tags, telegram_chat_id) values ('%s', 'N%s', 'SITE', '%s', '9%s'); insert into private.accounts (login_phone, full_name, pass_hash, staff_id, status) values ('8551200%s', 'N%s', extensions.crypt('Pass1234', extensions.gen_salt('bf', 4)), '%s', 'active');"
                    % (s, s, t, s[1:], s[1:], s, s) for s, t in (("s01", "MD"), ("s33", "SYSADMIN"), ("s30", "BACKUPADMIN"), ("s35", "HR"), ("s13", "")))
            + "insert into private.settings (key, value) values ('telegram_bot_token', 'T:1') on conflict (key) do update set value = excluded.value;")

    def sess(s):   # a sign-in made by hand (the four key roles would need a code)
        db.must("insert into private.sessions (token_hash, account_id, expires_at) select private.token_hash('tok-%s'), id, now() + interval '1 year' from private.accounts where staff_id = '%s'" % (s, s)); return "tok-" + s
    T = {s: sess(s) for s in ("s01", "s33", "s30", "s35", "s13")}
    hook = db.must("select value from private.settings where key = 'backup_hook_secret'")
    ok, out, e = node("const k = await P.makeKey(); fs.writeFileSync(A[0], P.keyFile(k, '25 Dec 2026')); console.log(JSON.stringify({ id: k.id, pub: k.public }))", tmp + "/key.txt")
    k = json.loads(out); check(ok and len(k["id"]) == 8, "a recovery key is made", e)
    setk = lambda s, p="Pass1234", pub=None: db.rpc(T[s], "gid_backup_set_key('%s', '%s', '%s', '%s')" % (T[s], p, pub or k["pub"], k["id"]))

    # ---- who may do what ----
    check(db.must("select count(*) from cron.job where jobname like 'gid-backup%'") == "2", "two jobs, not four, after running twice")
    check(db.must("select private.backup_start('night') is null") == "t" and db.must("select count(*) from net.sent") == "0", "no key yet: the night job does nothing")
    for s in ("s13", "s35", None):
        check(not db.rpc(T.get(s), "gid_backup_status()")["ok"] and not db.rpc(T.get(s), "gid_backup_now()")["ok"], "%s cannot see or start a backup" % s)
    for s in ("s13", "s35", "s30"): check(setk(s)["error"] == "not_allowed", "%s cannot set the recovery key" % s)
    check(setk("s33", "wrong")["error"] == "wrong" and setk("s33", pub="abc")["error"] == "bad_key", "the password and a real key are needed")
    for f in ("gid_backup_job('%s', gen_random_uuid())" % hook, "gid_backup_rows('%s', 'private', 'accounts', null, 5)" % hook, "gid_backup_done('%s', gen_random_uuid(), true, '{}')" % hook):
        ok, _, e = db.app(T["s33"], "select public." + f); check(not ok and "permission denied" in e, "the app cannot call " + f.split("(")[0], e)
    check(not db.app(T["s33"], "select * from private.backup_log")[0], "the app cannot read the log table")
    check(setk("s33")["ok"], "the System Admin switches it on")
    check(db.must("select count(*) from net.sent where body ->> 'text' like '%daily backup is on%'") == "3", "MD, System Admin and backup admin are told")
    st = db.rpc(T["s30"], "gid_backup_status()"); check(st["on"] and st["key_id"] == k["id"] and not st["can_key"] and k["pub"][:40] not in json.dumps(st), "status", st)

    # ---- the copy ----
    check(db.rpc(T["s30"], "gid_backup_now()")["ok"] and db.rpc(T["s30"], "gid_backup_now()")["error"] == "wait", "Back up now, not twice in a row")
    jid = db.must("select id from private.backup_log"); srv = lambda q: db.run("set role service_role; select public." + q)
    check(json.loads(srv("gid_backup_job('bad', '%s')" % jid)[1])["error"] == "hook", "a wrong hook secret is refused")
    check(not srv("gid_backup_rows('bad', 'public', 'staff', null, 5)")[0] and not srv("gid_backup_rows('%s', 'private', 'settings', null, 5)" % hook)[0], "no rows without the hook, and never the secret keys")
    db.must(FILL)
    db.must("insert into public.audit_log (id, summary) select 'big' || g, 'x' from generate_series(1, 2500) g")
    job = json.loads(srv("gid_backup_job('%s', '%s')" % (hook, jid))[1])
    check(job["ok"] and job["files"] and job["telegram"] == "933" and job["key"] == k["pub"], "the job", {x: job[x] for x in job if x != "key"})
    names = {".".join(t) for t in job["tables"]}
    check("private.accounts" in names and not names & {"private.settings", "private.sessions", "private.sign_in_codes", "private.trusted_devices", "public.push_subscriptions"}, "secret keys and open sign-ins stay out of the copy")
    left = db.must("select string_agg(n.nspname || '.' || c.relname, ' ' order by 1) from pg_class c join pg_namespace n on n.oid = c.relnamespace where relkind = 'r' and nspname = 'public'").split()
    check(set(left) - names == {"public.push_subscriptions", "public.tg_send_lock", "public.device_sessions", "public.staff_presence"}, "every other table of the app is in it", set(left) - names)
    data = {"made": "2026-12-25T19:00:00Z", "tables": {}}; rows = 0; empty = []
    for sch, tbl in job["tables"]:
        got, pages, after = 0, [], None
        while True:
            ok, out, e = srv("gid_backup_rows('%s', '%s', '%s', %s, 3)" % (hook, sch, tbl, "null" if after is None else "$q$" + after + "$q$") if tbl != "audit_log" else "gid_backup_rows('%s', '%s', '%s', %s, 1000)" % (hook, sch, tbl, "null" if after is None else "$q$" + after + "$q$"))
            if not ok: check(False, "read " + tbl, e); break
            p = json.loads(out); got += p["n"]; pages += [p["rows"]] if p["n"] else []
            if p["n"] < (1000 if tbl == "audit_log" else 3): break
            after = p["last"]
        n = int(db.must("select count(*) from %s.%s" % (sch, tbl))); rows += n
        if not n: empty.append(tbl)
        if got != n: check(False, "all rows of " + tbl, (got, n))
        data["tables"][sch + "." + tbl] = {"n": got, "pages": pages}
    check(rows > 2700 and not empty, "every table had rows and was read page by page (%d rows)" % rows, empty)
    json.dump(data, open(tmp + "/data.json", "w"))
    ok, out, e = node("const d = JSON.parse(fs.readFileSync(A[0])); fs.writeFileSync(A[1], await P.lock(d, A[2], A[3])); console.log(fs.statSync(A[1]).size)", tmp + "/data.json", tmp + "/x.gidbak", k["pub"], k["id"])
    check(ok, "locked", e); raw = open(tmp + "/x.gidbak", "rb").read()
    check(b"Pass" not in raw and b"8551200" not in raw and b"audit" not in raw, "nothing readable in the locked file")

    # ---- opening it ----
    node("fs.writeFileSync(A[0], P.keyFile(await P.makeKey(), 'x'))", tmp + "/other.txt")
    opn = lambda f, key: subprocess.run(["node", ROOT + "/tools/restore-backup.mjs", f, key], capture_output=True, text=True)
    r = opn(tmp + "/x.gidbak", tmp + "/other.txt"); check(r.returncode != 0 and "locked with recovery key" in r.stderr, "another key does not open it", r.stderr)
    for at in (60, len(raw) - 5):
        b = bytearray(raw); b[at] ^= 1; open(tmp + "/bad.gidbak", "wb").write(b); check(opn(tmp + "/bad.gidbak", tmp + "/key.txt").returncode != 0, "a changed file is refused (byte %d)" % at)
    r = opn(tmp + "/x.gidbak", tmp + "/key.txt"); check(r.returncode == 0, "the right key opens it", r.stderr)
    two.must("insert into public.projects (id, code) values ('old', 'X')"); ok, _, e = two.run(r.stdout)
    check(not ok and "not empty" in e and two.must("select count(*) from public.projects") == "1", "a database in use is never overwritten", e); two.must("delete from public.projects; insert into public.staff (id, name) values ('old', 'Old')")
    ok, _, e = two.run(r.stdout); check(ok, "restored into an empty database", e)
    diff = [n for n in sorted(names) if db.must("select md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by to_jsonb(t)::text), '')) from %s t" % n) != two.must("select md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by to_jsonb(t)::text), '')) from %s t" % n)]
    check(not diff, "every row of all %d tables is exactly the same after the restore" % len(names), diff)
    check(two.must("select count(*) from net.sent") == "0", "a restore sends no alerts")
    check(two.must("select extensions.crypt('Pass1234', pass_hash) = pass_hash from private.accounts where staff_id = 's13'") == "t", "people keep their passwords")

    # ---- the end of the job and the watch ----
    srv("gid_backup_done('%s', '%s', true, '{\"name\":\"n\",\"bytes\":5,\"rows\":9,\"telegram\":true}')" % (hook, jid)); srv("gid_backup_done('%s', '%s', true, '{\"photos\":4}')" % (hook, jid))
    check(db.rpc(T["s33"], "gid_backup_status()")["list"][0]["ok"], "the result is in the list")
    nj = db.must("select private.backup_start('night')"); j2 = json.loads(srv("gid_backup_job('%s', '%s')" % (hook, nj))[1])
    sunday = db.must("select extract(isodow from now() at time zone 'Asia/Phnom_Penh') = 7") == "t"
    check(not j2["files"] and (j2["telegram"] is not None) == sunday, "old photos once a month, Telegram on Sundays", j2["telegram"])
    db.must("update private.backup_log set telegram = false; update public.staff set tags = '' where id = 's33'"); nj = db.must("select private.backup_start('hand')")
    check(json.loads(srv("gid_backup_job('%s', '%s')" % (hook, nj))[1])["telegram"] is None, "the key maker lost the role: no more copies to that Telegram"); db.must("update public.staff set tags = 'SYSADMIN' where id = 's33'")
    db.must("update private.settings set value = (value::jsonb || jsonb_build_object('at', now() - interval '3 days'))::text where key = 'backup_key'; delete from net.sent; select private.backup_watch()")
    check(db.must("select count(*) from net.sent") == "0", "a good copy: the watch is quiet")
    db.must("update private.backup_log set started_at = now() - interval '27 hours' where ok; select private.backup_watch()")
    check(db.must("select count(*) from net.sent where body ->> 'text' like '%did not work%'") == "3", "no copy for 26 hours: a Telegram alert")
    ok, _, e = db.run(read("undo-v138.sql")); check(ok and db.must("select count(*) from cron.job where jobname like 'gid-backup%'") == "0", "undo-v138.sql", e)
    ok, _, e = db.run(read("update-v138.sql")); check(ok, "and update-v138.sql again after the undo", e)
finally:
    db.stop(); two.stop()

ok, out, e = node("""const { tooOld } = await import(A[0]); const n = [];
  for (let d = Date.UTC(2026, 11, 26); d <= Date.UTC(2027, 1, 20); d += 864e5) n.push('GID-backup-' + new Date(d).toISOString().slice(0, 10) + '-0200.gidbak');
  const old = tooOld(n.concat(['Contract.pdf', 'GID-backup-x.gidbak']), '2027-02-20'), kept = n.filter((x) => !old.includes(x));
  console.log(JSON.stringify([kept.length, kept.slice(0, 3), old.some((x) => !n.includes(x))]))""", ROOT + "/supabase/functions/gid-backup/keep.js")
r = json.loads(out or "[]"); check(ok and r[0] == 33 and r[1][0].startswith("GID-backup-2026-12-26") and r[1][1].startswith("GID-backup-2027-01-01") and not r[2], "keeps 30 days and the first of every month, never touches other files", (r, e))
print("\n%s" % ("ALL PASS" if not fails else "%d FAILED" % len(fails))); sys.exit(1 if fails else 0)
