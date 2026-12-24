/* Plant A: one foundry, identity withheld. Loading and summarising the files in data/plant-a/ (never changed).
   The heat logs are plant-supplied and not independently audited; the analyzer file is a plant-supplied export, not independently audited. The plant
   states that its values must be divided by 1.5 (not independently checked). Every number here is computed from the files. */
(function (root) {
  "use strict";
  var BASE = "../data/plant-a/";
  var FILES = { heat1: "02_Heat_Log_27-29Nov2026.csv", heat2: "Heat_Log_29Nov-06Dec2026.csv", series: "03_Analyzer_CSV_Fluke435_27-29Nov2026_RAW.csv" };
  // heats with time-order problems in the plant's log: left out of duration and gap statistics only, kept in every energy total
  var ANOMALY = ["115", "116", "137", "151", "176", "190", "202"].map(function (n) { return "H-2411-" + n; });
  var SCALE_TEXT = "1/1.5";
  var SCALE_NOTE = "x0.6667 per the plant's note, not independently checked";
  var SOURCE_LINE = "Plant-supplied data. Not independently audited. See data/plant-a/README.md for known limitations.";
  var SOURCE = { log: "plant-supplied-log", series: "plant-export" }; // provenance keys in dashboard.js
  var HEAT_MAP = { heat: "Heat_No", weight: "Charge_Weight_kg", grade: "Grade", start: "Start_Time", tap: "Tap_Time", kwh: "Panel_kWh_Diff", meter_before: "Panel_kWh_Before", meter_after: "Panel_kWh_After", remarks: "Remarks", hold_min: "Wait_Hold_min" };
  var SERIES_MAP = { ts: "Timestamp", kw: "kW_Total", l1: "kW_L1", l2: "kW_L2", l3: "kW_L3", kva: "kVA_Total", pf: "PF_Total" };
  var PLANT = { rated: 550, capacity: 0.5, vnom: 415, firstDay: "2026-11-27" };

  function isAnomaly(id) { return ANOMALY.indexOf(String(id)) >= 0; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function mean(a) { return sum(a) / a.length; }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
  function parseHeat(E, text) { return E.parseHeatLog(text, { map: HEAT_MAP, weightUnit: "kg" }); }

  // Rows with times taken from the Date column (the engine's clock-only day counting cannot cope with the out-of-order rows).
  // start and tap are minutes from 00:00 on the first day of the window.
  function heatRows(E, text, logName) {
    var lines = String(text).split(/\r?\n/), head = lines[0].split(","), di = head.indexOf("Date"), epoch = Date.UTC(2026, 10, 27) / 60000;
    var si = head.indexOf("Start_Time"), ti = head.indexOf("Tap_Time");
    return parseHeat(E, text).rows.map(function (r) {
      var c = lines[r.line - 1].split(","), d = c[di].split("-"), day = Date.UTC(+d[2], +d[1] - 1, +d[0]) / 60000 - epoch;
      var hm = function (s) { var p = s.split(":"); return +p[0] * 60 + +p[1]; }, start = day + hm(c[si]), tap = day + hm(c[ti]); if (tap < start) tap += 1440;
      return { id: r.heat, log: logName, date: d[2] + "-" + d[1] + "-" + d[0], start: start, tap: tap, tonnes: r.tonnes, kwh: r.kwh, hold: r.hold, grade: r.grade, remarks: r.remarks, anomaly: isAnomaly(r.heat) };
    });
  }
  function totals(rows) { var k = sum(rows.map(function (r) { return r.kwh; })), t = sum(rows.map(function (r) { return r.tonnes; })); return { heats: rows.length, kwh: k, tonnes: t, kwh_t: k / t }; }

  // duration and gap statistics only: any heat marked as a time anomaly, and any gap touching one, is left out
  function timeStats(rows) {
    var dur = [], gap = [], long = [];
    rows.forEach(function (r, i) {
      if (!r.anomaly) dur.push(r.tap - r.start);
      var p = rows[i - 1];
      if (p && p.log === r.log && !p.anomaly && !r.anomaly) { gap.push(r.start - p.tap); if (r.start - p.tap > 240) long.push({ id: r.id, min: r.start - p.tap }); }
    });
    return { excluded: rows.filter(function (r) { return r.anomaly; }).map(function (r) { return r.id; }), durations: dur.length, durMean: mean(dur), durMedian: median(dur), durMin: Math.min.apply(null, dur), durMax: Math.max.apply(null, dur),
      gaps: gap.length, gapMean: mean(gap), gapMedian: median(gap), longGaps: long };
  }
  function holdStats(rows) {
    var h = rows.filter(function (r) { return typeof r.hold === "number"; }), over = h.filter(function (r) { return r.hold > 15; }), rest = h.filter(function (r) { return !(r.hold > 15); });
    return { total: sum(h.map(function (r) { return r.hold; })), mean: mean(h.map(function (r) { return r.hold; })), over15: over.map(function (r) { return r.id; }), over15KwhT: totals(over).kwh_t, restKwhT: totals(rest).kwh_t };
  }

  // the analyzer series with the plant's factor applied to a copy; the text and the parsed original are never changed
  function scaledSeries(E, text) {
    var raw = E.parseSeries(text, { nameplate: PLANT.rated, now: new Date(2030, 0, 1), map: SERIES_MAP, unit: "kw" });
    return { raw: raw, scaled: E.scaleSeries(raw, E.parseScale(SCALE_TEXT)) };
  }
  function analyse(E, texts) {
    var f = E.parseScale(SCALE_TEXT), a = heatRows(E, texts.heat1, "27-29 Nov"), b = heatRows(E, texts.heat2, "29 Nov-07 Dec"), both = a.concat(b);
    var s = scaledSeries(E, texts.series), ps = s.scaled, p = ps.p, t0 = ps.t0; // t0: minutes after 00:00 of the first day
    var idx = function (m) { return m - t0; }, kwhOf = function (i, j) { var x = 0; for (var k = i; k < j; k++) x += p[k]; return x / 60; };
    var rawKwh = sum(Array.from(s.raw.p)) / 60, panel = totals(a).kwh, full = a.filter(function (r) { return idx(r.tap) <= p.length && !r.anomaly; });
    var pct = full.map(function (r) { return 100 * (kwhOf(idx(r.start), idx(r.tap)) - r.kwh) / r.kwh; });
    var ratio = pct.map(function (x) { return (1 + x / 100) / f; }); // analyzer as recorded over panel, per full heat
    var between = []; for (var i = idx(a[0].start); i < idx(a[a.length - 1].tap); i++) if (!a.some(function (r) { return i >= idx(r.start) && i < idx(r.tap); })) between.push(p[i]);
    var peak = 0, amps = 0; ps.samples.forEach(function (x) { if (!x) return; peak = Math.max(peak, x.kw); var v = x.v.filter(isFinite); if (v.length && isFinite(x.kva)) amps = Math.max(amps, x.kva * 1000 / (Math.sqrt(3) * mean(v))); });
    var checks = E.dataChecks(ps, parseHeat(E, texts.heat1), { rated: PLANT.rated, capacity: PLANT.capacity, vnom: PLANT.vnom, dayOffset: 0 });
    return { factor: f, note: SCALE_NOTE, rows: both,
      log1: totals(a), log2: totals(b), all: totals(both), time: timeStats(both), hold1: holdStats(a), hold2: holdStats(b),
      series: { rows: p.length, rawKwh: rawKwh, correctedKwh: rawKwh * f, panelKwh: panel, diffPct: 100 * (rawKwh * f - panel) / panel, perHeat: { n: pct.length, mean: mean(pct), min: Math.min.apply(null, pct), max: Math.max.apply(null, pct), meanAbs: mean(pct.map(Math.abs)), rawRatioMin: Math.min.apply(null, ratio), rawRatioMax: Math.max.apply(null, ratio) },
        peakKw: peak, derivedAmps: amps, betweenKw: mean(between), correctedKwhT: rawKwh * f / totals(a).tonnes, gaps: s.raw.gaps.length, kvaBelowKw: s.raw.samples.filter(function (x) { return x && x.kva < x.kw; }).length },
      checks: checks };
  }

  var api = { BASE: BASE, FILES: FILES, ANOMALY: ANOMALY, SCALE_TEXT: SCALE_TEXT, SCALE_NOTE: SCALE_NOTE, SOURCE_LINE: SOURCE_LINE, SOURCE: SOURCE, HEAT_MAP: HEAT_MAP, SERIES_MAP: SERIES_MAP, PLANT: PLANT,
    isAnomaly: isAnomaly, parseHeat: parseHeat, heatRows: heatRows, totals: totals, timeStats: timeStats, holdStats: holdStats, scaledSeries: scaledSeries, analyse: analyse };
  if (typeof module === "object" && module.exports) module.exports = api; else root.HLPlant = api;
})(typeof self !== "undefined" ? self : this);
