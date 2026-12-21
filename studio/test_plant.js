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
const A = P.analyse(E, texts), note = "scale ×0.6667 applied per the plant's note, unverified";
ok(A.note === note, "the note's wording");

// ---- figures computed from the files ----
ok(A.log1.heats === 29 && A.log1.kwh === 9463 && near(A.log1.tonnes, 14.369, 1e-6) && near(A.log1.kwh_t, 658.57, 0.01), "27-29 Nov log totals");
ok(A.log2.heats === 99 && A.log2.kwh === 32467 && near(A.log2.tonnes, 48.421, 1e-6) && near(A.log2.kwh_t, 670.52, 0.01), "later log totals");
ok(A.series.rows === 2846 && A.series.gaps === 0 && A.series.kvaBelowKw === 0, "analyzer rows, no time gaps, kVA >= kW");
ok(near(A.series.diffPct, 2.135, 0.01) && near(A.series.perHeat.mean, 0.91, 0.01) && near(A.series.peakKw, 296.07, 0.01) && near(A.series.betweenKw, 27.3, 0.05), "analyzer after the factor");
ok(A.checks.checks.length === 9 && A.checks.checks.map(c => c.status).join() === "WARN,PASS,PASS,PASS,PASS,PASS,PASS,PASS,PASS", "the nine checks: " + A.checks.checks.map(c => c.status).join());

// ---- the README's answers to a reviewer match the files ----
const ph = A.series.perHeat, readme = fs.readFileSync(path.join(dir, "README.md"), "utf8");
ok(ph.n === 28 && ph.rawRatioMin.toFixed(2) === "1.47" && ph.rawRatioMax.toFixed(2) === "1.57" && ph.meanAbs.toFixed(1) === "1.4" && ph.mean.toFixed(1) === "0.9", "raw over panel " + ph.rawRatioMin.toFixed(3) + " to " + ph.rawRatioMax.toFixed(3) + ", mean absolute " + ph.meanAbs.toFixed(2) + "%");
ok(["1.47 to 1.57 times", "**+0.9%**", "**1.4%**", "**296 kW**", "**440 A**", "**54%**", "**520-540 kW**", "**659 A**", "**5.3 to 12.9 hours**"].every(x => readme.indexOf(x) >= 0), "the README quotes these figures");
ok(Math.round(A.series.derivedAmps / 10) * 10 === 440 && Math.round(A.series.derivedAmps / A.factor) === 659 && Math.round(100 * A.series.peakKw / P.PLANT.rated) === 54 && Math.round(Math.sqrt(3) * 415 * 780 * 0.93 / 1000) === 521 && Math.round(Math.sqrt(3) * 415 * 810 * 0.93 / 1000) === 541, "current and power arithmetic");
const gaps = A.time.longGaps.map(g => g.min / 60); ok(gaps.length === 8 && Math.min(...gaps).toFixed(1) === "5.3" && Math.max(...gaps).toFixed(1) === "12.9", "eight long gaps, 5.3 to 12.9 h");
ok(!/14 consecutive|663 kWh/.test(readme + fs.readFileSync(path.join(root, "README.md"), "utf8").split("## Field evidence")[1]), "the earlier log's figures are not quoted beside this data set");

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
ok(view.label === "PLANT-REPORTED (anonymised, unaudited)" && view.scaleNote === "", "heat logs: plant-reported, not scaled");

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
const scaledDays = D.fromRows(heats.map((h, i) => ({ id: h.id, tonnes: 0.5, kwh: R.rows[i].kwh, start: h.start, hold: 1 })), "measured-plant", "x"); scaledDays.scaleNote = note;
const sv = D.view(scaledDays);
ok(sv.charts.filter(c => c.shown).length === 2 && sv.charts.filter(c => c.shown).every(c => c.svg.indexOf(">" + note.replace("'", "'") + "</text>") > 0 && c.svg.split(note).length >= 3 && c.caption.indexOf(note) >= 0), "every scaled chart: on the chart, in its text alternative and caption");
ok(D.receiptsHtml(sv).indexOf("scale ×0.6667") >= 0 && sv.label === "MEASURED (plant meter, unaudited)", "scaled receipts table carries the note; label measured (plant meter)");
const rows = E.parseHeatLog(texts.heat1, { map: P.HEAT_MAP, weightUnit: "kg" }).rows.map(r => Object.assign({ hash: "a" }, r));
const studio = E.reportHtml({ date: "2026-12-21", source: "Plant A", ef: 0.71, efSource: "x", stats: E.logStats(rows, 0.71), rows, anchor: "a".repeat(64), scaleNote: note, seriesRows: R.rows, seriesInfo: "i",
  calibration: E.calibrate(heats.map((h, i) => ({ tonnes: 0.5 + i / 10, meltKwh: 100 + i, holdKw: 50 }))), comparison: E.compareLog(R.rows, rows, [0, 1, 2, 3, 4]) });
const esc = note.replace("'", "'");
ok(studio.split(esc).length >= 5, "Studio pilot report: at the top, and on the meter-series, calibration and comparison sections (" + (studio.split(esc).length - 1) + ")");
const gen = require("../tools/plant_report.js"), committed = fs.readFileSync(gen.OUT, "utf8").replace(/\r\n/g, "\n");
ok(committed === gen.build(), "the committed one-page report matches the data (node tools/plant_report.js)");
ok(committed.split(note).length >= 4, "one-page report: the note at the top and on the analyzer and check sections");

// ---- the report never claims the feeder current was measured ----
[committed, studio].forEach((h, i) => ok(!/(750|780)\s*[-–]\s*810/.test(h) && !/feeder current[^.]*(fall|fell|within|inside)[^.]*band/i.test(h) && !/measured[^.]{0,40}current[^.]{0,40}\b(7[5-9]\d|8[01]\d)\b/i.test(h), "report " + i + ": no statement about a measured current of 750-810 A"));
ok(/not measured/.test(committed), "one-page report says the current figure is derived, not measured");

// ---- private terms: from the environment only ----
const terms = (process.env.PLANT_PRIVATE_TERMS || "").split(/[\n;,]+/).map(x => x.trim()).filter(Boolean);
if (!terms.length) console.log("SKIPPED: private-term scan (set PLANT_PRIVATE_TERMS to a ;-separated list of regular expressions to run it)");
else {
  const rx = terms.map(x => new RegExp(x, "i")), files = cp.execFileSync("git", ["-C", root, "ls-files", "-z"]).toString().split("\0").filter(Boolean);
  const hits = files.filter(n => { const p = path.join(root, n); if (!fs.existsSync(p)) return false; const body = /\.(png|jpe?g|gif|mp4|zip|ico)$/i.test(n) ? "" : fs.readFileSync(p, "utf8"); return rx.some(r => r.test(n) || r.test(body)); });
  ok(hits.length === 0, "a private term is in: " + hits.join(", "));
  console.log("private-term scan: " + terms.length + " term(s), " + files.length + " tracked files, " + hits.length + " matching");
}
console.log(fail ? fail + " FAILED" : "PLANT TESTS PASS");
process.exit(fail ? 1 : 0);
