// v138: turns a locked GID backup into SQL for an EMPTY database that already has supabase/schema.sql.
//   node tools/restore-backup.mjs GID-photos-2026-12-26.gidbak <key.txt>  writes the old photos into the folder restored-photos
//   node tools/restore-backup.mjs GID-backup-2026-12-26-0200.gidbak GID-recovery-key-XXXXXXXX.txt > restore.sql   (then run restore.sql; never commit it)
// Never for the live database: the SQL stops by itself when the database already has accounts, projects or an activity log.
import fs from "node:fs"; import path from "node:path";
import "../supabase/functions/gid-backup/pack.js";
const [file, keyf] = process.argv.slice(2);
if (!file || !keyf) { console.error("node tools/restore-backup.mjs <backup.gidbak> <recovery-key.txt> > restore.sql"); process.exit(1); }
const d = await globalThis.GID_PACK.open(fs.readFileSync(file), globalThis.GID_PACK.readKeyFile(fs.readFileSync(keyf, "utf8")));
if (d.files && d.files.length) {
  const dir = path.resolve("restored-photos");
  for (const f of d.files) { const p = path.resolve(dir, f.path); if (!p.startsWith(dir + path.sep)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(f.data, "base64")); }
  console.error(d.files.length + " photos in " + dir); process.exit(0);
}
const out = ["begin;", "do $$ begin if exists (select 1 from private.accounts) or exists (select 1 from public.projects) or exists (select 1 from public.audit_log) then raise exception 'This database is not empty. Nothing was changed.'; end if; end $$;", "set local session_replication_role = replica;   -- no triggers: no alerts, no new numbers, exact values"];
const names = Object.keys(d.tables).filter((n) => /^(public|private)\.[a-z_0-9]+$/.test(n));
for (const n of names) out.push(`delete from ${n};`);
for (const n of names) for (const j of d.tables[n].pages) {   // each page is the exact text from the database
  let q = "$gid$"; while (j.includes(q)) q = "$gid" + Math.random().toString(36).slice(2) + "$";
  out.push(`insert into ${n} select * from jsonb_populate_recordset(null::${n}, ${q}${j}${q}::jsonb);`);
}
out.push("commit;"); process.stdout.write(out.join("\n") + "\n");
console.error("made " + d.made + ": " + names.length + " tables, " + names.reduce((t, n) => t + d.tables[n].n, 0) + " rows");
