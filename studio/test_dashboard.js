// Dashboard tests: labels follow the source label, charts hide under 5 days, totals match the Receipts tab and the engine.
const E = require("./engine.js"), D = require("./dashboard.js");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9) * Math.max(1, Math.abs(b));

const demo = D.syntheticDataset(E, { seed: 3, days: 10 });
ok(demo.source === "synthetic" && demo.days.length === 10 && demo.hasPlan, "synthetic demo: 10 working days with a plan");

// ---- 1. labels follow the source label, for each of the three sources (and an unset one) ----
const mk = src => D.fromRows([0, 1, 2, 3, 4, 5].map(d => ({ id: "H" + d, tonnes: 1.2, kwh: 700 + d, start: d * 1440 + 480, hold: 12 })), src, "x");
[["synthetic", "SYNTHETIC"], ["plant-reported", "PLANT-REPORTED (anonymised, unaudited)"], ["measured", "MEASURED (bench, small load)"], ["measured-plant", "MEASURED (plant meter, unaudited)"], ["plant-export", "plant-supplied analyzer export (not independently audited)"], ["plant-supplied-log", "plant-supplied, not independently audited"], ["unset", "SOURCE NOT SET"]].forEach(([src, label]) => {
  const v = D.view(src === "synthetic" ? Object.assign({}, demo) : mk(src));
  ok(v.label === label, src + ": view label is " + label);
  ok(v.charts.filter(c => c.shown).length >= 1 && v.charts.every(c => c.label === label), src + ": every chart carries the label");
  ok(v.charts.filter(c => c.shown).every(c => c.svg.indexOf(">" + label + "</text>") > 0 && c.svg.indexOf("(" + label + ")</title>") > 0), src + ": the label is printed inside each chart and in its text alternative");
  ok(v.rows.length > 0 && v.rows.every(r => r.label === label), src + ": every receipt row carries the label");
});
ok(D.view(Object.assign({}, mk("synthetic"), { source: "whatever" })).label === "SOURCE NOT SET" && D.view(Object.assign({}, mk("synthetic"), { source: undefined })).label === "SOURCE NOT SET", "an unknown or missing source is shown as SOURCE NOT SET");
// an unset source still draws the charts, but every heading, SVG and table row says SOURCE NOT SET, and never a provenance it was not given
const unset = D.view(mk("unset"));
ok(unset.enough && unset.charts.filter(c => c.shown).length >= 1 && unset.charts.every(c => c.label === "SOURCE NOT SET") && unset.rows.every(r => r.label === "SOURCE NOT SET"), "unset: charts, headings and table rows say SOURCE NOT SET");
ok(unset.charts.filter(c => c.shown).every(c => c.svg.indexOf(">SOURCE NOT SET</text>") > 0 && !/SYNTHETIC|PLANT-REPORTED|MEASURED/.test(c.svg)) && /SOURCE NOT SET/.test(D.receiptsHtml(unset)) && !/SYNTHETIC|PLANT-REPORTED|MEASURED/.test(D.receiptsHtml(unset)), "unset: the SVG, its text alternative and the table carry no other provenance");
// the two MEASURED labels are different and never mixed up
const mb = D.view(mk("measured")), mp = D.view(mk("measured-plant"));
ok(mb.label === "MEASURED (bench, small load)" && mp.label === "MEASURED (plant meter, unaudited)" && mb.label !== mp.label, "bench and plant-meter MEASURED labels are distinct");
ok(mp.charts.filter(c => c.shown).every(c => c.svg.indexOf(">MEASURED (plant meter, unaudited)</text>") > 0 && !/bench|SYNTHETIC|PLANT-REPORTED/.test(c.svg)) && mp.rows.every(r => r.label === "MEASURED (plant meter, unaudited)") && !/bench/.test(D.receiptsHtml(mp)), "plant-meter data: label in every chart, text alternative and table row, never 'bench'");
ok(mb.charts.filter(c => c.shown).every(c => !/plant meter/.test(c.svg)) && !/plant meter/.test(D.receiptsHtml(mb)), "bench data never says plant meter");
ok(["synthetic", "plant-reported", "measured", "measured-plant"].every(s => D.view(mk(s)).label !== "SOURCE NOT SET") && D.PROVENANCE.unset === "SOURCE NOT SET", "choosing a source replaces SOURCE NOT SET");
ok(!/synthetic/i.test(D.view(mk("measured")).charts[0].svg.replace(/dash-kwh_t/g, "")), "measured data is never labelled synthetic");

