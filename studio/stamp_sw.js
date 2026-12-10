// Stamps the cache name in sw.js with a hash of the files it caches and of its own logic.
//   node studio/stamp_sw.js          rewrite sw.js
//   node studio/stamp_sw.js --check  exit 1 if sw.js is not stamped for the current files (the test uses this)
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const FILES = ["operator.html", "operator.js", "engine.js"], NAME = /const CACHE = "hl-operator-[0-9a-f]{12}"/;
const norm = s => s.replace(/\r\n/g, "\n");
// files: { name: text }; swText: the text of sw.js. Line endings are ignored so Windows and Linux agree.
function cacheName(files, swText) {
  const h = crypto.createHash("sha256");
  Object.keys(files).sort().forEach(n => { h.update(n + "\n" + norm(files[n]) + "\n--\n"); });
  h.update("sw\n" + norm(swText).replace(NAME, 'const CACHE = ""'));
  return "hl-operator-" + h.digest("hex").slice(0, 12);
}
function read(dir) { const files = {}; FILES.forEach(f => { files[f] = fs.readFileSync(path.join(dir, f), "utf8"); }); return files; }
function stamped(dir) { return fs.readFileSync(path.join(dir, "sw.js"), "utf8"); }
if (require.main === module) {
  const dir = __dirname, sw = stamped(dir), want = cacheName(read(dir), sw);
  if (process.argv.includes("--check")) { const ok = sw.includes('const CACHE = "' + want + '"'); console.log(ok ? "sw.js cache name is current: " + want : "sw.js cache name is out of date; run: node studio/stamp_sw.js"); process.exit(ok ? 0 : 1); }
  const crlf = sw.includes("\r\n"), out = sw.replace(NAME, 'const CACHE = "' + want + '"');
  fs.writeFileSync(path.join(dir, "sw.js"), out); console.log("sw.js cache name: " + want + (out === sw ? " (unchanged)" : " (updated)"));
}
module.exports = { cacheName, read, FILES, NAME };
