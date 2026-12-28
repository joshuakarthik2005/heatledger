// Plant A: raw files unchanged, the scale note everywhere scaled data appears, anomaly heats out of time statistics only,
// no private term in any tracked file (terms come from the environment, never from this file), report wording.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cp = require("child_process");
const E = require("./engine.js"), P = require("./plant.js"), D = require("./dashboard.js");
const root = path.join(__dirname, ".."), dir = path.join(root, "data", "plant-a");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-9 : t);

// ---- the committed files match SHA256SUMS, and every file in the folder is listed ----
const sums = fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8").split(/\r?\n/).filter(Boolean).map(l => l.split(/\s+/));
sums.forEach(([h, f]) => ok(crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex") === h, "checksum " + f));
ok(JSON.stringify(sums.map(x => x[1]).sort()) === JSON.stringify(fs.readdirSync(dir).filter(f => f !== "SHA256SUMS").sort()), "every file in data/plant-a is in SHA256SUMS");
Object.values(P.FILES).forEach(f => ok(sums.some(x => x[1] === f), f + " is committed and checksummed"));
ok(!fs.readdirSync(dir).some(f => /OnePage_Report|Combined|Cover_Note|Photo_List|\.zip$|\.xlsx$|\.jpe?g$|\.png$/i.test(f)), "none of the excluded files is present");

const texts = {}; for (const k in P.FILES) texts[k] = fs.readFileSync(path.join(dir, P.FILES[k]), "utf8");
const A = P.analyse(E, texts), note = "x0.6667 per the plant's note, not independently checked", line = "Plant-supplied data. Not independently audited. See data/plant-a/README.md for known limitations.";
// claims that must never be made about Plant A: "verified", "audited" (other than as a denial), "validated", "measured"
const CLAIM = s => /(?<!un|independently )(?<!\bun)verified|(?<!un)(?<!certified or )audited(?<!no meter was audited)|validated|\bmeasured\b/i.test(s.replace(/no meter was audited|not independently audited|Nothing here is audited, certified or independently verified/gi, ""));
ok(A.note === note && P.SCALE_NOTE === note && P.SOURCE_LINE === line, "the note's and the line's wording");
ok(!CLAIM("plant-supplied, not independently audited; not independently checked") && CLAIM("audited data") && CLAIM("data is verified") && CLAIM("plant" + "-verified") && CLAIM("MEASURED (x)") && CLAIM("validated"), "the claim check itself");

// ---- figures computed from the files ----
ok(A.log1.heats === 29 && A.log1.kwh === 9463 && near(A.log1.tonnes, 14.369, 1e-6) && near(A.log1.kwh_t, 658.57, 0.01), "27-29 Nov log totals");
ok(A.log2.heats === 99 && A.log2.kwh === 32467 && near(A.log2.tonnes, 48.421, 1e-6) && near(A.log2.kwh_t, 670.52, 0.01), "later log totals");
ok(A.series.rows === 2846 && A.series.gaps === 0 && A.series.kvaBelowKw === 0, "analyzer rows, no time gaps, kVA >= kW");
ok(near(A.series.diffPct, 2.135, 0.01) && near(A.series.perHeat.mean, 0.91, 0.01) && near(A.series.peakKw, 296.07, 0.01) && near(A.series.betweenKw, 27.3, 0.05), "analyzer after the factor");
ok(A.checks.checks.length === 9 && A.checks.checks.map(c => c.status).join() === "WARN,PASS,PASS,PASS,PASS,PASS,PASS,PASS,PASS", "the nine checks: " + A.checks.checks.map(c => c.status).join());

// ---- the README: figures match the files, and no claim of agreement or verification ----
const readme = fs.readFileSync(path.join(dir, "README.md"), "utf8"), rootReadme = fs.readFileSync(path.join(root, "README.md"), "utf8");
const sc = P.scaledSeries(E, texts.series).scaled, one = P.heatRows(E, texts.heat1, "a");
const win = one.map(r => { let x = 0; for (let i = r.start - sc.t0; i < r.tap - sc.t0; i++) x += sc.p[i]; return { k: x / 60, panel: r.kwh }; }), tot = f => win.reduce((a, x) => a + f(x), 0), fullW = win.slice(0, -1);
const pct = fullW.map(x => 100 * (x.k / x.panel - 1));
ok(Math.abs(tot(x => x.k) - 9463) < 1 && tot(x => x.panel) === 9463, "analyzer inside the 29 windows: " + tot(x => x.k).toFixed(1));
ok(Math.round(fullW.reduce((a, x) => a + x.k - x.panel, 0)) === 86 && Math.round(Math.min(...pct)) === -2 && Math.round(Math.max(...pct)) === 5 && Math.round(win[28].k) === 127 && win[28].panel === 213 && Math.round(A.series.correctedKwh) === 9665, "+86 kWh, -2% to +5%, H-115 127 against 213, 9,665 in total");
ok(one[28].tap - sc.t0 <= sc.p.length, "the analyzer file covers H-115's logged window");
const agreement = "## Agreement between the two datasets\n\nAfter the plant-stated x0.6667 factor, the analyzer energy inside the 29 logged heat windows is 9,463 kWh, equal to the panel total of 9,463 kWh to within 1 kWh. The 28 full heats differ individually by -2% to +5% and sum to +86 kWh. Heat H-2411-115 reads 127 kWh on the analyzer and 213 kWh on the panel over its logged window (04:55-05:35), which the analyzer fully covers (the analyzer file runs to 05:40). The plant's log remark attributes the short heat to a power cut for analyzer removal at 05:40. The logged tap time is 05:35 and the analyzer file runs to 05:40. The analyzer reads 127 kWh and the panel 213 kWh for the logged window. The plant states the tap was at 05:35, the main isolator was cut at 05:40 for removal of the analyzer, and the 213 kWh is the panel reading at tap; it states the analyzer captured only the portion up to power-down. The analyzer file, however, runs to 05:40 and fully covers the logged window 04:55-05:35. At the analyzer's observed peak of 296 kW, a 40-minute window can hold at most about 197 kWh, below the panel's 213 kWh. This is not reconciled. The analyzer total including the minutes between heats is 9,665 kWh. The agreement is closer than independent instruments would normally give, so the two datasets are not treated as independent corroboration of each other.\n";
ok(readme.replace(/\r\n/g, "\n").indexOf(agreement) > 0, "the agreement section, word for word");
const consentLine = "On 24 Dec 2026 the plant confirmed in writing that the anonymised files may be published, provided no plant names, personal names, contact details or identifiable photos appear.";
ok(readme.indexOf(consentLine) > 0, "the 24 Dec written confirmation, as worded");
ok(!/\+0\.9%|\+2\.1%|mean absolute|1\.4%|ammeter|photo/i.test(readme.replace(consentLine, "")) && !CLAIM(readme) && /No images are published/.test(readme), "no agreement figures, no ammeter, no photos, no claim of verification");
ok(["plant-supplied, not independently audited", "plant-supplied analyzer export (not independently audited)", "Nothing here is audited, certified or independently verified.", "eight overnight gaps of 5-13 hours", "420-440 A", "296 kW", "240 kW", "54%", "The other 99 rest on the plant's log alone."].every(x => readme.indexOf(x) >= 0), "the README's limitations");
const gaps = A.time.longGaps.map(g => g.min / 60); ok(gaps.length === 8 && Math.min(...gaps) > 5 && Math.max(...gaps) < 13, "eight long gaps of 5 to 13 h");
ok(!/14 consecutive|663 kWh/.test(readme + rootReadme.split("## Field evidence")[1]), "the earlier log's figures are not quoted beside this data set");
const section = rootReadme.split("## Plant A data")[1].split("## Field evidence")[0];
ok(!CLAIM(section) && /plant-supplied, not independently audited/.test(section) && !/corroborat|consistency check|agrees/i.test(section), "the main README's Plant A section");

// ---- provenance for Plant A: never a meter label; the line on each view ----
ok(D.labelFor(P.SOURCE.series) === "plant-supplied analyzer export (not independently audited)" && D.labelFor(P.SOURCE.log) === "plant-supplied, not independently audited" && D.labelFor("measured-plant") === "plant meter (not independently audited)", "labels; the plant-meter option is kept for future data");
["log", "series"].forEach(k => { const d = D.fromRows(A.rows, P.SOURCE[k], "x"); d.sourceLine = P.SOURCE_LINE; if (k === "series") d.scaleNote = P.SCALE_NOTE;
  const v = D.view(d), all = JSON.stringify(v) + D.receiptsHtml(v);
  ok(!CLAIM(all) && D.receiptsHtml(v).indexOf(line) >= 0 && v.charts.every(c => c.label === v.label), "dashboard " + k + ": the line under the table, no claim"); });
const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
ok(P.SOURCE.series !== "measured-plant" && /SOURCE\.series/.test(app) && !/measured-plant/.test(app) && /value="plant-export"/.test(html) && /value="measured-plant">plant meter \(not independently audited\)/.test(html) && !/MEASURED/.test(html), "the app never sets the plant-meter label itself, and the page has no MEASURED label");
const card = html.split('id="plantCard"')[1].split('id="modes"')[0], panel = app.split("function plantPanel")[1].split("async function loadPlant")[0];
[["card", card], ["summary panel", panel]].forEach(([n, x]) => ok(!CLAIM(x) && !/corroborat|consistency check|agrees/i.test(x) && !/diffPct|perHeat/.test(x), "Plant A " + n + ": no claim and no agreement figures"));
ok(/SOURCE_LINE/.test(panel), "the line is on the summary panel");
["chkCard", "recCard", "outCard"].forEach(id => ok(html.split('id="' + id + '"')[1].slice(0, 200).indexOf("plantLine") > 0, id + " has a place for the line"));

// ---- anomaly heats: out of duration and gap statistics, inside every energy total ----
const flagged = A.rows.filter(r => r.anomaly).map(r => r.id);
ok(JSON.stringify(flagged) === JSON.stringify(P.ANOMALY), "the seven heats are marked: " + flagged.join(" "));
ok(A.all.heats === 128 && near(A.all.kwh, 9463 + 32467) && near(A.all.kwh, A.rows.reduce((a, r) => a + r.kwh, 0)) && near(A.all.tonnes, A.rows.reduce((a, r) => a + r.tonnes, 0)), "energy and tonnes include every heat");
const without = P.totals(A.rows.filter(r => !r.anomaly)); ok(A.all.kwh > without.kwh && A.all.heats - without.heats === 7, "leaving them out would change the totals, so they were kept");
ok(A.time.durations === 128 - 7 && JSON.stringify(A.time.excluded) === JSON.stringify(P.ANOMALY), "duration statistics exclude them");
const all = P.timeStats(A.rows.map(r => Object.assign({}, r, { anomaly: false })));
ok(all.durations === 128 && all.gaps === 126 && A.time.gaps < all.gaps && all.longGaps.length === A.time.longGaps.length && A.rows.some((r, i) => A.rows[i - 1] && r.anomaly && r.log === A.rows[i - 1].log && r.start < A.rows[i - 1].tap), "gap statistics exclude every gap touching them, including the overlaps");
ok(A.time.durMin > 0 && Math.min.apply(null, A.rows.filter((r, i) => i && r.log === A.rows[i - 1].log && !r.anomaly && !A.rows[i - 1].anomaly).map((r, i) => r.start)) >= 0 && A.time.gapMedian === 14, "no negative gap is left in the statistics");
const ds = D.fromRows(A.rows, "plant-reported", "x"), view = D.view(ds, { n: 50 });
ok(near(ds.days.reduce((a, x) => a + x.actual.kwh, 0), A.all.kwh) && ds.days.length === 11, "dashboard days (from the Date column) sum to the full energy: " + ds.days.length + " days");
ok(/time anomaly/.test(D.receiptsHtml(D.view(D.fromRows(A.rows.filter(r => r.anomaly), "plant-reported", "x")))), "anomaly heats are marked in the dashboard table");
ok(view.label === "PLANT-REPORTED (anonymised, unaudited)" && view.scaleNote === "", "heat logs are not scaled");

// ---- the scale factor is applied to a copy ----
const f = E.parseScale(P.SCALE_TEXT), before = texts.series, s = P.scaledSeries(E, texts.series);
ok(near(f, 1 / 1.5) && E.parseScale("0.6667") === 0.6667 && [ "", "x", "-1", "0", "1/0" ].every(x => !(E.parseScale(x) > 0)), "scale parsing");
ok(texts.series === before && near(s.raw.p[0], 89.3) && near(s.scaled.p[0], 89.3 * f) && near(s.raw.samples[0].kw, 89.3) && s.scaled !== s.raw && E.scaleSeries(s.raw, 1) === s.raw, "the loaded series is not modified; factor 1 changes nothing");
ok(E.scaleNote(1) === "", "no note at factor 1");

// ---- the note on every scaled chart, export and report ----
const heats = [0, 1, 2, 3, 4].map(i => ({ id: "H" + i, start: i * 1440, end: i * 1440 + 30, s: i * 10, e: i * 10 + 30, tonnes: 0.5 }));
const meta = { efLabel: "x", unc: { meter_pct: 1, ct_pct: 1, boundary_min: 2, weight_kg: 5 }, scaleNote: note }, R = E.seriesReceipts(s.scaled.p, heats, 0.71, meta);
ok(R.chain.every(c => JSON.parse(c.payload).scale === note) && E.verifyChain(R.chain, R.chain[4].hash) === "OK", "chain export: every payload carries the note and verifies");
ok(E.verifyChainDetail(R.chain, R.chain[4].hash).heats.every(h => h.scale === note), "the verifier reads the note");
ok(E.verifyChain([{ payload: R.chain[0].payload.replace("0.6667", "1.0000"), hash: R.chain[0].hash }], R.chain[0].hash) !== "OK", "changing the note breaks verification");
ok(JSON.parse(E.rechainFrom(R.chain, 1, () => {})[2].payload).scale === note, "rechain keeps it");
const plain = E.seriesReceipts(s.raw.p, heats, 0.71, Object.assign({}, meta, { scaleNote: "" }));
ok(plain.chain.every(c => c.payload.indexOf('"scale"') < 0), "unscaled chains have no scale field");
ok(E.anchorRecord({ head: "a", length: 1, issuedAt: "t", efLabel: "x", scaleNote: note }).scale_note === note && !("scale_note" in E.anchorRecord({ head: "a", length: 1, issuedAt: "t", efLabel: "x" })), "anchor record export");
const fpx = { method: "meter series", verdict: "WARN", ef: 0.71, efLabel: "x", unc: meta.unc, head: "h", rows: R.rows.map((r, n) => ({ id: r.id, tonnes: r.tonnes, kwh: r.kwh, perT: r.kwh_per_t, kgPerT: r.kgco2e_per_t, u: r.unc, hash: R.chain[n].hash })), scaleNote: note };
const fp = E.footprint(fpx), fp1 = E.footprint(Object.assign({}, fpx, { scaleNote: "" }));
ok(fp.csv.split("\r\n")[1] === '"' + note + '"' && JSON.parse(fp.json).scale_note === note && fp1.csv.indexOf("scale") < 0 && !("scale_note" in JSON.parse(fp1.json)), "footprint CSV and JSON exports");
ok(E.checksReportText(A.checks, "2026-12-21", note).indexOf(note) > 0 && /do not show that the data is genuine/.test(E.checksReportText(A.checks, "2026-12-21")), "data-checks report export");
const scaledDays = D.fromRows(heats.map((h, i) => ({ id: h.id, tonnes: 0.5, kwh: R.rows[i].kwh, start: h.start, hold: 1 })), P.SOURCE.series, "x"); scaledDays.scaleNote = note;
const sv = D.view(scaledDays);
ok(sv.charts.filter(c => c.shown).length === 2 && sv.charts.filter(c => c.shown).every(c => c.svg.indexOf(">" + note + "</text>") > 0 && c.svg.split(note).length >= 3 && c.caption.indexOf(note) >= 0), "every scaled chart: on the chart, in its text alternative and caption");
ok(D.receiptsHtml(sv).indexOf("x0.6667") >= 0 && sv.label === "plant-supplied analyzer export (not independently audited)", "scaled receipts table carries the note and label");
const rows = E.parseHeatLog(texts.heat1, { map: P.HEAT_MAP, weightUnit: "kg" }).rows.map(r => Object.assign({ hash: "a" }, r));
const studio = E.reportHtml({ date: "2026-12-21", source: "Plant A", ef: 0.71, efSource: "x", stats: E.logStats(rows, 0.71), rows, anchor: "a".repeat(64), scaleNote: note, seriesRows: R.rows, seriesInfo: "i",
  calibration: E.calibrate(heats.map((h, i) => ({ tonnes: 0.5 + i / 10, meltKwh: 100 + i, holdKw: 50 }))), comparison: E.compareLog(R.rows, rows, [0, 1, 2, 3, 4]) });
const esc = note.replace("'", "'");
const fpv = E.footprint(Object.assign({}, fpx, { sourceLine: line }));
ok(!CLAIM(fpv.csv + fpv.json) && fpv.csv.indexOf(line) > 0 && JSON.parse(fpv.json).provenance === line && !/"unverified": false/.test(fpv.json), "Plant A footprint export: the line, and no blank column that could read as verified");
ok(/unverified/.test(fp1.csv), "other data keeps the column");
ok(studio.split(esc).length >= 5, "Studio pilot report: at the top, and on the meter-series, calibration and comparison sections (" + (studio.split(esc).length - 1) + ")");
const gen = require("../tools/plant_report.js"), committed = fs.readFileSync(gen.OUT, "utf8").replace(/\r\n/g, "\n");
ok(committed === gen.build(), "the committed one-page report matches the data (node tools/plant_report.js)");
ok(committed.split(note).length >= 4, "one-page report: the note at the top and on the analyzer and check sections");
const FORBIDDEN = /corroborat|consistency check|validated|agrees/i;
ok(!FORBIDDEN.test(committed) && !CLAIM(committed) && committed.indexOf(line) > 0 && !/against [\d,]+ kWh on the panel/.test(committed) && /does not confirm the panel log/.test(committed), "one-page report: the line, no claim that the analyzer confirms the log");
const pstudio = E.reportHtml({ date: "2026-12-21", source: "Plant A heat log, plant-supplied, not independently audited", ef: 0.71, efSource: "x", stats: E.logStats(rows, 0.71), rows, anchor: "a".repeat(64), scaleNote: note, seriesRows: R.rows, seriesInfo: "i", notes: [line],
  footprints: [Object.assign({ method: "meter series" }, fpv)] });
const embedded = (pstudio.match(/data-t="[^"]*"/g) || []).map(m => decodeURIComponent(m.slice(8, -1))).join(" ");
ok(embedded.length > 0 && !FORBIDDEN.test(pstudio + embedded) && !CLAIM(pstudio.replace(/data-t="[^"]*"/g, "") + embedded) && pstudio.indexOf(line) > 0, "Studio pilot report for Plant A, including its embedded exports");

// ---- the report never claims the feeder current was measured ----
[committed, studio, pstudio].forEach((h, i) => ok(!/(750|780)\s*[-–]\s*810/.test(h) && !/feeder current[^.]*(fall|fell|within|inside)[^.]*band/i.test(h), "report " + i + ": no statement about a measured current of 750-810 A"));
ok(/derived from kVA and voltage/.test(committed), "one-page report says the current is derived");

// ---- private terms: from the environment only ----
const terms = (process.env.PLANT_PRIVATE_TERMS || "").split(/[\n;,]+/).map(x => x.trim()).filter(Boolean);
if (!terms.length) console.log("SKIPPED: private-term scan (set PLANT_PRIVATE_TERMS to a ;-separated list of regular expressions to run it)");
else {
  const rx = terms.map(x => new RegExp(x, "i")), files = cp.execFileSync("git", ["-C", root, "ls-files", "-z"]).toString().split("\0").filter(Boolean);
  const hits = files.filter(n => { const p = path.join(root, n); if (!fs.existsSync(p)) return false; const body = /\.(png|jpe?g|gif|mp4|zip|ico)$/i.test(n) ? "" : fs.readFileSync(p, "utf8"); return rx.some(r => r.test(n) || r.test(body)); });
  ok(hits.length === 0, "a private term is in: " + hits.join(", "));
  console.log("private-term scan: " + terms.length + " term(s), " + files.length + " tracked files, " + hits.length + " matching");
}

// ---- wording after the user tests: labels, banner line, plain lines, chain note, user-tests text ----
{
  const rd = n => fs.readFileSync(path.join(root, n), "utf8"), html2 = rd("studio/index.html"), ver = rd("studio/verify.html");
  const chain = "The chain proves the record was not edited after it was made. It does not prove the meter reading was correct.";
  ok(P.SOURCE_LINE === "Plant-supplied data. Not independently audited. See data/plant-a/README.md for known limitations.", "the Plant A line, as worded");
  ok(P.SCALE_NOTE === "x0.6667 per the plant's note, not independently checked" && D.labelFor(P.SOURCE.series) === "plant-supplied analyzer export (not independently audited)" && D.labelFor(P.SOURCE.log) === "plant-supplied, not independently audited", "the three Plant A labels");
  ok(["studio/plant.js", "studio/dashboard.js", "tools/plant_report.js", "docs/plant-a-pilot-report.html", "data/plant-a/README.md"].every(n => !/unverified/i.test(rd(n))) && !/unverified/i.test(panel) && !/unverified/i.test(card), "no 'unverified' label is left in the Plant A code, panel, card, report or data README (the receipt marker UNVERIFIED lives elsewhere)");
  ok(html2.indexOf('<option value="plant-export">' + D.labelFor(P.SOURCE.series) + "</option>") > 0 && html2.indexOf('<option value="plant-supplied-log">' + D.labelFor(P.SOURCE.log) + "</option>") > 0 && !/plant-supplied[^<]*(unverified|unaudited)/i.test(html2), "the dashboard dropdown shows the same two Plant A labels");
  ok(/Nothing here is audited, certified or independently verified\./.test(readme) && /plant-stated, not independently checked/.test(readme), "the data README keeps the denial sentence and the new wording");
  ok(html2.split(chain).length === 3 && ver.indexOf(chain) > 0, "the chain note is beside the receipt chain (two places in the Studio) and on the verifier page");
  ok(/Tested with 6 users \(21-24 Dec 2026\)\. See <a href="[^"]*#user-tests">README, User tests<\/a>\./.test(html2), "the Studio footer line");
  ok(/The plant also showed its records to us on a video call; details are withheld at the plant's request\./.test(rootReadme), "the video-call sentence in the main README");
  ok(rootReadme.indexOf("## User tests\n") > 0 || rootReadme.indexOf("## User tests\r\n") > 0, "the README has a User tests section");
  const ut = rootReadme.split(/## User tests\r?\n/)[1].split(/\r?\n## /)[0];
  ok(/median 80, mean 80\.0, range 60-95 \(n = 6; known contacts; not a benchmark\)/.test(ut) && /task 4, 5 of 6; task 5, 4 of 6/.test(ut) && /5 of 6 would share a heat log/.test(ut), "the README's user-test figures");
  const doc = rd("docs/user-tests.md");
  ok(/median 80, mean 80\.0, range 60 to 95/.test(doc) && (doc.match(/^\d+\. I /gm) || []).length === 10, "docs/user-tests.md: ten SUS statements and the figures");
  ok(!/\b(P[1-6]|participant_id)\b/.test(doc + ut), "no participant ids in the user-test text");
  const hs = A.checks.heats; ok(E.reconLine(A.checks, "analyzer") === "1 of 29 heats: analyzer and panel kWh differ by more than 12%." && E.reconLine({ heats: hs.map(h => Object.assign({}, h, { diffPct: 0 })) }, "analyzer") === "", "the plain reconciliation line is computed from the per-heat results");
  const rep = rd("docs/plant-a-pilot-report.html"); ok(rep.indexOf(P.SOURCE_LINE) > 0 && rep.indexOf("1 of 29 heats: analyzer and panel kWh differ by more than 12%.") > 0, "the pilot report carries the line and the plain reconciliation line");
  ok(/heats: chain intact/.test(ver) && !/heats verified/.test(ver) && /UNVERIFIED/.test(ver), "verifier page: \"N heats: chain intact\"; the UNVERIFIED receipt marker is still shown");
  ok((rd("studio/app.js").match(/On synthetic data/g) || []).length === 9 && /gridSentence\(v\) \{[\s\S]{0,400}On synthetic data/.test(rd("studio/app.js")), "every break-even result sentence says it is on synthetic data");
  ok(/Holding power 50 kW/.test(rd("studio/app.js")) && /gridSentence/.test(rd("studio/app.js")) && /id="gridSentence"/.test(html2), "break-even: plain sentence slot and plain labels");
  ok((m => m && /font-size:16px/.test(m[0]) && /color:#fff/.test(m[0]) && /font-weight:700/.test(m[0]))(rd("studio/style.css").match(/\.plantLine:not\(\[hidden\]\)\{[^}]*\}/)), "the Plant A line style is larger and high contrast");
}

// ---- waterfall on the dashboard: bar values are the engine's own numbers (data check 2 window totals), nothing recomputed ----
{
  const W = A.checks.window, w = D.waterfall(W, { heats: A.checks.heats.length }), by = k => w.bars.find(b => b.key === k).kwh;
  ok(w && w.bars.length === 3 && by("total") === W.analyzer && by("inside") === W.panel && by("between") === W.remainder, "waterfall bars equal the engine window totals (analyzer, panel, remainder)");
  ok(by("total") === A.checks.window.analyzer && near(by("total"), A.series.correctedKwh, 1e-6) && A.checks.heats.length === 29 && by("inside") === A.log1.kwh, "waterfall total is the analyzer series total; inside is the 29-heat panel sum");
  ok(["Analyzer", "total", "Logged heats", "(panel-meter", "sum)", "Between heats", "(analyzer", "minus panel)"].every(t => w.svg.indexOf(">" + t + "</text>") > 0), "waterfall bar labels: Analyzer total, Logged heats (panel-meter sum), Between heats (analyzer minus panel)");
  const rects = (w.svg.match(/<rect class="wf-bar"[^>]*>/g) || []).map(r => ({ y: +r.match(/ y="([^"]+)"/)[1], h: +r.match(/height="([^"]+)"/)[1] }));
  ok(rects.length === 3 && rects[2].h >= 6 && Math.abs((rects[2].y + rects[2].h) - rects[1].y) < 0.06 && (w.svg.match(/class="wf-conn"/g) || []).length === 2, "waterfall: bar 3 floats from the top of bar 2, at least 6 px tall, with two connector lines");
  ok(near(by("inside") + by("between"), by("total"), 1e-6), "the second and third bars add up to the first");
  const vals = (w.svg.match(/data-kwh="([^"]+)"/g) || []).map(x => +x.replace(/\D*(-?[\d.e+-]+)"?$/, "$1"));
  ok(vals.length === 3 && vals[0] === W.analyzer && vals[1] === W.panel && vals[2] === W.remainder, "the SVG bars carry the exact engine values");
  ["total", "inside", "between"].forEach(k => ok(w.svg.indexOf(">" + by(k).toFixed(1) + " kWh</text>") > 0 && w.table.indexOf("<td>" + by(k).toFixed(1) + "</td>") > 0, "waterfall " + k + ": labelled with its kWh in the chart and in the text table"));
  ok(w.title === "Where the analyzer kWh sit" && w.caption === "plant-supplied analyzer export (not independently audited)" && /role="img"/.test(w.svg) && /aria-label="Where the analyzer kWh sit\./.test(w.svg) && /<table>/.test(w.table), "waterfall: title, caption, aria-label and a text table");
  ok(!CLAIM(w.svg + w.table + w.note + w.caption) && !/melt|hold|loss/i.test(w.svg + w.table + w.note), "waterfall: no claim words, and no melt, hold or loss split");
  ok(D.waterfall(null) === null && D.waterfall({ analyzer: 1, panel: NaN, remainder: 1 }) === null && D.waterfall({ analyzer: 1 }) === null, "waterfall is skipped when a number does not exist");
}
console.log(fail ? fail + " FAILED" : "PLANT TESTS PASS");
process.exit(fail ? 1 : 0);
