// v33: photo uploads on a weak site signal. Runs the real storeFiles code from app.js with a stand-in uploader.
//   node tests/test_v33_upload_retry.js
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../app.js", "utf8");
const start = src.indexOf("  async function storeFiles(list, prefix, onStep) {");
let depth = 0, end = start;
for (let i = src.indexOf("{", start); i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (depth === 0) { end = i + 1; break; } } }
const code = src.slice(start, end);
const isNetErrSrc = src.match(/const isNetErr = [^\n]+/)[0];
let fails = 0; const check = (ok, name) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fails++; };
global.navigator = { onLine: true };
global.setTimeout = (f) => f(); // no real waiting in the test
async function run(failPlan) {
  const calls = [];
  const storeFile = async (d, name) => { calls.push(d); const left = failPlan[d] || 0; if (left > 0) { failPlan[d] = left - 1; throw new Error("Failed to fetch"); } return String(d).startsWith("data:") ? "gd:" + d.slice(5) : d; };
  const fn = new Function("storeFile", "navigator", isNetErrSrc + "\n" + code + "\nreturn storeFiles;")(storeFile, global.navigator);
  return { fn, calls };
}
(async () => {
  // a photo that fails twice then uploads: the report still goes through, each photo uploaded once in the end
  let { fn, calls } = await run({ "data:p2": 2 });
  const steps = []; const out = await fn(["data:p1", "data:p2", "gd:already"], "site", (i, n) => steps.push(i + "/" + n));
  check(JSON.stringify(out) === JSON.stringify(["gd:p1", "gd:p2", "gd:already"]), "weak signal: photo 2 tried again and uploaded");
  check(calls.filter((c) => c === "data:p2").length === 3, "photo 2 tried 3 times");
  check(steps.join(",") === "1/3,2/3,3/3", "progress shown for each photo");
  // a photo that keeps failing: the error carries the photos already uploaded, so they are not uploaded again later
  ({ fn, calls } = await run({ "data:p2": 9 }));
  try { await fn(["data:p1", "data:p2", "data:p3"], "site"); check(false, "should stop after 3 tries"); }
  catch (e) { check(JSON.stringify(e.partial) === JSON.stringify(["gd:p1", "data:p2", "data:p3"]), "no signal: photo 1 kept as uploaded, the rest wait on the phone"); }
  console.log("\n" + (fails ? fails + " failing" : "all passed")); process.exit(fails ? 1 : 0);
})();
