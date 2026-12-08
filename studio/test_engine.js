// Parity tests: JS engine vs Python reference (fixtures.json exported from heatledger_sim.py)
const E = require("./engine.js"), fx = require("./fixtures.json"), crypto = require("crypto");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const near = (a, b, t) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
fx.forEach((f, k) => {
  const cfg = Object.assign({}, E.BASE, f.cfg || {});
  const heats = E.planDP(f.q, f.d, cfg);
  ok(JSON.stringify(heats) === JSON.stringify(f.plan), "plan " + k + " " + JSON.stringify(heats) + " vs " + JSON.stringify(f.plan));
  const ev = E.evaluate(heats, f.q, f.d, f.noise, cfg);
  ok(near(ev.kwh, f.plan_kwh, 1e-9) && near(ev.cost, f.plan_cost, 1e-9) && near(ev.late, f.plan_late, 1e-9) && near(ev.hold_h, f.plan_hold_h, 1e-9), "eval " + k);
  if (f.base.length) {
    const eb = E.evaluate(f.base, f.q, f.d, f.noise, cfg);
    ok(near(eb.kwh, f.base_kwh, 1e-9) && near(eb.cost, f.base_cost, 1e-9), "baseline eval " + k);
  }
  if (f.series.length) {
    const det = E.detectClean(Float64Array.from(f.series), 100.0);
    ok(det.length === f.det.length && det.every((x, i) => x[0] === f.det[i][0] && x[1] === f.det[i][1] && near(x[2], f.det[i][2], 1e-9)), "detect " + k + " " + JSON.stringify(det) + " vs " + JSON.stringify(f.det));
  }
});
// hashes
for (const s of ["", "abc", "x".repeat(1000), "héat ✓"]) ok(E.sha256(s) === crypto.createHash("sha256").update(s).digest("hex"), "sha " + s.slice(0, 5));
const lh = require("../live_heat_H01.json");
ok(E.sha256(E.payload({ id: "H01", start: 480, end: 505, tonnes: 1.16, kw: lh.readings }, E.ZERO)).startsWith("33f8424fce61"), "H01 hash");
// tamper
const hs = [0, 1, 2, 3].map(i => ({ id: "H0" + (i + 1), start: i * 100, end: i * 100 + 50, tonnes: 1.2, kw: Array.from({ length: 50 }, (_, j) => 100 + i + j / 10) }));
const ch = E.buildChain(hs), anchor = ch[3].hash;
ok(E.verifyChain(ch, anchor) === "OK", "honest");
const t = ch.slice(); const d = JSON.parse(t[1].payload); d.kw = d.kw.map(x => Math.round(x * 0.9 * 10) / 10); t[1] = { payload: JSON.stringify(d), hash: t[1].hash };
ok(/altered/.test(E.verifyChain(t, anchor)), "edit caught");
const rc = E.rechainFrom(ch, 1, d => { d.kw = d.kw.map(x => Math.round(x * 0.9 * 10) / 10); });
ok(E.verifyChain(rc, rc[3].hash) === "OK", "rechain passes internally");
ok(/anchor/.test(E.verifyChain(rc, anchor)), "rechain fails vs anchor");
// ---- chain export / verify round trip ----
{
  const ex = E.exportChain(ch), back = E.parseChainJson(ex);
  ok(Array.isArray(JSON.parse(ex)) && JSON.parse(ex).every(x => Object.keys(x).join() === "payload,hash"), "export is array of {payload,hash}");
  ok(back.chain && E.verifyChain(back.chain, anchor) === "OK", "round trip verifies");
  const det = E.verifyChainDetail(back.chain, anchor.toUpperCase() + " ");
  ok(det.ok && det.heats.length === 4 && det.heats.every(h => h.ok), "detail ok (anchor case/space tolerant)");
  const tt = back.chain.slice(); const dd = JSON.parse(tt[1].payload); dd.tonnes = 9.9; tt[1] = { payload: JSON.stringify(dd), hash: tt[1].hash };
  const d2 = E.verifyChainDetail(tt, anchor);
  ok(!d2.ok && !d2.heats[1].ok && d2.heats[0].ok && /altered/.test(d2.verdict), "detail flags edited heat 2");
  const d3 = E.verifyChainDetail(E.rechainFrom(ch, 1, d => { d.tonnes = 9.9; }), anchor);
  ok(!d3.ok && d3.heats.every(h => h.ok) && /anchor/.test(d3.verdict), "rechained: per-heat ok, anchor fails");
  ok(E.parseChainJson("nope").error && E.parseChainJson("[]").error && E.parseChainJson('[{"payload":1,"hash":"x"}]').error, "bad chain json rejected");
  ok(/not valid JSON/.test(E.verifyChain([{ payload: "{", hash: "x" }], anchor)), "bad payload does not throw");
}
// ---- heat log parsing ----
{
  const r1 = E.parseHeatLog("Heat,Grade,Weight_KG,Start,Tap,KWH,Remarks\n1,SG,1100,22:00,23:30,700,\n2,,1200,23:50,01:10,780,\"long hold, waiting\"\n3,SG,1000,00:30,02:00,600,\n4,SG,1000,03:00,04:30,640,Hold\nx,,0,01:00,02:00,5,\n");
  ok(!r1.errors.length && r1.rows.length === 4 && r1.skipped.length === 1 && r1.skipped[0].line === 6, "log: 4 valid, 1 skipped " + JSON.stringify(r1.skipped));
  const a = r1.rows;
  ok(a[0].start === 1320 && a[0].tap === 1410, "log row1 abs");
  ok(a[1].start === 1430 && a[1].tap === 1510, "log row2 tap crosses midnight: " + a[1].tap);
  ok(a[2].start === 1470 && a[2].tap === 1560, "log row3 start rolls to next day: " + a[2].start);
  ok(a[3].start === 1620 && a[3].tap === 1710, "log row4 same day as row3");
  ok(Math.abs(a[0].tonnes - 1.1) < 1e-12 && a[1].grade === "" && a[0].grade === "SG", "weight_kg -> tonnes, optional grade");
  ok(a[1].flagged && a[3].flagged && !a[0].flagged && a[1].remarks === "long hold, waiting", "flags from remarks, quoted comma");
  ok(r1.warnings.length === 1, "midnight warning");
  const st = E.logStats(a, 0.71);
  ok(st.flagged.n === 2 && st.rest.n === 2 && Math.abs(st.flagged.kwh_t - (780 + 640) / 2.2) < 1e-9 && Math.abs(st.diff - (st.flagged.kwh_t - st.rest.kwh_t)) < 1e-12, "flag stats");
  const r2 = E.parseHeatLog("heat,start,tap,tonnes,kwh,hold_min\n1,06:00,07:35,1.10,640,12\n2,08:00,09:30,1.25,722,5");
  ok(r2.rows.length === 2 && r2.rows[0].tonnes === 1.1 && r2.rows[0].tap === 455 && r2.rows[0].hold === 12 && !r2.warnings.length, "old tonnes format still parses");
  { const m = E.parseHeatLog("heat,start,tap,kwh\n1,06:00,07:00,5"); ok(m.needsMapping && m.unmapped.join() === "weight" && !m.rows.length && !m.errors.length, "missing weight column -> mapping fallback"); }
  ok(isNaN(E.parseClock("24:00")) && isNaN(E.parseClock("12:60")) && E.parseClock("7:05") === 425, "clock validation");
  const r3 = E.parseHeatLog("heat,start,tap,tonnes,kwh\n1,20:00,21:00,1,600\n2,23:00,23:50,1,600\n3,02:00,03:00,1,600\n4,01:00,02:00,1,600\n5,06:00,07:00,1,600");
  ok(r3.rows.map(x => x.start).join() === [1200, 1380, 1560, 2940, 3240].join(), "multi-day run: " + r3.rows.map(x => x.start));
}
// ---- series parse, detect, match, receipts, calibrate ----
{
  const cfg = E.BASE, rng = E.makeRng(11), series = [], recsAll = [];
  for (let k = 0; k < 4; k++) { const { q, d, noise } = E.makeDay(rng), ev = E.evaluate(E.planDP(q, d, cfg), q, d, noise, cfg), p = E.powerSeries(ev.recs, cfg, rng);
    series.push(p); ev.recs.forEach(r => recsAll.push(Object.assign({ day: k }, r))); }
  const hhmm = i => String(Math.floor(i / 60) % 24).padStart(2, "0") + ":" + String(i % 60).padStart(2, "0");
  const csv = ["timestamp,kw"].concat(series.flatMap(p => Array.from(p, (v, i) => hhmm(i) + "," + v.toFixed(1)))).join("\n");
  const ps = E.parseSeries(csv, { nameplate: 1500 });
  ok(!ps.errors.length && ps.p.length === 5760 && ps.step === 1 && ps.t0 === 0 && !ps.warnings.length, "series 1-min parse " + JSON.stringify(ps.errors.concat(ps.warnings)));
  ok(E.parseSeries("timestamp,kw\n" + Array.from({ length: 12 }, (_, i) => "00:" + String(i).padStart(2, "0") + ",650.5").join("\n"), { nameplate: 1500 }).max === 650.5, "kW above 600 not clipped");
  const det = E.detectClean(ps.p, 100, 200), desc = E.describeDetected(ps.p, det, 200, ps.t0);
  ok(det.length >= recsAll.length - 2 && det.length <= recsAll.length + 2, "detect count " + det.length + " vs " + recsAll.length);
  const logRows = recsAll.map(r => ({ start: r.day * 1440 + Math.round(r.start), tap: r.day * 1440 + Math.round(Math.max(r.ready, r.last_due)), kwh: r.kwh, tonnes: r.tonnes }));
  const mi = E.matchLog(desc, logRows, 0), matched = mi.filter(i => i >= 0);
  ok(new Set(matched).size === matched.length && matched.length >= recsAll.length - 2, "match by time one-to-one " + matched.length);
  const heats = desc.map((d, n) => ({ id: "H" + (n + 1), start: d.start, end: d.end, s: d.s, e: d.e, tonnes: mi[n] >= 0 ? logRows[mi[n]].tonnes : 1.2 }));
  const sr = E.seriesReceipts(ps.p, heats, 0.71);
  ok(E.verifyChain(E.parseChainJson(E.exportChain(sr.chain)).chain, sr.chain[sr.chain.length - 1].hash) === "OK", "series receipts chain verifies");
  const cmp = E.compareLog(sr.rows, logRows, mi);
  ok(cmp.pairs.length === matched.length && cmp.mad < 5, "meter vs log mean abs diff small: " + cmp.mad.toFixed(2));
  const cal = E.calibrate(desc.map((d, n) => ({ tonnes: heats[n].tonnes, meltKwh: d.meltKwh, holdKw: d.holdKw })));
  ok(cal.n === desc.length && cal.n >= 20 && cal.hold_kw_est > 85 && cal.hold_kw_est < 115, "calibrate hold ~100: " + JSON.stringify(cal));
  ok(cal.fixed_est > 20 && cal.fixed_est < 100 && cal.kwh_per_t_melt_est > 480 && cal.kwh_per_t_melt_est < 540, "calibrate fixed/slope plausible");
  const five = ["timestamp,kw"]; for (let i = 0; i < 1440; i += 5) five.push(hhmm(i) + "," + ps.p[i].toFixed(1));
  const p5 = E.parseSeries(five.join("\n")); ok(!p5.errors.length && p5.step === 5 && p5.p.length === 1440 && p5.warnings.some(w => /5 minutes/.test(w)), "5-minute accepted with warning");
  ok(E.detectClean(p5.p, 100, 200).length >= 1, "5-minute detect runs");
  const mid = ["timestamp,kw"]; for (let i = 0; i < 40; i++) mid.push(hhmm((23 * 60 + 40 + i) % 1440) + ",100");
  const pm = E.parseSeries(mid.join("\n")); ok(!pm.errors.length && pm.p.length === 40 && pm.t0 === 1420 && pm.missing === 0, "HH:MM series across midnight is contiguous");
  const pi = E.parseSeries(["timestamp,kw", "2025-03-31T23:58:00,5", "2025-03-31T23:59:00,5", "2025-04-01T00:00:00,5", "2025-04-01 00:01,5", "2025-04-01T00:02:00Z,5", "2025-04-01T00:03:00+05:30,5", "2025-04-01T00:04:00,5", "2025-04-01T00:05:00,5", "2025-04-01T00:06:00,5", "2025-04-01T00:07:00,5", "2025-04-01T00:08:00,abc"].join("\n"));
  ok(!pi.errors.length && pi.p.length === 10 && pi.skipped === 1 && pi.t0 === 1438, "ISO timestamps incl. date rollover: " + JSON.stringify(pi.errors) + pi.p.length + " " + pi.t0);
  ok(E.parseSeries("timestamp,kw\n" + Array.from({ length: 12 }, (_, i) => "2025-01-01T" + String(i).padStart(2, "0") + ":00,5").join("\n")).errors.length === 1, "hourly data rejected");
  ok(E.defaultMeltThreshold(550) === 100 && E.defaultMeltThreshold(1000) === 200 && E.defaultMeltThreshold(1500) === 200, "melt threshold default by nameplate");
}
// ---- header aliases, delimiters, meter before/after, mapping fallback, report (invented rows only) ----
{
  const h1 = E.parseHeatLog("Heat No.,Grade,Wt (kg),Start Time,Tap,kWh (meter),Remarks\n1,A,500,06:00,07:30,310,\n2,A,520,08:00,09:30,330,long wait\n");
  ok(!h1.needsMapping && h1.rows.length === 2 && !h1.errors.length, "aliases map: " + JSON.stringify(h1.unmapped));
  ok(h1.rows[0].tonnes === 0.5 && h1.rows[0].kwh === 310 && h1.rows[0].heat === "1" && h1.rows[0].grade === "A" && h1.rows[1].flagged && h1.rows[1].tap === 570, "alias values read");
  ok(h1.mapping.weight === "Wt (kg)" && h1.mapping.kwh === "kWh (meter)" && h1.mapping.heat === "Heat No." && h1.mapping.remarks === "Remarks" && h1.mapping.tap === "Tap", "mapping reports raw headers");
  const keys = { "Weight (kg)": "weight", "WT": "weight", "Charge kg": "weight", "Metal (kg)": "weight", "No": "heat", "Heat Number": "heat", "Charging Time": "start", "Tapping": "tap", "Tap Time": "tap", "Energy": "kwh", "Meter kWh": "kwh", "Notes": "remarks", "Remark": "remarks" };
  Object.keys(keys).forEach(k => { const am = E.autoMap([k]), f = keys[k]; ok(am[f] && am[f].idx === 0, "alias " + k + " -> " + f); });
  ok(E.autoMap(["Weight (t)"]).weight.unit === "t" && E.autoMap(["Tonnes"]).weight.unit === "t" && E.autoMap(["Wt (kg)"]).weight.unit === "kg" && E.autoMap(["Weight"]).weight.unit === null, "weight units from header");
  const ht = E.parseHeatLog("heat,start,tap,Weight (t),kwh\n1,06:00,07:00,0.5,300");
  ok(ht.rows[0].tonnes === 0.5 && !ht.warnings.some(w => /no unit/.test(w)), "tonnes header respected");
  const hk = E.parseHeatLog("heat,start,tap,weight,kwh\n1,06:00,07:00,500,300"); ok(hk.rows[0].tonnes === 0.5 && hk.warnings.some(w => /kilograms/.test(w)), "unitless weight assumed kg with warning");
  // tab-separated (pasted spreadsheet cells) incl. thousands separator and am/pm; semicolon with decimal comma
  const tsv = E.parseHeatLog("Heat No.\tWt (kg)\tStart\tTap\tkWh (meter)\tRemarks\n1\t1,100\t6:00 AM\t7:30:00\t640\t\n2\t1,200\t08:00\t09:30\t720\tHold");
  ok(tsv.delimiter === "\t" && tsv.rows.length === 2 && tsv.rows[0].tonnes === 1.1 && tsv.rows[0].start === 360 && tsv.rows[1].flagged, "tab-separated paste");
  const sc = E.parseHeatLog("heat;weight_kg;start;tap;kwh\n1;480,5;06:00;07:30;310,5\n");
  ok(sc.delimiter === ";" && sc.rows.length === 1 && Math.abs(sc.rows[0].tonnes - 0.4805) < 1e-9 && sc.rows[0].kwh === 310.5, "semicolon with decimal comma");
  // meter before/after
  const mb = E.parseHeatLog("heat,wt,start,tap,meter_before,meter_after,kwh\n1,500,06:00,07:00,1000,1310,\n2,500,08:00,09:00,1310,1630,325\n3,500,10:00,11:00,5000,4900,\n");
  ok(!mb.needsMapping && mb.rows.length === 2 && mb.rows[0].kwh === 310 && mb.rows[0].fromMeters && mb.rows[1].kwh === 325 && !mb.rows[1].fromMeters, "kWh from meters only when kwh missing");
  ok(mb.skipped.length === 1 && mb.skipped[0].reason === "negative kWh from meters" && mb.warnings.some(w => /lower than meter_before/.test(w)), "negative meter difference warned and skipped");
  const mb2 = E.parseHeatLog("heat,wt,start,tap,meter_before,meter_after\n1,500,06:00,07:00,10,25.5"); ok(!mb2.needsMapping && mb2.rows[0].kwh === 15.5, "no kwh column at all: meters suffice");
  // unmapped fallback + user mapping
  const um = E.parseHeatLog("Furnace run,Metal poured,Begin,Finish,Units used\n1,500,06:00,07:00,300");
  ok(um.needsMapping && um.unmapped.join() === "weight,start,tap,kwh" && um.headers.length === 5 && !um.rows.length, "unmapped fallback lists required fields");
  const um2 = E.parseHeatLog("Furnace run,Metal poured,Begin,Finish,Units used\n1,500,06:00,07:00,300\n2,0.52,08:00,09:00,310", { map: { heat: "Furnace run", weight: "Metal poured", start: "Begin", tap: "Finish", kwh: "Units used" }, weightUnit: "t" });
  ok(!um2.needsMapping && um2.rows.length === 2 && um2.rows[1].tonnes === 0.52 && um2.rows[0].heat === "1", "user mapping + unit applies");
  const um3 = E.parseHeatLog("Begin,Finish,Units used,Metal poured\n06:00,07:00,300,500", { map: { start: "Begin", tap: "Finish", kwh: "Units used", weight: "Metal poured" } });
  ok(!um3.needsMapping && um3.rows[0].tonnes === 0.5, "mapping with default kg");
  ok(E.parseHeatLog("heat,wt,start,tap,kwh\n1,500,06:00,07:00,300", { map: { kwh: "" } }).unmapped.join() === "kwh", "explicit 'none' unmaps a field");
  // report
  const lg = E.parseHeatLog("heat,grade,wt,start,tap,kwh,remarks\n1,A,500,06:00,07:30,310,\n2,A,520,08:00,09:30,330,hold <b>x</b>"), st = E.logStats(lg.rows, 0.71);
  const rep = E.reportHtml({ date: "2026-01-02", source: 'my <label> "x"', ef: 0.71, efSource: "CEA FY2024-25 v21 (provisional)", stats: st, rows: lg.rows.map(r => Object.assign({ hash: "abcdef123456" }, r)), hasGrade: true, hasRemarks: true, anchor: "f".repeat(64), seriesAnchor: null, calibration: { n: 5, nHold: 3, hold_kw_est: 99, fixed_est: 60, kwh_per_t_melt_est: 510 }, seriesInfo: "x", comparison: null });
  ok(rep.includes("my &lt;label&gt; &quot;x&quot;") && rep.includes("f".repeat(64)) && rep.includes("@page{size:A4") && rep.includes("window.print()") && rep.includes("observational") && rep.includes("CEA FY2024-25") && rep.includes("Only 5 heat(s)"), "report content");
  ok(!/(src|href)\s*=|@import|url\(|<link|<script/i.test(rep) && !rep.includes("<b>x</b>"), "report has no external requests and escapes user text");
  ok(!/field_evidence|project_description/i.test(rep), "report names nothing else");
}
// ---- analyzer-export series import. ALL ROWS BELOW ARE INVENTED: made-up numbers around 4.8 kW, no real foundry or lab data. ----
{
  const now = new Date(2026, 10, 27, 12, 0), NP = 550, HDR = "Timestamp,L1_kW,L2_kW,L3_kW,Total_kW,Total_kVA,Power_Factor";
  const stamp = i => "2026-11-27 " + String(10 + Math.floor(i / 60)).padStart(2, "0") + ":" + String(i % 60).padStart(2, "0") + ":00";
  const rowsOf = (n, f) => Array.from({ length: n }, (_, i) => { const l1 = +(1.6 + (i % 3) * 0.02).toFixed(2), l2 = +(1.6 + (i % 4) * 0.01).toFixed(2), l3 = +(1.6 - (i % 2) * 0.02).toFixed(2), tot = +(l1 + l2 + l3).toFixed(2), kva = +(tot / 0.96).toFixed(2);
    return Object.assign({ ts: stamp(i), l1, l2, l3, tot, kva, pf: 0.96 }, f ? f(i) : {}); });
  const toText = rs => [HDR].concat(rs.map(r => [r.ts, r.l1, r.l2, r.l3, r.tot, r.kva, r.pf].join(","))).join("\n");
  const P = (text, o) => E.parseSeries(text, Object.assign({ nameplate: NP, now }, o || {}));
  const has = (r, re) => r.warnings.some(w => re.test(w));
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // exact layout, 11 rows
  const base = P(toText(rowsOf(11)));
  ok(!base.errors.length && base.n === 11 && base.p.length === 11 && base.step === 1 && base.t0 === 600, "layout file parses: " + JSON.stringify(base.errors));
  ok(!base.warnings.length, "clean layout file raises no warnings: " + JSON.stringify(base.warnings));
  ok(near(base.p[0], 4.8) && base.max > 4.7 && base.max < 4.9, "uses Total_kW (about 4.8 kW)");
  ok(base.mapping.kw === "Total_kW" && base.mapping.l1 === "L1_kW" && base.mapping.kva === "Total_kVA" && base.mapping.pf === "Power_Factor" && base.mapping.ts === "Timestamp", "mapping reports raw headers");
  // other header spellings
  const alt = (h, v) => P(h + "\n" + Array.from({ length: 11 }, (_, i) => stamp(i) + "," + v).join("\n"));
  ["timestamp,kw", "Time,Total kW", "DateTime,total_kw", "Date & Time,P total (kW)", "date-time,Active Power Total", "Date Time,Power Total", "TIME,Total Power"].forEach(h => {
    const r = alt(h, "4.8"); ok(!r.errors.length && !r.needsMapping && r.n === 11 && near(r.p[0], 4.8), "header spelling accepted: " + h); });
  // per-phase only: summed
  const pp = P(["Timestamp,L1_kW,L2_kW,L3_kW"].concat(rowsOf(11).map(r => [r.ts, r.l1, r.l2, r.l3].join(","))).join("\n"));
  ok(!pp.errors.length && near(pp.p[0], 4.8) && has(pp, /summed 3 per-phase/), "per-phase columns are summed: " + JSON.stringify(pp.warnings));
  const pp2 = P("time,p1,p2,p3\n" + rowsOf(11).map(r => [r.ts, r.l1, r.l2, r.l3].join(",")).join("\n"));
  ok(!pp2.errors.length && near(pp2.p[0], 4.8), "p1/p2/p3 columns are summed");
  // watts
  const w1 = P(["Timestamp,Total_W"].concat(rowsOf(11).map(r => r.ts + "," + Math.round(r.tot * 1000))).join("\n"));
  ok(!w1.errors.length && w1.wattsConverted && near(w1.p[0], 4.8) && has(w1, /watts/), "header with W converts to kW and warns");
  const big = rowsOf(11).map(r => r.ts + "," + Math.round(r.tot * 1000 + 700));
  const w2 = P(["timestamp,power"].concat(big).join("\n"));
  ok(w2.wattsConverted && near(w2.p[0], 5.5) && has(w2, /median/), "median above 5000 with nameplate under 1000 kW converts");
  ok(!P(["timestamp,power"].concat(big).join("\n"), { nameplate: 1500 }).wattsConverted, "no conversion when nameplate is 1000 kW or more");
  const w4 = P(["timestamp,kw"].concat(big).join("\n"));
  ok(!w4.wattsConverted && has(w4, /header says kW/), "header kW with watt-sized values warns, not converted");
  const w5 = P(["timestamp,power"].concat(rowsOf(11).map(r => r.ts + "," + r.tot)).join("\n"), { unit: "w" });
  ok(w5.wattsConverted && w5.p[0] < 0.01, "explicit unit choice W is honoured");
  // semicolon + decimal comma, tab
  const sc = P("Timestamp;Total_kW;Total_kVA;Power_Factor\n" + rowsOf(11).map(r => [r.ts, String(r.tot).replace(".", ","), String(r.kva).replace(".", ","), "0,96"].join(";")).join("\n"));
  ok(!sc.errors.length && sc.n === 11 && near(sc.p[0], 4.8) && sc.delimiter === ";" && has(sc, /decimal comma/) && sc.warnings.length === 1, "semicolon decimal-comma file: " + JSON.stringify(sc.warnings));
  const tabs = P(["Timestamp\tTotal_kW"].concat(rowsOf(11).map(r => r.ts + "\t" + r.tot)).join("\n"));
  ok(!tabs.errors.length && tabs.n === 11, "tab-separated file");
  // preamble
  const pre = P(["Invented analyzer report", "Site: made-up lab, bay 3", "Exported: 27/11/2026 12:00", toText(rowsOf(11))].join("\n"));
  ok(!pre.errors.length && pre.preamble === 3 && pre.n === 11 && has(pre, /3 preamble line/) && near(pre.p[0], 4.8), "3 preamble lines skipped: " + JSON.stringify(pre.warnings));
  // timestamp formats
  const ts = (s, o) => { const r = E.parseTimestamp(s, o); return r && r.t; }, d0 = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h || 0, mi || 0) / 60000;
  ok(ts("2026-11-27 10:00:00") === d0(2026, 11, 27, 10, 0), "ISO with space");
  ok(ts("27/11/2026 10:05") === d0(2026, 11, 27, 10, 5) && ts("27/11/2026 10:05:30") === d0(2026, 11, 27, 10, 5) + 0.5, "dd/mm/yyyy hh:mm[:ss]");
  ok(ts("03/04/2026 00:00") === d0(2026, 4, 3), "dd/mm is day-first by default");
  ok(ts("03/04/2026 00:00", { monthFirst: true }) === d0(2026, 3, 4), "month-first on request");
  ok(ts("27-11-2026 10:05") === d0(2026, 11, 27, 10, 5) && ts("27.11.2026 10:05") === d0(2026, 11, 27, 10, 5), "dd-mm-yyyy and dd.mm.yyyy");
  ok(ts("27/11/2026 12:00 AM") === d0(2026, 11, 27, 0, 0) && ts("27/11/2026 12:30 PM") === d0(2026, 11, 27, 12, 30) && ts("27/11/2026 01:05 pm") === d0(2026, 11, 27, 13, 5) && ts("2026-11-27 11:59 PM") === d0(2026, 11, 27, 23, 59), "12-hour AM/PM");
  ok(ts("31/02/2026 10:00") === null && ts("27/11/2026 13:00 PM") === null && ts("garbage") === null, "invalid timestamps rejected");
  const dm = P(["Timestamp,Total_kW"].concat(rowsOf(11).map((r, i) => "27/11/2026 " + stamp(i).slice(11) + "," + r.tot)).join("\n"));
  ok(!dm.errors.length && dm.n === 11 && dm.t0 === 600 && !dm.warnings.length, "dd/mm/yyyy series: " + JSON.stringify(dm.warnings));
  const mf = P(["Timestamp,Total_kW"].concat(rowsOf(11).map((r, i) => "11/27/2026 " + stamp(i).slice(11) + "," + r.tot)).join("\n"));
  ok(!mf.errors.length && mf.n === 11 && has(mf, /month-first/), "mm/dd/yyyy detected from a day above 12");
  const ap = P(["Timestamp,Total_kW"].concat(rowsOf(11).map((r, i) => "27-11-2026 10:" + String(i).padStart(2, "0") + " AM," + r.tot)).join("\n"));
  ok(!ap.errors.length && ap.n === 11 && ap.t0 === 600, "AM/PM series");
  // gap, duplicate, step
  const gp = P(toText(rowsOf(14).filter((r, i) => i < 5 || i > 7)));
  ok(!gp.errors.length && gp.missing === 3 && gp.gaps.length === 1 && gp.p.length === 14 && has(gp, /3 minute\(s\) have no reading/), "gap reported: " + JSON.stringify(gp.warnings));
  const dup = rowsOf(11); dup.splice(4, 0, dup[4]);
  const dp = P(toText(dup));
  ok(!dp.errors.length && dp.duplicates === 1 && dp.n === 11 && dp.missing === 0 && has(dp, /1 duplicate timestamp/), "duplicate timestamp reported: " + JSON.stringify(dp.warnings));
  const every = k => P(["Timestamp,Total_kW"].concat(Array.from({ length: 12 }, (_, i) => { const m = i * k; return "2026-11-27 " + String(10 + Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0") + ":00,4.8"; })).join("\n"));
  const s5 = every(5), s10 = every(10), s15 = every(15);
  ok(!s5.errors.length && s5.step === 5 && has(s5, /5 minutes, not 1/) && s5.p.length === 60, "5-minute accepted with warning");
  ok(!s10.errors.length && s10.step === 10 && has(s10, /10 minutes, not 1/) && s10.p.length === 120 && s10.missing === 0, "10-minute accepted with warning");
  ok(s15.errors.length === 1, "15-minute rejected");
  // sanity warnings (never errors)
  const warnOnly = (r, re, what) => ok(!r.errors.length && r.n === 11 && has(r, re), what + ": " + JSON.stringify(r.errors.concat(r.warnings)));
  warnOnly(P(toText(rowsOf(11, i => i === 3 ? { tot: 5.2 } : {}))), /sum of the per-phase kW by more than 1%/, "total vs phase sum");
  warnOnly(P(toText(rowsOf(11, i => i === 3 ? { kva: 4.0 } : {}))), /kVA is below kW/, "kVA below kW");
  warnOnly(P(toText(rowsOf(11, i => i === 3 ? { pf: 1.2 } : {}))), /outside 0 to 1/, "PF above 1");
  warnOnly(P(toText(rowsOf(11, i => i === 3 ? { pf: -0.2 } : {}))), /outside 0 to 1/, "PF below 0");
  warnOnly(P(toText(rowsOf(11, i => i === 3 ? { pf: 0.8 } : {}))), /differs from kW\/kVA by more than 0.02/, "PF inconsistent with kW/kVA");
  warnOnly(P(toText(rowsOf(11)), { nameplate: 2 }), /above 1.5x the furnace nameplate/, "reading above 1.5x nameplate");
  warnOnly(P(toText(rowsOf(11)), { now: new Date(2026, 10, 27, 9, 0) }), /timestamps are in the future: check the instrument clock/i, "timestamps in the future");
  ok(!has(P(toText(rowsOf(11)), { now: new Date(2026, 10, 27, 10, 30) }), /future/i), "past timestamps not flagged");
  ok(!has(P(toText(rowsOf(11, i => i === 3 ? { pf: 0.97 } : {}))), /differs from kW\/kVA/), "PF within 0.02 not flagged");
  ok(!has(P("timestamp,kw\n" + Array.from({ length: 11 }, (_, i) => "10:" + String(i).padStart(2, "0") + ",4.8").join("\n"), { now: new Date(2020, 0, 1) }), /future/i), "clock-only times never trigger the future check");
  // mapping fallback
  const odd = ["Invented export", "Reading time,Active load"].concat(Array.from({ length: 11 }, (_, i) => stamp(i) + ",4.8")).join("\n");
  const m0 = P(odd);
  ok(m0.needsMapping && m0.unmapped.join() === "ts,kw" && m0.headers.join("|") === "Reading time|Active load", "unrecognised headers ask for a mapping: " + JSON.stringify(m0.unmapped));
  const m1 = P(odd, { map: { ts: "Reading time", kw: "Active load" } });
  ok(!m1.needsMapping && m1.n === 11 && near(m1.p[0], 4.8) && m1.sig === m0.sig, "user mapping parses the file");
  const m2 = P(odd, { map: { ts: "Reading time", kw: "" } });
  ok(m2.needsMapping && m2.unmapped.join() === "kw", "mapping with no power column still asks");
  const m3 = P("Reading time,Phase A,Phase B,Phase C\n" + Array.from({ length: 11 }, (_, i) => stamp(i) + ",1.6,1.6,1.6").join("\n"), { map: { ts: "Reading time", l1: "Phase A", l2: "Phase B", l3: "Phase C" } });
  ok(!m3.needsMapping && near(m3.p[0], 4.8), "mapping per-phase columns by hand");
  ok(E.parseSeries("").errors.length === 1 && E.parseSeries("timestamp,kw\n10:00,5").errors.length === 1, "empty and short input are errors");
}
// ---- data checks. ALL FIXTURES ARE SYNTHETIC: generated here from formulas, no real foundry data. ----
{
  const now = new Date(2026, 5, 1);
  // 6 heats of 40 min at about 450 kW, 10 min of 5 kW before the first and after each heat
  const make = o => {
    o = Object.assign({ scale: 1, constant: false, len: 40 }, o);
    const kw = [], heats = [];
    const idle = n => { for (let i = 0; i < n; i++) kw.push(5); };
    idle(10);
    for (let h = 0; h < 6; h++) { const a = kw.length; for (let i = 0; i < o.len; i++) kw.push(450 + 8 * Math.sin(i / 4 + h)); heats.push([a, kw.length]); idle(10); }
    const hm = m => String(6 + Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const series = ["Timestamp,L1_kW,L2_kW,L3_kW,Total_kW,Total_kVA,Power_Factor,V_L1,V_L2,V_L3"].concat(kw.map((x, i) => {
      const t = x * o.scale, s1 = o.constant ? 0.335 : 0.333 + 0.008 * Math.sin(i / 7), s2 = o.constant ? 0.333 : 0.333 + 0.008 * Math.sin(i / 5 + 2), v = (415 + 5 * Math.sin(i / 9)).toFixed(1);
      return ["2026-01-05 " + hm(i) + ":00", (t * s1).toFixed(3), (t * s2).toFixed(3), (t * (1 - s1 - s2)).toFixed(3), t.toFixed(3), (t / 0.92).toFixed(3), 0.92, v, v, v].join(",");
    })).join("\n");
    let meter = 1000;
    const log = ["heat,weight_kg,start,tap,meter_before,meter_after"].concat(heats.map(([a, b], n) => {
      const e = kw.slice(a, b).reduce((s, x) => s + x, 0) / 60, before = meter; meter = +(meter + e).toFixed(1);
      return [n + 1, 480, hm(a), hm(b), before.toFixed(1), meter.toFixed(1)].join(",");
    })).join("\n");
    return { series, log };
  };
  const OPT = { rated: 550, capacity: 0.5, vnom: 415, dayOffset: 0 };
  const run = (f, opt, when) => { const ps = E.parseSeries(f.series, { nameplate: 550, now: when || now }), log = E.parseHeatLog(f.log); return E.dataChecks(ps, log, Object.assign({}, OPT, opt || {})); };
  const st = (R, n) => R.checks[n - 1].status, msg = (R, n) => R.checks[n - 1].messages.join(" | ");
  const show = R => R.checks.filter(c => c.status !== "PASS").map(c => c.n + " " + c.messages.join(" | ")).join(" || ");
  // (a) clean
  const clean = make(), A = run(clean);
  ok(A.verdict === "PASS" && A.checks.length === 9 && A.checks.every(c => c.status === "PASS"), "(a) clean synthetic set passes all 9 checks: " + show(A));
  ok(A.heats.length === 6 && A.heats.every(h => h.status === "PASS" && Math.abs(h.diffPct) < 0.1) && Math.abs(A.medianRatio - 1) < 0.001, "(a) per-heat table and median ratio " + A.medianRatio);
  ok(A.checks.every(c => c.messages.length && c.messages.every(m => /\d/.test(m))), "every message states a number");
  const before = JSON.stringify(E.parseHeatLog(clean.log).rows), psA = E.parseSeries(clean.series, { now }), lgA = E.parseHeatLog(clean.log), sum = Array.from(psA.p).join();
  E.dataChecks(psA, lgA, OPT);
  ok(Array.from(psA.p).join() === sum && JSON.stringify(lgA.rows) === before, "checks do not edit the data");
  // (b) analyzer 1.5x panel
  const B = run(make({ scale: 1.5 }));
  ok(B.verdict === "FAIL" && st(B, 1) === "FAIL" && st(B, 2) === "FAIL", "(b) 1.5x analyzer fails checks 1 and 2: " + show(B));
  // the best-fit shift trims the ratio from 1.5 to about 1.31 by moving 5 of 40 minutes into idle; it must still fail
  ok(/FAIL: systematic scale or wiring-point difference; check CT ratio, probe range and auxiliary loads on the measured feeder/.test(msg(B, 1)) && Math.abs(B.medianRatio0 - 1.5) < 0.01 && B.heats.every(h => h.status === "FAIL"), "(b) systematic ratio flagged " + B.medianRatio0);
  // (c) constant phase split
  const C = run(make({ constant: true }));
  ok(st(C, 6) === "WARN" && /unnaturally constant split/.test(msg(C, 6)) && C.verdict === "WARN", "(c) constant split warns check 6: " + show(C));
  // (d) future timestamps
  const D = run(clean, null, new Date(2026, 0, 1));
  ok(D.verdict === "FAIL" && st(D, 7) === "FAIL" && /later than the current time/.test(msg(D, 7)), "(d) future timestamps fail check 7: " + show(D));
  // individual triggers
  const edit = (text, row, col, val) => text.split("\n").map((l, i) => { if (i !== row) return l; const c = l.split(","); c[col] = val; return c.join(","); }).join("\n");
  const ser = f => ({ series: f(clean.series), log: clean.log }), lg = (r, c, v) => ({ series: clean.series, log: edit(clean.log, r, c, v) });
  ok(st(run(ser(s => edit(s, 20, 1, "300"))), 3) === "WARN", "one bad phase sum warns check 3");
  ok(st(run(ser(s => edit(s, 20, 5, "100"))), 4) === "WARN", "kVA below kW warns check 4");
  ok(st(run(ser(s => edit(s, 20, 6, "1.3"))), 4) === "WARN", "PF above 1 warns check 4");
  ok(st(run(clean, { rated: 400 }), 5) === "FAIL", "peak above rated x 1.05 fails check 5");
  ok(st(run(clean, { vnom: 480 }), 5) === "FAIL" && /phase-neutral/.test(msg(run(clean, { vnom: 720 }), 5)), "voltage outside 10% and phase-neutral hint");
  ok(st(run(clean, { dayOffset: 1 }), 7) === "FAIL", "heats outside the series fail check 7");
  ok(st(run(ser(s => s.split("\n").filter((l, i) => i !== 20).join("\n"))), 7) === "WARN", "a missing minute inside a heat warns check 7");
  const first = clean.log.split("\n")[2].split(",");
  ok(st(run(lg(2, 4, (+first[4] + 5).toFixed(1))), 8) === "WARN", "panel chain gap warns check 8");
  ok(st(run(lg(2, 4, (+first[4] - 5).toFixed(1))), 8) === "FAIL", "panel chain running backwards fails check 8");
  ok(st(run(clean, { capacity: 0.45 }), 8) === "WARN" && st(run(clean, { capacity: 0.3 }), 8) === "FAIL", "charge weight vs capacity");
  ok(st(run(clean, { rated: 90 }), 9) === "WARN" && /never drops/.test(msg(run(clean, { rated: 90 }), 9)), "gaps that never drop warn check 9");
  const plain = run({ series: "timestamp,kw\n" + clean.series.split("\n").slice(1).map(l => { const c = l.split(","); return c[0] + "," + c[4]; }).join("\n"), log: clean.log });
  ok(plain.verdict === "WARN" && [3, 4, 5, 6].every(n => st(plain, n) === "WARN") && /not checked/.test(msg(plain, 3)), "kW-only file: unavailable checks warn, no fail");
  ok(!E.hasPanelReadings(E.parseHeatLog("heat,weight_kg,start,tap,kwh\n1,480,06:10,06:50,300")) && E.hasPanelReadings(E.parseHeatLog(clean.log)), "checks apply only with panel readings");
  // report text
  const txt = E.checksReportText(B, "2026-01-05");
  ok(/Overall verdict: FAIL/.test(txt) && /\[FAIL\] 1\./.test(txt) && /Median series\/panel ratio: before any shift 1\.500, after common shift \d\.\d{3}, after per-heat fit \d\.\d{3}/.test(txt) && /Common shift: [+-]?\d min/.test(txt) && /shift min +jitter/.test(txt) && !/<[a-z]/i.test(txt), "plain-text report");
  // UNVERIFIED mark lives inside the hashed payload; unmarked payloads are unchanged
  const h = { id: "H01", start: 1, end: 3, tonnes: 0.5, kw: [1, 2] }, plainPl = E.payload(h, E.ZERO), marked = E.payload(Object.assign({ status: "UNVERIFIED" }, h), E.ZERO);
  ok(plainPl === '{"id":"H01","start":1,"end":3,"tonnes":0.5,"kw":[1.0,2.0],"prev":"' + E.ZERO + '"}', "payload without status is unchanged");
  const psB = E.parseSeries(clean.series, { now }), sr = E.seriesReceipts(psB.p, [{ id: "H01", start: 10, end: 50, s: 10, e: 50, tonnes: 0.48, status: "UNVERIFIED" }], 0.71);
  const anchor = sr.chain[0].hash, det = E.verifyChainDetail(sr.chain, anchor);
  ok(JSON.parse(marked).status === "UNVERIFIED" && JSON.parse(sr.chain[0].payload).status === "UNVERIFIED" && det.ok && det.heats[0].status === "UNVERIFIED", "UNVERIFIED carried in chain and verifies");
  const stripped = [{ payload: sr.chain[0].payload.replace(',"status":"UNVERIFIED"', ""), hash: sr.chain[0].hash }];
  ok(!E.verifyChainDetail(stripped, anchor).ok, "removing the UNVERIFIED mark breaks verification");
  console.log("data checks verdicts: clean " + A.verdict + ", 1.5x " + B.verdict + ", constant split " + C.verdict + ", future " + D.verdict);
  // ---- one common shift for the run plus +/-2 min per heat. 45-minute synthetic heats unless stated. ----
  const moveTimes = (log, ds) => log.split("\n").map((l, i) => { if (!i) return l; const c = l.split(",");
    [2, 3].forEach(k => { const [h, m] = c[k].split(":").map(Number), t = h * 60 + m + ds[i - 1]; c[k] = String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }); return c.join(","); }).join("\n");
  const f45 = make({ len: 45 }), six = d => [d, d, d, d, d, d];
  const moved = (ds, f) => { f = f || f45; return run({ series: f.series, log: moveTimes(f.log, ds) }); };
  const K = moved(six(0));
  ok(K.verdict === "PASS" && K.commonShift === 0 && K.heats.every(h => h.shift === 0 && h.jitter === 0), "clean passes: " + show(K));
  [4, -4].forEach(s => { const R = moved(six(s));
    ok(R.commonShift === -s && R.heats.every(h => h.status === "PASS" && h.jitter === 0) && st(R, 1) === "WARN" && R.verdict === "WARN" && /clock offset: common shift/.test(msg(R, 1)) && R.medianRatio0 > 0.9 && Math.abs(R.medianRatio - 1) < 0.001, "common " + s + " min: heats pass, offset warns: " + show(R)); });
  const three = moved(six(3));
  ok(three.verdict === "PASS" && three.commonShift === -3, "common shift of exactly 3 does not warn");
  const draws = (k, seed) => { const r = E.makeRng(seed); return Array.from({ length: 6 }, () => r.int(-k, k + 1)); };
  let notPass = 0; for (let s = 1; s <= 100; s++) { const R = moved(draws(2, s)); if (R.verdict !== "PASS" || R.heats.some(h => Math.abs(h.jitter) > 2)) notPass++; }
  ok(notPass === 0, "random per-heat shifts up to 2 min pass in 100 of 100 draws, not passing: " + notPass);
  // CHANGED EXPECTATION: with the shift taken from edges, alternating +/- shifts have a median edge offset of 0 and the +/-2 min
  // jitter leaves at most 2 min (4.4% of 45 min) per heat, so this draw now passes. The earlier energy fit warned on it.
  const W = moved([4, -4, 3, -4, 4, -3]);
  ok(W.commonShift === 0 && W.verdict === "PASS" && W.heats.every(h => Math.abs(h.jitter) <= 2 && Math.abs(h.diffPct) < 6), "alternating shifts up to 4 min are absorbed: " + show(W));
  const tally = { PASS: 0, WARN: 0, FAIL: 0 }; for (let s = 1; s <= 100; s++) tally[st(moved(draws(4, s)), 1)]++;
  ok(tally.PASS > 0 && tally.WARN + tally.FAIL > 0, "random draws up to 4 min are not all caught: " + JSON.stringify(tally));
  [1.18, 1.5].forEach(k => { const R = run(make({ scale: k, len: 45 }));
    ok(R.verdict === "FAIL" && st(R, 1) === "FAIL" && /systematic scale or wiring-point difference/.test(msg(R, 1)) && !/reads high/.test(msg(R, 1)), k + "x fails: " + show(R)); });
  ok(st(run(make({ scale: 1.18 })), 1) === "FAIL" && st(run(make({ scale: 0.85 })), 1) === "FAIL", "1.18x also fails on 40-min heats; under-reading fails");
  // a pure clock offset on short heats lowers the ratio before the fit; it must warn for the clock and not fail for scale
  [30, 35].forEach(len => [4, -4].forEach(s => { const R = moved(six(s), make({ len }));
    ok(R.medianRatio0 < 0.9 && Math.abs(R.medianRatioCommon - 1) < 0.001 && st(R, 1) === "WARN" && R.verdict === "WARN" && /clock offset/.test(msg(R, 1)) && !/systematic scale/.test(msg(R, 1)), len + "-min heats, offset " + s + " min: " + show(R)); }));
  [30, 35, 45].forEach(len => [0.8, 1.18, 1.5].forEach(k => { const R = run(make({ scale: k, len }));
    ok(R.verdict === "FAIL" && st(R, 1) === "FAIL" && /systematic scale or wiring-point difference/.test(msg(R, 1)), k + "x on " + len + "-min heats fails on scale: " + show(R)); }));
  ok(/range 0\.9-1\.1/.test(msg(run(make({ scale: 0.8 })), 1)) && /upper limit 1\.1/.test(msg(run(make({ scale: 1.18 })), 1)), "each limit names itself");
  // ---- common shift from power on/off edges: independent of the analyzer's scale ----
  [0.5, 1, 1.18, 1.5].forEach(k => [4, -4].forEach(s => { const R = moved(six(s), make({ len: 30, scale: k }));
    ok(R.commonShift === -s && R.edgeCount >= 10 && Math.abs(R.medianRatioCommon - k) < 0.001, "edges give the shift at " + k + "x, offset " + s + ": " + R.commonShift + " from " + R.edgeCount); }));
  // the case that fooled the energy fit: 1.18x with the log 4 minutes off
  [30, 45].forEach(len => [4, -4].forEach(s => { const R = moved(six(s), make({ len, scale: 1.18 }));
    ok(R.verdict === "FAIL" && st(R, 2) === "FAIL" && R.panelTotal.status === "FAIL" && st(R, 1) !== "PASS", "1.18x, " + len + "-min heats, offset " + s + " fails overall: " + show(R)); }));
  const oneHeat = f45.log.split("\n").slice(0, 2).join("\n");
  const clamp = run({ series: f45.series, log: moveTimes(oneHeat, [7]) });
  ok(clamp.commonShift === -5 && /clamped from -7/.test(msg(clamp, 1)) && st(clamp, 1) !== "PASS", "edge offset beyond 5 is clamped and reported: " + msg(clamp, 1));
  const noEdge = run({ series: f45.series.split("\n").filter((l, i) => i === 0 || (i > 10 && i <= 55)).join("\n"), log: oneHeat });
  ok(noEdge.edgeCount === 0 && noEdge.commonShift === 0 && /no power on\/off edge/.test(msg(noEdge, 1)), "no visible edge: warned, shift 0: " + msg(noEdge, 1));
  // ---- panel total over the run (check 2): no shift, scale-invariant to heat boundaries ----
  [30, 35, 45].forEach(len => {
    const pt = (k, s) => moved(six(s || 0), make({ len, scale: k }));
    const good = pt(1), off = pt(1, 4), offN = pt(1, -4);
    ok(good.panelTotal.status === "PASS" && Math.abs(good.panelTotal.ratio - 1) < 0.01 && good.verdict === "PASS", len + "-min clean: panel total passes " + good.panelTotal.ratio);
    ok(off.panelTotal.status === "PASS" && offN.panelTotal.status === "PASS" && st(off, 2) === "PASS", len + "-min clean with 4-min offset: panel total still passes " + off.panelTotal.ratio);
    [0.85, 1.5].forEach(k => ok(pt(k).panelTotal.status === "FAIL" && pt(k).verdict === "FAIL" && st(pt(k), 2) === "FAIL", len + "-min " + k + "x: panel total fails " + pt(k).panelTotal.ratio)); });
  const seven = run(make({ scale: 1.07 }));
  ok(st(seven, 1) === "PASS" && seven.panelTotal.status === "WARN" && st(seven, 2) === "WARN", "panel total runs when check 1 passes: " + show(seven));
  const P = K.panelTotal;
  ok(P.analyzer > 0 && P.panel > 0 && Math.abs(P.hours - (6 * 45 + 5 * 10) / 60) < 1e-9 && new RegExp("analyzer " + P.analyzer.toFixed(1) + " kWh vs panel " + P.panel.toFixed(1) + " kWh .*\\(5\\.33 h, no shift\\), ratio 1\\.00").test(msg(K, 2)), "totals, span and ratio reported: " + msg(K, 2));
  const gappy = run({ series: f45.series, log: f45.log.split("\n").map((l, i) => { if (i !== 3) return l; const c = l.split(","); c[4] = (+c[4] + 5).toFixed(1); c[5] = (+c[5] + 5).toFixed(1); return c.join(","); }).join("\n") });
  ok(gappy.panelTotal.status === "NOT RUN" && /panel chain has gaps/.test(msg(gappy, 2)) && /inter-heat/.test(msg(gappy, 2)), "gappy chain: not run, window total still applies: " + msg(gappy, 2));
  // CHANGED EXPECTATION: 1.13x with a 4-min offset used to only warn; the 1.1 limit after the edge shift now fails it
  [30, 35, 45].forEach(len => [4, -4].forEach(s => { const mild = moved(six(s), make({ len, scale: 1.13 }));
    ok(mild.verdict === "FAIL" && st(mild, 1) === "FAIL" && /after the common shift 1\.130, range 0\.9-1\.1/.test(msg(mild, 1)), "1.13x, " + len + "-min heats, offset " + s + " fails: " + show(mild)); }));
  ok(E.withBom("a,b", true) === "\ufeffa,b" && E.withBom("a,b", false) === "a,b" && E.parseHeatLog(E.withBom("heat,wt,start,tap,kwh\n1,500,06:00,07:00,300", true)).rows.length === 1, "byte-order mark helper; a marked CSV still imports");
  // ---- single bad heats warn; 25% or more fail the run ----
  const panelScale = (log, factors) => { let meter = null; return log.split("\n").map((l, i) => { if (!i) return l; const c = l.split(","), d = (c[5] - c[4]) * (factors[i - 1] || 1);
    if (meter == null) meter = +c[4]; c[4] = meter.toFixed(1); meter += d; c[5] = meter.toFixed(1); return c.join(","); }).join("\n"); };
  const badHeats = factors => run({ series: f45.series, log: panelScale(f45.log, factors) });
  const ten = k => run({ series: f45.series, log: panelScale(f45.log, six(1 / k)) }).panelTotal.status; // panel chain scaled, so the total ratio is k
  ok(ten(1.05) === "PASS" && ten(1.08) === "WARN" && ten(1.11) === "FAIL" && ten(0.89) === "FAIL" && ten(0.92) === "WARN", "panel total: WARN above 6%, FAIL above 10%");
  const one = badHeats([1, 1, 1.3, 1, 1, 1]), two = badHeats([1, 1.3, 1.3, 1, 1, 1]);
  ok(one.heats[2].status === "FAIL" && one.heats.filter(h => h.status === "FAIL").length === 1 && st(one, 1) === "WARN" && one.verdict === "WARN", "1 of 6 heats FAIL: table FAIL, run WARN: " + show(one));
  ok(two.heats.filter(h => h.status === "FAIL").length === 2 && st(two, 1) === "FAIL" && two.verdict === "FAIL", "2 of 6 heats FAIL: run FAIL: " + show(two));
  const four = run({ series: f45.series, log: panelScale(f45.log, [1.3, 1, 1, 1]).split("\n").slice(0, 5).join("\n") });
  ok(four.heats.length === 4 && st(four, 1) === "FAIL", "exactly 25% (1 of 4) fails: " + show(four));
  const runs = { PASS: 0, WARN: 0, FAIL: 0 }; for (let s = 1; s <= 100; s++) runs[moved(draws(4, s)).verdict]++;
  ok(runs.FAIL === 0 && runs.PASS + runs.WARN === 100, "100 random draws up to 4 min never fail: " + JSON.stringify(runs));
  console.log("run verdicts, 100 random draws up to 4 min on 45-min heats: " + JSON.stringify(runs));
  // ---- coverage (check 7) uses the fitted window ----
  const cut = (f, n) => f.series.split("\n").filter((l, i) => i === 0 || i > n).join("\n"); // drop the first n minutes
  const edgeRun = n => run({ series: cut(f45, n), log: moveTimes(f45.log, six(-4)) });
  const edge = edgeRun(8); // heat 1 now starts 2 min into the series; logged 4 min early it is "outside" before the shift
  ok(edge.commonShift === 4 && st(edge, 7) === "PASS" && edge.heats[0].status === "PASS", "heat at the series edge is not failed for the shift: " + show(edge));
  ok(st(edge, 2) === "WARN" && /left out of the panel sum/.test(msg(edge, 2)), "check 2 still uses unshifted times");
  ok(st(edgeRun(20), 7) === "FAIL", "a heat that stays outside after any shift still fails");
  // ---- date and grade inside the hashed payload ----
  { const oldChain = E.buildChain([{ id: "H01", start: 1, end: 3, tonnes: 0.5, kw: [1, 2] }, { id: "H02", start: 4, end: 6, tonnes: 0.5, kw: [3, 4] }]);
    ok(oldChain[0].payload === '{"id":"H01","start":1,"end":3,"tonnes":0.5,"kw":[1.0,2.0],"prev":"' + E.ZERO + '"}', "old-format payload is byte for byte unchanged");
    // written out literally, as an earlier release exported it (factor and inputs, no date or grade)
    const lit = '{"id":"H01","start":1,"end":3,"tonnes":0.5,"kw":[1.0,2.0],"ef":0.71,"ef_label":"x","unc":{"meter_pct":1,"ct_pct":1,"boundary_min":2,"weight_kg":5},"prev":"' + E.ZERO + '"}';
    const litD = E.verifyChainDetail([{ payload: lit, hash: E.sha256(lit) }], E.sha256(lit));
    ok(E.verifyChainDetail(oldChain, oldChain[1].hash).ok && litD.ok && litD.heats[0].date === null && litD.heats[0].grade === null, "old-format chains verify, no date or grade");
    const unc = { meter_pct: 1, ct_pct: 1, boundary_min: 2, weight_kg: 5 }, psD = E.parseSeries(clean.series, { now }), mk = g => E.seriesReceipts(psD.p, [{ id: "H01", start: 10, end: 50, s: 10, e: 50, tonnes: 0.48, date: "2026-01-05", grade: g }, { id: "H02", start: 60, end: 100, s: 60, e: 100, tonnes: 0.48 }], 0.71, { efLabel: "x", unc });
    const nw = mk('SG "500"').chain, head = nw[1].hash, d = E.verifyChainDetail(nw, head), p0 = JSON.parse(nw[0].payload);
    ok(d.ok && p0.date === "2026-01-05" && p0.grade === 'SG "500"' && d.heats[0].date === "2026-01-05" && d.heats[0].grade === 'SG "500"', "new-format chain verifies and reports date and grade");
    ok(!("date" in JSON.parse(nw[1].payload)) && !("grade" in JSON.parse(nw[1].payload)), "fields are left out when absent");
    const edited = [{ payload: nw[0].payload.replace("500", "600"), hash: nw[0].hash }, nw[1]], de = E.verifyChainDetail(edited, head);
    ok(!de.ok && !de.heats[0].ok && de.heats[1].ok && /heat 1 payload altered/.test(de.verdict), "editing the grade fails verification");
    ok(!E.verifyChainDetail([{ payload: nw[0].payload.replace("2026-01-05", "2026-01-06"), hash: nw[0].hash }, nw[1]], head).ok, "editing the date fails verification");
    ok(mk("other").chain[1].hash !== head && E.verifyChainDetail(E.rechainFrom(nw, 0, () => {}), head).ok, "grade changes the hash; rechain keeps the fields"); }
  console.log("common shift: clean " + K.verdict + ", all +4 " + moved(six(4)).verdict + ", alternating up to 4 " + W.verdict + ", 100 random draws up to 4 " + JSON.stringify(tally) + ", edge heat check 7 " + st(edge, 7));
  // ---- uncertainty ----
  const unc = { meter_pct: 1, ct_pct: 1, boundary_min: 2, weight_kg: 5 };
  const u = E.uncertainty({ kwh: 300, tonnes: 0.5, startKw: 400, endKw: 500 }, unc, 0.71);
  const rel = Math.sqrt(0.01 ** 2 + 0.01 ** 2 + (15 / 300) ** 2), relT = Math.sqrt(rel ** 2 + 0.01 ** 2);
  ok(Math.abs(u.boundaryKwh - 15) < 1e-9 && Math.abs(u.kwh - 300 * rel) < 1e-9 && Math.abs(u.kwh_per_t - 600 * relT) < 1e-9 && Math.abs(u.kgco2e_per_t - 600 * 0.71 * relT) < 1e-9, "quadrature by hand " + JSON.stringify(u));
  ok(E.uncertainty({ kwh: 300, tonnes: 0.5, startKw: 400, endKw: 500 }, { meter_pct: 0, ct_pct: 0, boundary_min: 0, weight_kg: 0 }, 0.71).kwh_per_t === 0, "zero inputs give zero");
  const good = { ef: 0.71, efLabel: E.CEA_EF.label, unc };
  ok(E.CEA_EF.ef === 0.71 && /provisional/.test(E.CEA_EF.label) && E.checkSettings(good) === "", "CEA default is labelled provisional");
  ok(/source label/.test(E.checkSettings(Object.assign({}, good, { efLabel: "  " }))) && /above 0/.test(E.checkSettings(Object.assign({}, good, { ef: NaN }))) && /meter accuracy/.test(E.checkSettings(Object.assign({}, good, { unc: Object.assign({}, unc, { meter_pct: NaN }) }))) && /charge-weight/.test(E.checkSettings(Object.assign({}, good, { unc: Object.assign({}, unc, { weight_kg: -1 }) }))), "unusable settings are refused");
  // factor, label and inputs are inside the hashed payload
  const base = { id: "H01", start: 10, end: 50, s: 10, e: 50, tonnes: 0.48 };
  const issue = (ef, label, up) => E.seriesReceipts(psB.p, [base], ef, { efLabel: label, unc: Object.assign({}, unc, up) });
  const r0 = issue(0.71, E.CEA_EF.label), p0 = JSON.parse(r0.chain[0].payload), h0 = r0.chain[0].hash;
  ok(p0.ef === 0.71 && p0.ef_label === E.CEA_EF.label && JSON.stringify(p0.unc) === JSON.stringify(unc) && r0.rows[0].unc.kwh > 0, "payload records factor, label, inputs");
  ok([issue(0.72, E.CEA_EF.label), issue(0.71, "other source"), issue(0.71, E.CEA_EF.label, { meter_pct: 0.5 }), issue(0.71, E.CEA_EF.label, { ct_pct: 2 }), issue(0.71, E.CEA_EF.label, { boundary_min: 3 }), issue(0.71, E.CEA_EF.label, { weight_kg: 6 })].every(r => r.chain[0].hash !== h0), "changing any of them changes the hash");
  const dv = E.verifyChainDetail(r0.chain, h0);
  ok(dv.ok && dv.heats[0].ef === 0.71 && dv.heats[0].efLabel === E.CEA_EF.label && dv.heats[0].unc.weight_kg === 5, "verifier reports them");
  ok(E.verifyChainDetail(E.rechainFrom(r0.chain, 0, () => {}), h0).ok, "rechain keeps the new fields byte for byte");
  ok(E.verifyChainDetail(sr.chain, anchor).heats[0].unc === null && sr.rows[0].unc === undefined, "chains without settings are as before");
  const lg0 = E.parseHeatLog("heat,wt,start,tap,kwh\n1,500,06:00,07:00,300"), repU = E.reportHtml({ date: "2026-01-02", source: "invented", ef: 0.5, efSource: "my <source>", efCustom: true, unc, stats: E.logStats(lg0.rows, 0.5),
    rows: lg0.rows.map(r => Object.assign({ hash: "a", unc: E.uncertainty({ kwh: 300, tonnes: 0.5, startKw: 300, endKw: 300 }, unc, 0.5) }, r)), seriesRows: r0.rows, anchor: "f".repeat(64) });
  ok(/300 ± 10\.9/.test(repU) && /600 ± 22.5/.test(repU) && /300 ± 11\.3/.test(repU) && /my &lt;source&gt;/.test(repU) && /user-entered and was not checked/.test(repU) && /Meter-series receipts/.test(repU) && /systematic errors/.test(repU), "report shows uncertainty");
  // ---- product footprint export ----
  const row = { id: "H01", heatNo: "=1+1", date: E.dayDate("2026-01-05", 1500), grade: 'SG, "x"', tonnes: 0.48, kwh: 300, perT: 625, kgPerT: 443.75, u: E.uncertainty({ kwh: 300, tonnes: 0.48, startKw: 400, endKw: 500 }, unc, 0.71), unverified: true, hash: "a".repeat(64) };
  const fin = { method: "meter series", verdict: "FAIL", ef: 0.71, efLabel: E.CEA_EF.label, unc, head: "b".repeat(64), rows: [row] }, F = E.footprint(fin), lines = F.csv.trim().split("\r\n"), J = JSON.parse(F.json);
  ok(lines.length === 3 && lines[0] === "Electricity-based footprint (grid). Not a CBAM declaration." && J.header === lines[0], "header line in both formats");
  ok(["heat_id", "date", "grade", "charge_weight_kg", "kwh", "kwh_per_t", "emission_factor_tco2_per_mwh", "emission_factor_label", "kgco2e_per_t", "kwh_uncertainty", "boundary_error_min", "unverified", "data_check_verdict", "method", "receipt_hash", "chain_head_hash"].every(k => lines[1].split(",").includes(k) && k in J.heats[0]), "columns");
  ok(J.heats[0].date === "2026-01-06" && J.heats[0].charge_weight_kg === 480 && J.heats[0].unverified === true && J.method === "meter series" && J.data_check_verdict === "FAIL" && J.chain_head_hash === fin.head, "values");
  ok(lines[2].includes(",'=1+1,") && lines[2].includes('"SG, ""x"""') && lines[2].includes(",UNVERIFIED,FAIL,meter series," + "a".repeat(64)), "CSV quoting, formula guard, UNVERIFIED flag: " + lines[2]);
  ok(JSON.parse(E.footprint(Object.assign({}, fin, { rows: [Object.assign({}, row, { unverified: false })] })).json).heats[0].unverified === false && E.dayDate("", 10) === "", "no flag when verified; no invented date");
  const repF = E.reportHtml({ date: "2026-01-02", source: "invented", ef: 0.71, efSource: "x", stats: E.logStats(lg0.rows, 0.71), rows: lg0.rows.map(r => Object.assign({ hash: "a" }, r)), anchor: "f".repeat(64), footprints: [Object.assign({ method: "meter series" }, F)] });
  ok(/Product footprint export: CSV, meter series/.test(repF) && /Product footprint export: JSON/.test(repF) && /Not a CBAM declaration/.test(repF) && decodeURIComponent(/data-t="([^"]*)"/.exec(repF)[1]) === F.csv, "report carries the export");
  ok(!/(src|href)\s*=|@import|url\(|<link|<script/i.test(repF), "report with export still loads nothing external");
  ok(E.parseSeries(clean.series, { now }).startAbs === Date.UTC(2026, 0, 5, 6, 0) / 60000, "series keeps its first date");
}
// ---- 500 kg preset (SYNTHETIC): Python vs JavaScript parity on inputs exported by heatledger_500kg.py ----
{
  const f5 = require("./fixtures500.json"), D = require("./data500.js"), P = E.PRESET_500;
  const same = c => Object.keys(c).every(k => P[k] === c[k]);
  ok(same(f5.constants) && same(D.constants) && Object.keys(f5.constants).length === 19, "preset constants match Python: " + JSON.stringify(Object.keys(f5.constants).filter(k => P[k] !== f5.constants[k])));
  ok(P.hold_kw === null && P.fixed === null, "no holding power or overhead is picked in the preset");
  ok(f5.days.length === 16 && new Set(f5.days.map(d => d.hold_kw + "/" + d.fixed)).size === 16, "one parity day per swept combination");
  f5.days.forEach((f, k) => {
    const cfg = Object.assign({}, P, { hold_kw: f.hold_kw, fixed: f.fixed }), heats = E.planDP(f.q, f.d, cfg);
    ok(f.q.length >= 12 && JSON.stringify(heats) === JSON.stringify(f.plan), "500 plan " + k + " " + JSON.stringify(heats) + " vs " + JSON.stringify(f.plan));
    const ev = E.evaluate(heats, f.q, f.d, f.noise, cfg), eb = E.evaluate(f.base, f.q, f.d, f.noise, cfg);
    ok(near(ev.kwh, f.plan_kwh, 1e-9) && near(ev.cost, f.plan_cost, 1e-9) && near(ev.late, f.plan_late, 1e-9) && near(ev.hold_h, f.plan_hold_h, 1e-9), "500 planned eval " + k);
    ok(near(eb.kwh, f.base_kwh, 1e-9) && near(eb.cost, f.base_cost, 1e-9) && near(eb.late, f.base_late, 1e-9) && near(eb.hold_h, f.base_hold_h, 1e-9), "500 baseline eval " + k);
  });
  for (let s = 1; s <= 200; s++) { const { q, d } = E.makeDay500(E.makeRng(s));
    if (!(q.length >= 12 && q.length <= 14 && q.every(x => x >= 0.465 && x <= 0.515) && d.every((x, i) => !i || x - d[i - 1] >= 45))) { ok(false, "500 demand out of range, seed " + s); break; } }
  // the published grid follows its own rule, and a second generator (JavaScript) agrees with it in size
  const cells = [].concat.apply([], D.grid);
  ok(cells.length === 16 && D.seeds === 7 && D.working_days === 78 && cells.every(c => c.pays === (c.save_mean > D.pays_above_kwh_t && c.save_min > 0 && !c.planner_later) && c.recommend === (c.pays ? "planner" : "receipt-only")), "grid recommendations follow the stated rule");
  const cfg = Object.assign({}, P, { hold_kw: 100, fixed: 40 }), js = E.summarize(E.study(45, 1, cfg, null, E.makeDay500), cfg), py = D.grid[1][2];
  ok(Math.abs(js.save_kwh_t - py.save_mean) < 0.2 * Math.abs(py.save_mean) + 2, "JS study of one cell is close to Python: " + js.save_kwh_t.toFixed(1) + " vs " + py.save_mean.toFixed(1));
  console.log("500 kg parity: 16 days; JS cell hold 100 / overhead 40 saves " + js.save_kwh_t.toFixed(1) + " kWh/t, Python 7-seed mean " + py.save_mean.toFixed(1) + "; paying cells " + cells.filter(c => c.pays).length + "/16");
}
// ---- 500 kg real-timing (SYNTHETIC): Python vs JavaScript parity on days exported by heatledger_500kg_real.py ----
{
  const f = require("./fixtures500real.json"), D = require("./data500real.js"), P = E.REAL500;
  ok(Object.keys(f.constants).length === 12 && [f.constants, D.constants].every(c => Object.keys(c).every(k => P[k] === c[k])), "real-timing constants match Python");
  let runs = 0, clamped = 0;
  f.days.forEach((x, i) => x.runs.forEach(r => { const o = E.realRun(x.day, r.max_hold, r.policy, r.turn, r.knows); runs++;
    ok(JSON.stringify(o.starts) === JSON.stringify(r.out.starts) && o.late === r.out.late && near(o.hold_min, r.out.hold_min, 1e-9) && near(o.late_min, r.out.late_min, 1e-9), "real-timing day " + i + " " + r.policy + " " + r.turn + " " + r.knows + " " + r.max_hold);
    if (i === f.days.length - 1) { ok(o.hold_min <= r.max_hold * 12 + 1e-9, "holding stays within the maximum, " + r.max_hold); if (near(o.hold_min, r.max_hold * 12, 1e-9)) clamped++; } }));
  ok(f.days.length === 7 && runs === 105 && clamped > 0, "parity covers " + runs + " runs, maximum holding binds on the wide-spacing day");
  const days = E.realDays(3, 300);
  ok(days.every(d => d.dur.length === 12 && d.dur.every(v => v >= 85 && v <= 110) && d.gap.every(v => v >= 15 && v <= 45) && d.q.every(v => v >= 0.465 && v <= 0.515) && d.due.every((v, k) => { const s = v - (k ? d.due[k - 1] : 0); return s >= 110 && s <= 130; })), "real-timing demand inside the stated ranges");
  const mean = days.reduce((a, d) => a + d.dur.reduce((x, y) => x + y, 0), 0) / (300 * 12);
  ok(Math.abs(mean - 94) < 1, "mean heat duration near 94: " + mean.toFixed(2));
  const cells = D.variants.reduce((a, v) => a.concat(...v.grid), []);
  ok(D.label === "SYNTHETIC; holding power unmeasured" && cells.length === 48 && D.seeds === 7 && D.working_days === 78 && cells.every(c => c.pays === (c.save_mean > D.pays_above_kwh_t && c.save_min > 0 && !c.planner_later)), "published cells follow the stated rule");
  // a second generator (JavaScript) lands close to every published cell
  const d78 = E.realDays(1, 78); let worst = 0;
  D.variants.forEach(v => v.grid.forEach(row => row.forEach(c => { const s = E.realStudy(d78, c.hold_kw, c.max_hold_min, v.turn, v.knows); worst = Math.max(worst, Math.abs(s.save - c.save_mean) - 0.1 * Math.abs(c.save_mean)); })));
  ok(worst < 1, "JS study close to Python in every cell, worst excess " + worst.toFixed(2));
  console.log("500 kg real-timing parity: " + runs + " runs; paying cells " + cells.filter(c => c.pays).length + "/48");
  const rep = E.reportHtml({ date: "2026-01-02", source: "invented", ef: 0.71, efSource: "x", stats: E.logStats(E.parseHeatLog("heat,wt,start,tap,kwh\n1,500,06:00,07:00,300").rows, 0.71), rows: [], anchor: "f".repeat(64) });
  ok(E.LOG_FIELDS.length === 3 && ["Power-on time", "Tap time", "Holding minutes"].every(n => rep.includes("<b>" + n + "</b>: ")), "pilot report says what the heat log should record");
}
// study smoke: planner should beat baseline on kWh/t
const cfg = E.BASE, sm = E.summarize(E.study(90, 1, cfg), cfg);
console.log("JS study (own RNG): save kWh/t", sm.save_kwh_t.toFixed(1), "hold b/p", sm.b.hold_h_day.toFixed(1), sm.p.hold_h_day.toFixed(1), "late b/p", sm.b.late_min_day.toFixed(1), sm.p.late_min_day.toFixed(1));
ok(sm.save_kwh_t > 5 && sm.save_kwh_t < 25, "study saving in plausible range");
// ---- anchor log: found / not found / unreadable ----
async function anchorTests() {
  const head = E.sha256("synthetic head"), other = E.sha256("another"), TAB = String.fromCharCode(9), NL = String.fromCharCode(10);
  const line = (t, h, n, l) => [t, h, n, l].join(TAB) + NL;
  const log = "# comment" + NL + line("2026-01-03T00:00:00Z", head, 4, "again") + line("2026-01-02T03:04:05Z", head, 4, "synthetic") + "garbage " + other + NL;
  const hit = E.findAnchor(log, " " + head.toUpperCase() + " ");
  ok(hit.status === "found" && hit.time === "2026-01-02T03:04:05Z" && hit.length === 4 && hit.label === "synthetic", "anchor found, earliest line");
  ok(E.findAnchor(log, other).status === "not_found", "anchor not found (a malformed line does not count)");
  ok(E.findAnchor(log, "abc").status === "invalid", "anchor input checked");
  let asked = "";
  const serve = text => async url => { asked = url; return { ok: true, status: 200, text: async () => text }; };
  ok((await E.lookupAnchor(head, serve(log))).status === "found" && asked === E.ANCHOR_LOG_URL && !asked.includes(head), "lookup found; the hash is not sent");
  ok((await E.lookupAnchor(other, serve(log))).status === "not_found", "lookup not found");
  ok((await E.lookupAnchor(head, async () => ({ ok: false, status: 404 }))).status === "unavailable", "missing log is not reported as not found");
  ok((await E.lookupAnchor(head, async () => { throw new Error("offline"); })).status === "unavailable", "offline is not reported as not found");
  const published = require("fs").readFileSync(require("path").join(__dirname, "..", "anchors", "anchors.log"), "utf8").split(NL).filter(l => l && l[0] !== "#");
  ok(E.parseAnchorLog(published.join(NL)).length === published.length, "every line of the published log parses");
  const rec = E.anchorRecord({ head, length: 4, issuedAt: "2026-01-02T03:04:05.000Z", efLabel: "x" });
  ok(JSON.stringify(Object.keys(rec)) === '["head_hash","chain_length","issued_at","heat_count","emission_factor_label"]' && rec.heat_count === 4, "anchor record fields");
}
anchorTests().then(() => {
  console.log(fail ? fail + " FAILED" : "ALL PASS");
  process.exit(fail ? 1 : 0);
});
