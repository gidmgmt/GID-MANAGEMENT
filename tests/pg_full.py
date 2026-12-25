"""A throw-away Postgres on this machine with the whole of supabase/schema.sql in it, for tests of database rules.
Supabase's own parts (roles, storage, pg_net, pg_cron) are small stand-ins: messages "sent" to Telegram or email land in the table net.sent.
Never touches the live database."""
import glob, json, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
STUB = """
create role anon; create role authenticated; create role service_role bypassrls;
create schema extensions; create extension pgcrypto schema extensions; alter database postgres set search_path = "$user", public, extensions;
create schema net; create sequence net.s;
create table net.sent (id bigint, url text, body jsonb, headers jsonb);
create table net._http_response (id bigint, status_code int, content text, error_msg text, timed_out boolean);
create table net.http_request_queue (id bigint, url text);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql security definer as $$ insert into net.sent values (nextval('net.s'), url, body, headers) returning id $$;
grant usage on schema net to public;
create schema cron; create table cron.job (jobid serial, jobname text, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (a, b, c) returning jobid::bigint $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a; select true $$;
create function cron.unschedule(a bigint) returns boolean language sql as $$ delete from cron.job where jobid = a; select true $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema public, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create publication supabase_realtime;
"""


def read(f): return open(os.path.join(ROOT, "supabase", f), encoding="utf-8").read()


class PG:
    def __init__(self, upto=None):  # upto=129: without the update files after version 129
        bins = sorted(glob.glob("/usr/lib/postgresql/*/bin")) or ([os.path.dirname(shutil.which("initdb"))] if shutil.which("initdb") else [])
        if not bins: print("SKIPPED: PostgreSQL is not installed here"); sys.exit(0)
        self.bin = bins[-1]
        self.as_ = ["runuser", "-u", "postgres", "--"] if os.geteuid() == 0 else []  # Postgres refuses to run as root
        self.dir = tempfile.mkdtemp(prefix="gid-pg-"); os.chmod(self.dir, 0o777)
        subprocess.run(self.as_ + [self.bin + "/initdb", "-D", self.dir + "/d", "-U", "postgres", "-A", "trust"], check=True, capture_output=True)
        subprocess.run(self.as_ + [self.bin + "/pg_ctl", "-D", self.dir + "/d", "-w", "-o", "-k %s -c listen_addresses=''" % self.dir, "-l", self.dir + "/log", "start"], check=True, capture_output=True)
        self.must(STUB)
        schema = read("schema.sql")
        for f in os.listdir(os.path.join(ROOT, "supabase")):
            v = re.fullmatch(r"update-v(\d+)\.sql", f)
            if upto and v and int(v.group(1)) > upto:
                assert read(f) in schema, f + ": run node tools/gen-sql.js"; schema = schema.replace(read(f), "")
        self.must(re.sub(r"(?im)^\s*create extension[^;]*;", "", schema))

    def run(self, sql):
        r = subprocess.run(self.as_ + [self.bin + "/psql", "-h", self.dir, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"], input=sql, capture_output=True, text=True)
        return r.returncode == 0, r.stdout.strip(), r.stderr.strip()

    def must(self, sql):
        ok, out, e = self.run(sql)
        if not ok: raise RuntimeError("\n".join(l for l in e.split("\n") if "NOTICE" not in l)[:2000])
        return out

    def app(self, token, sql, ip="1.1.1.1"):
        """Run sql like a request from the app: role anon, with the sign-in token (or None) and an internet address."""
        h = {"cf-connecting-ip": ip}
        if token: h["x-gid-session"] = token
        return self.run("begin; set local role anon; select set_config('request.headers', '%s', true) \\g /dev/null\n%s; commit;" % (json.dumps(h), sql))

    def rpc(self, token, call, ip="1.1.1.1"):
        ok, out, e = self.app(token, "select public." + call, ip)
        if not ok: return {"ok": False, "error": e}
        try: return json.loads(out)
        except ValueError: return out

    def stop(self):
        subprocess.run(self.as_ + [self.bin + "/pg_ctl", "-D", self.dir + "/d", "stop", "-m", "immediate"], capture_output=True)
        shutil.rmtree(self.dir, ignore_errors=True)