// ---- 2. under 5 days the charts are hidden, with the stated message ----
[0, 1, 4].forEach(n => {
  const ds = D.fromRows(Array.from({ length: n }, (_, d) => ({ id: "H" + d, tonnes: 1, kwh: 600, start: d * 1440, hold: null })), "plant-reported", "x"), v = D.view(ds);
  ok(!v.enough && v.charts.length === 0 && v.message === "Needs at least 5 days of data; this dataset has " + n + ".", n + " days: charts hidden, message: " + v.message);
});
const five = D.view(D.fromRows(Array.from({ length: 5 }, (_, d) => ({ id: "H" + d, tonnes: 1, kwh: 600, start: d * 1440, hold: 30 })), "measured", "x"));
ok(five.enough && five.message === "" && five.charts.length === 3, "5 days: charts shown");
ok(!D.view(D.syntheticDataset(E, { seed: 3, days: 4 })).enough && D.view(D.syntheticDataset(E, { seed: 3, days: 4 })).charts.length === 0, "a 4-day synthetic dataset is hidden too");
// data without pour times or holding minutes: that chart says why, the others still show
ok(five.charts[2].shown === false && /no pour times/.test(five.charts[2].message) && five.charts[0].shown && five.charts[1].shown, "own data: late pours not available, kWh/t and holding shown");
const noHold = D.view(D.fromRows(Array.from({ length: 6 }, (_, d) => ({ id: "H" + d, tonnes: 1, kwh: 600, start: d * 1440, hold: null })), "measured", "x"));
ok(noHold.charts[1].shown === false && /no holding-minutes/.test(noHold.charts[1].message), "own data without hold minutes: holding chart explains");

// ---- 3. totals equal the Receipts tab's totals for the same day, and the engine's own definitions ----
// The Receipts tab (app.js genDay) takes makeDay(makeRng(seed)), plans with planDP and scores with evaluate; its table compares each receipt with rec.kwh ("truth").
const cfg = E.BASE, rng = E.makeRng(3), day = E.makeDay(rng), ev = E.evaluate(E.planDP(day.q, day.d, cfg), day.q, day.d, day.noise, cfg), d1 = demo.days[0];
ok(near(d1.plan.kwh, ev.recs.reduce((a, r) => a + r.kwh, 0)) && near(d1.plan.tonnes, ev.recs.reduce((a, r) => a + r.tonnes, 0)), "day 1 plan kWh and tonnes equal the Receipts tab's day (seed 3)");
ok(near(d1.plan.hold_h, ev.recs.reduce((a, r) => a + r.hold_min, 0) / 60) && near(d1.plan.late_min, ev.recs.reduce((a, r) => a + Math.max(0, r.ready - r.first_due), 0)), "day 1 holding hours and late minutes equal the sums over the Receipts tab's heats");
ok(near(d1.plan.kwh_t, ev.kwh / day.q.reduce((a, b) => a + b, 0)) && d1.plan.heats === ev.recs.length, "day 1 kWh/t and heat count equal evaluate()'s");
const brng = E.makeRng(Math.floor(rng.u() * 2147483648)), evb = E.evaluate(E.baselinePlan(day.q, day.d, brng, cfg), day.q, day.d, day.noise, cfg);
ok(near(d1.base.kwh, evb.kwh) && near(d1.base.hold_h, evb.hold_h) && near(d1.base.late_min, evb.late), "day 1 baseline equals evaluate() of the engine's baseline plan");
const sum = E.summarize(demo.raw, cfg), mean = f => demo.days.reduce((a, x) => a + f(x), 0) / demo.days.length;
ok(near(demo.days.reduce((a, x) => a + x.plan.kwh, 0) / demo.days.reduce((a, x) => a + x.tonnes, 0), sum.p.kwh_t) && near(demo.days.reduce((a, x) => a + x.base.kwh, 0) / demo.days.reduce((a, x) => a + x.tonnes, 0), sum.b.kwh_t), "weighted kWh/t over the days equals summarize()");
ok(near(mean(x => x.plan.hold_h), sum.p.hold_h_day) && near(mean(x => x.base.hold_h), sum.b.hold_h_day) && near(mean(x => x.plan.late_min), sum.p.late_min_day) && near(mean(x => x.base.late_min), sum.b.late_min_day), "mean holding hours and late minutes per day equal summarize()");
// the Operator view and the Receipts tab use the same plan for seed 3 (first heat)
ok(demo.receipts[0].tonnes === ev.recs[0].tonnes && demo.receipts[0].id === "D01-H01", "first receipt is the Receipts tab's first planned heat");

