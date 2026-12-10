// The service worker's cache name must change whenever the files it caches (or its own logic) change,
// so that a phone never keeps an old Operator view. Run `node studio/stamp_sw.js` after editing any of them.
const fs = require("fs"), path = require("path"), S = require("./stamp_sw.js");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const sw = fs.readFileSync(path.join(__dirname, "sw.js"), "utf8"), files = S.read(__dirname), name = S.cacheName(files, sw);

ok(sw.includes('const CACHE = "' + name + '"'), "sw.js carries the cache name for the current files (" + name + "); run: node studio/stamp_sw.js");
ok(/^hl-operator-[0-9a-f]{12}$/.test(name), "cache name has the expected form");
ok(S.cacheName(files, sw) === name && S.cacheName(files, sw.replace(/\n/g, "\r\n")) === name && S.cacheName(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.replace(/\n/g, "\r\n")])), sw) === name, "same name for the same files, and for Windows or Linux line endings");
S.FILES.forEach(f => ok(S.cacheName(Object.assign({}, files, { [f]: files[f] + "\n// changed" }), sw) !== name, "editing " + f + " changes the cache name"));
ok(S.cacheName(Object.assign({}, files, { "extra.js": "x" }), sw) !== name, "adding a file to the set changes the cache name");
const fewer = Object.assign({}, files); delete fewer["engine.js"]; ok(S.cacheName(fewer, sw) !== name, "removing a file from the set changes the cache name");
ok(S.cacheName(files, sw + "\n// logic changed") !== name, "changing the service worker's own logic changes the cache name");
ok(JSON.stringify(S.FILES) === JSON.stringify(["operator.html", "operator.js", "engine.js"]) && /FILES = \["operator\.html", "operator\.js", "engine\.js"\]/.test(sw), "the stamped file set is the one sw.js caches");

// update flow properties that can be checked in text; the browser test (tools/test_operator_ui.py) checks the behaviour
ok(/cache: "no-cache"/.test(sw) && /NET_LIMIT_MS = 2000/.test(sw), "network first, revalidating, with a 2-second limit");
ok(/skipWaiting\(\)/.test(sw) && /clients\.claim\(\)/.test(sw), "skipWaiting and clients.claim");
ok(/cache: "reload"/.test(sw), "the precache bypasses the browser's HTTP cache");
ok(/updateViaCache: "none"/.test(fs.readFileSync(path.join(__dirname, "operator.html"), "utf8")), "the page registers sw.js without the HTTP cache");

console.log(fail ? fail + " FAILED" : "SERVICE WORKER TESTS PASS");
process.exit(fail ? 1 : 0);
