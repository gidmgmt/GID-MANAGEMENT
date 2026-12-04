// Sets the app version for a deploy: index.html (window.GID_VERSION and every ?v= on the app files) and version.json.
// Phones see the new version.json, reload by themselves when no window is open, and keep their sign-in.
//   node tools/bump-version.js 34
const fs = require("fs"), path = require("path");
const v = String(process.argv[2] || "").trim();
if (!/^\d+(\.\d+)?$/.test(v)) { console.error("Give the version, for example: node tools/bump-version.js 34"); process.exit(1); }
const root = path.join(__dirname, "..");
const ix = path.join(root, "index.html");
let s = fs.readFileSync(ix, "utf8");
s = s.replace(/window\.GID_VERSION = "[^"]*";/, `window.GID_VERSION = "${v}";`).replace(/(\.(?:js|css))\?v=[\w.]+/g, `$1?v=${v}`);
fs.writeFileSync(ix, s);
fs.writeFileSync(path.join(root, "version.json"), JSON.stringify({ v }) + "\n");
console.log("version", v);