// ---- 4. saving percentage: only the engine's own number, only with a plan ----
const v = D.view(demo);
ok(v.saving.indexOf(sum.save_pct.toFixed(1) + "%") > 0 && /not a measured saving/.test(v.saving) && /SYNTHETIC/.test(v.saving), "saving text uses summarize().save_pct and says it is not a measured saving");
ok(D.view(mk("measured")).saving === "", "no saving figure for data without a plan");
ok(v.charts.every(c => /not a measured saving/.test(c.caption)), "every baseline-vs-plan chart says the plan is model output, not a measured saving");
ok(D.view(mk("measured")).charts.filter(c => c.shown).every(c => /no plan series/.test(c.caption) && !/baseline/i.test(c.caption.replace(/there is no plan/g, ""))), "own-data charts have no baseline or plan series");

// ---- 5. receipts table ----
ok(v.rows.length === 10 && v.rows[9].id === demo.receipts[demo.receipts.length - 1].id && v.receiptsN === 10, "last 10 receipts by default, newest last");
ok(D.view(demo, { n: 3 }).rows.length === 3 && D.view(demo, { n: 0 }).rows.length === 1 && D.view(demo, { n: 999 }).rows.length === 50 && D.view(demo, { n: "x" }).rows.length === 10, "N is clamped to 1..50, default 10");
ok(v.rows.every(r => near(r.kwh_t, r.kwh / r.tonnes)), "table kWh/t is kWh over tonnes");
ok(/<th scope="col">Heat ID<\/th><th scope="col">Tonnes<\/th><th scope="col">kWh<\/th><th scope="col">kWh\/t<\/th><th scope="col">Source<\/th>/.test(D.receiptsHtml(v)), "table columns: heat ID, tonnes, kWh, kWh/t, source");

// ---- 6. accessibility ----
v.charts.forEach(c => {
  ok(/role="img"/.test(c.svg) && /<title id=/.test(c.svg) && /<desc id=/.test(c.svg) && /aria-labelledby=/.test(c.svg), c.key + ": text alternative (role, title, desc)");
  ok(c.table.indexOf("<table>") === 0 && /scope="row"/.test(c.table) && c.table.split("<tr>").length === 12, c.key + ": data table fallback with a row per day");
  ok(/stroke-dasharray="6 4"/.test(c.svg) && /<rect /.test(c.svg) && /<circle /.test(c.svg) && />Baseline</.test(c.svg) && />Plan</.test(c.svg), c.key + ": series differ by line style and marker shape and are named, not colour only");
});
["baseline", "plan", "text", "muted"].forEach(k => ok(D.contrast(D.COLORS[k], D.COLORS.card) >= 4.5, k + " colour has contrast >= 4.5 on the card: " + D.contrast(D.COLORS[k], D.COLORS.card).toFixed(1)));
ok(D.contrast("#a9b8b0", "#14211c") >= 4.5 && D.contrast("#f08a4b", "#14211c") >= 4.5, "page-level text colours keep contrast >= 4.5");

// ---- 7. no private names in the dashboard code or data ----
const src = require("fs").readFileSync(__dirname + "/dashboard.js", "utf8");
ok(!/@[a-z0-9-]+\.[a-z]{2,}|https?:\/\/(?!www\.w3\.org)/i.test(src), "no addresses or external libraries in dashboard.js");
console.log(fail ? fail + " FAILED" : "DASHBOARD TESTS PASS");
process.exit(fail ? 1 : 0);
