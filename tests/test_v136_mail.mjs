// v136: the two emails of gid-mail (supabase/functions/gid-mail/mail.js). Offline, sends nothing.   node tests/test_v136_mail.mjs
import { letter, readJob } from "../supabase/functions/gid-mail/mail.js";
let bad = 0; const ok = (n, c, i = "") => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " " + i)); if (!c) bad++; };
const j = { to: "a.b+c@gmail.com", code: "012345", kind: "code", info: "Android phone · Chrome", at: "25 Dec 18:00" };
const k = readJob(j), m = letter(k);
ok("a normal request passes", k && k.info === "Android phone · Chrome" && m.text.includes("012345") && m.html.includes("012345") && m.text.includes("Android phone") && m.text.includes("លេខកូដ"));
ok("the code is not in the subject (lock screens show it)", !/\d/.test(m.subject));
ok("the address check has its own words", letter(readJob({ ...j, kind: "check" })).subject === "Confirm your email for GID" && readJob({ ...j, kind: "anything" }).kind === "code");
for (const to of ["a@b.com, c@d.com", "a@b.com\nBcc: c@d.com", "a@b", "", "<a@b.com>", "x".repeat(120) + "@b.com", undefined]) ok("refused address " + JSON.stringify(to)?.slice(0, 30), readJob({ ...j, to }) === null);
for (const code of ["12345", "1234567", "<b>123", "Buy now", undefined]) ok("refused code " + code, readJob({ ...j, code }) === null);
const x = letter(readJob({ ...j, info: '<img src=x>"https://evil.example/a\r\nBcc: b' })); ok("a device name cannot carry a link or HTML", !/<img|evil\.example\/|https:\/\//.test(x.html + x.text) && !/\r/.test(x.text));
ok("nothing at all", readJob(null) === null && readJob({}) === null);
console.log(bad ? "\n" + bad + " failed" : "\nall passed"); process.exit(bad ? 1 : 0);
