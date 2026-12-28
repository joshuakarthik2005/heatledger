/* Dashboard: per-day kWh/t, holding hours and late pours, baseline vs plan, plus the last N receipts.
   Pure functions (no DOM), so Node can test them. Uses the engine as it is; nothing here changes engine behaviour.
   Definitions are the engine's: kWh/t = day kWh / day tonnes; holding hours = evaluate().hold_h;
   late pours = evaluate().late, the minutes the metal was ready after the first pour was due. */
(function (root) {
  "use strict";
  var MIN_DAYS = 5;
  var PROVENANCE = { "unset": "SOURCE NOT SET", "synthetic": "SYNTHETIC", "plant-reported": "PLANT-REPORTED (anonymised, unaudited)", "measured-plant": "plant meter (not independently audited)", "plant-export": "plant-supplied analyzer export (not independently audited)", "plant-supplied-log": "plant-supplied, not independently audited" };
  var COLORS = { baseline: "#f08a4b", plan: "#5fd3a6", actual: "#5fd3a6", text: "#f1efe8", muted: "#a9b8b0", card: "#1d2e27", grid: "#3a5247" };

  function labelFor(source) { return PROVENANCE[source] || "SOURCE NOT SET"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pad2(n) { return String(n).padStart(2, "0"); }

  // WCAG contrast ratio of two #rrggbb colours
  function luminance(hex) { var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  function stats(ev, tonnes) { return { kwh: ev.kwh, tonnes: tonnes, kwh_t: ev.kwh / tonnes, hold_h: ev.hold_h, late_min: ev.late, heats: ev.heats }; }

  // SYNTHETIC multi-day dataset from the engine's own study(): same generator, baseline, planner and evaluate as the other tabs.
  // The first day with seed 3 is the Studio's Receipts-tab day. study() skips every seventh calendar day, so more calendar days are asked for.
  function syntheticDataset(E, opts) {
    opts = opts || {}; var seed = opts.seed || 3, want = opts.days || 10, cfg = opts.cfg || E.BASE, cal = want;
    while (cal - Math.floor(cal / 7) < want) cal++;
    var raw = E.study(cal, seed, cfg), days = [], receipts = [];
    raw.forEach(function (o, i) {
      days.push({ n: i + 1, calendarDay: o.day, tonnes: o.t, base: stats(o.b, o.t), plan: stats(o.p, o.t) });
      o.p.recs.forEach(function (r, k) { receipts.push({ id: "D" + pad2(i + 1) + "-H" + pad2(k + 1), tonnes: r.tonnes, kwh: r.kwh }); });
    });
    return { source: "synthetic", name: "Synthetic multi-day demo (" + days.length + " working days, seed " + seed + ")", hasPlan: true, days: days, receipts: receipts,
      engineSavePct: E.summarize(raw, cfg).save_pct, raw: raw };
  }

  // rows: [{id, tonnes, kwh, start (absolute minutes), hold (minutes or null)}] from the Heat log or Meter series tab
  function fromRows(rows, source, name) {
    var byDay = {}, order = [];
    rows.forEach(function (r) { var d = Math.floor(r.start / 1440); if (!(d in byDay)) { byDay[d] = []; order.push(d); } byDay[d].push(r); });
    order.sort(function (a, b) { return a - b; });
    var days = order.map(function (d, i) {
      var rs = byDay[d], t = rs.reduce(function (a, r) { return a + r.tonnes; }, 0), k = rs.reduce(function (a, r) { return a + r.kwh; }, 0);
      var held = rs.filter(function (r) { return typeof r.hold === "number" && isFinite(r.hold); });
      return { n: i + 1, tonnes: t, actual: { kwh: k, tonnes: t, kwh_t: k / t, hold_h: held.length ? held.reduce(function (a, r) { return a + r.hold; }, 0) / 60 : null, late_min: null, heats: rs.length } };
    });
    return { source: source, name: name || "Your data", hasPlan: false, days: days, receipts: rows.map(function (r) { return { id: String(r.id), tonnes: r.tonnes, kwh: r.kwh, anomaly: !!r.anomaly }; }) };
  }

  function niceTicks(lo, hi) {
    if (!(hi > lo)) hi = lo + 1;
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / 4))), e = span / 4 / step; step *= e >= 5 ? 5 : e >= 2 ? 2 : 1;
    var t = [], v = Math.floor(lo / step) * step; for (; v < hi + step * 0.999; v += step) t.push(+v.toFixed(6)); return { ticks: t, lo: t[0], hi: t[t.length - 1] };
  }
  function fmt(v, dp) { return Number(v).toFixed(dp); }

  // spec: {id, title, unit, dp, label, zero, series: [{name, short, values, kind: "baseline"|"plan"|"actual"}]}
  function chartSvg(spec) {
    var W = 300, H = 224, L = 42, R = 10, extra = spec.note ? 14 : 0, T = 58 + extra, B = 34, n = spec.series[0].values.length, all = [];
    spec.series.forEach(function (s) { all = all.concat(s.values); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo) * 0.1 || 1;
    var ax = spec.zero ? niceTicks(0, hi * 1.08 || 1) : niceTicks(lo - pad, hi + pad);
    var X = function (i) { return L + (n === 1 ? 0.5 : i / (n - 1)) * (W - L - R); }, Y = function (v) { return T + (1 - (v - ax.lo) / (ax.hi - ax.lo)) * (H - T - B); };
    H += extra;
    var tid = spec.id + "-t", did = spec.id + "-d", out = [];
    var desc = spec.title + ", " + n + " days. " + spec.series.map(function (s) {
      var mn = Math.min.apply(null, s.values), mx = Math.max.apply(null, s.values), me = s.values.reduce(function (a, b) { return a + b; }, 0) / n;
      return s.name + ": from " + fmt(mn, spec.dp) + " to " + fmt(mx, spec.dp) + ", mean " + fmt(me, spec.dp) + " " + spec.unit + ".";
    }).join(" ") + " Source: " + spec.label + "." + (spec.note ? " " + spec.note + "." : "");
    out.push('<svg role="img" aria-labelledby="' + tid + " " + did + '" viewBox="0 0 ' + W + " " + H + '" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,Segoe UI,Roboto,sans-serif">');
    out.push('<title id="' + tid + '">' + esc(spec.title) + " (" + esc(spec.label) + ")</title><desc id=\"" + did + '">' + esc(desc) + "</desc>");
    out.push('<text x="' + L + '" y="15" font-size="12" font-weight="700" fill="' + COLORS.text + '">' + esc(spec.label) + "</text>");
    if (spec.note) out.push('<text x="4" y="29" font-size="10" fill="' + COLORS.text + '">' + esc(spec.note) + "</text>");
    // legend: line style and marker shape differ, so the series are not told apart by colour alone
    var lx = L;
    spec.series.forEach(function (s) {
      var dash = s.kind === "baseline" ? ' stroke-dasharray="6 4"' : "", col = COLORS[s.kind];
      out.push('<line x1="' + lx + '" y1="' + (36 + extra) + '" x2="' + (lx + 26) + '" y2="' + (36 + extra) + '" stroke="' + col + '" stroke-width="2.5"' + dash + "/>");
      out.push(s.kind === "baseline" ? '<rect x="' + (lx + 8) + '" y="' + (32 + extra) + '" width="8" height="8" fill="' + col + '"/>' : '<circle cx="' + (lx + 13) + '" cy="' + (36 + extra) + '" r="4.5" fill="' + col + '"/>');
      out.push('<text x="' + (lx + 32) + '" y="' + (40 + extra) + '" font-size="12" fill="' + COLORS.text + '">' + esc(s.short) + "</text>"); lx += 32 + s.short.length * 6.4 + 12;
    });
    ax.ticks.forEach(function (t) {
      out.push('<line x1="' + L + '" y1="' + Y(t).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(t).toFixed(1) + '" stroke="' + COLORS.grid + '" stroke-width="1"/>');
      out.push('<text x="' + (L - 6) + '" y="' + (Y(t) + 4).toFixed(1) + '" font-size="12" text-anchor="end" fill="' + COLORS.muted + '">' + fmt(t, spec.dp > 1 ? 1 : 0) + "</text>");
    });
    for (var i = 0; i < n; i++) if (n <= 12 || i % 2 === 0) out.push('<text x="' + X(i).toFixed(1) + '" y="' + (H - 16) + '" font-size="12" text-anchor="middle" fill="' + COLORS.muted + '">' + (i + 1) + "</text>");
    out.push('<text x="' + ((L + W - R) / 2) + '" y="' + (H - 3) + '" font-size="12" text-anchor="middle" fill="' + COLORS.muted + '">Day</text>');
    spec.series.forEach(function (s) {
      var col = COLORS[s.kind], pts = s.values.map(function (v, i) { return X(i).toFixed(1) + "," + Y(v).toFixed(1); }).join(" ");
      out.push('<polyline fill="none" stroke="' + col + '" stroke-width="2.5"' + (s.kind === "baseline" ? ' stroke-dasharray="6 4"' : "") + ' points="' + pts + '"/>');
      s.values.forEach(function (v, i) { var tp = ' data-tip="Day ' + (i + 1) + ", " + esc(s.short) + ": " + fmt(v, spec.dp) + " " + esc(spec.unit) + '" stroke="transparent" stroke-width="12"'; out.push(s.kind === "baseline" ? '<rect x="' + (X(i) - 3.5).toFixed(1) + '" y="' + (Y(v) - 3.5).toFixed(1) + '" width="7" height="7" fill="' + col + '"' + tp + "/>" : '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.5" fill="' + col + '"' + tp + "/>"); });
    });
    out.push("</svg>"); return out.join("");
  }

  function numbersTable(spec) {
    var h = '<table><caption class="sr">' + esc(spec.title) + " by day (" + esc(spec.label) + ')</caption><tr><th scope="col">Day</th>' + spec.series.map(function (s) { return '<th scope="col">' + esc(s.name) + "</th>"; }).join("") + "</tr>";
    spec.series[0].values.forEach(function (_, i) { h += '<tr><th scope="row">' + (i + 1) + "</th>" + spec.series.map(function (s) { return "<td>" + fmt(s.values[i], spec.dp) + "</td>"; }).join("") + "</tr>"; });
    return h + "</table>";
  }

  var DEFS = {
    kwh_t: { title: "kWh per tonne, per day", unit: "kWh/t", dp: 1, zero: false, def: "Day's kWh divided by the day's tonnes, as in the Receipts tab and engine.js. The axis does not start at zero." },
    hold_h: { title: "Holding hours, per day", unit: "h", dp: 2, zero: true, def: "Hours the metal was ready and waiting for its last pour, summed over the day's heats (engine evaluate hold_h)." },
    late_min: { title: "Late pours: minutes late, per day", unit: "min", dp: 0, zero: true, def: "Minutes the metal was ready after the first pour of its heat was due, summed over the day (engine evaluate late)." }
  };

  // opts: {n: receipts shown, default 10}
  function view(ds, opts) {
    opts = opts || {}; var N = opts.n === undefined || opts.n === "" || !isFinite(+opts.n) ? 10 : Math.max(1, Math.min(50, Math.floor(+opts.n))), label = labelFor(ds.source), nDays = ds.days.length;
    var note = ds.scaleNote || "";
    var v = { source: ds.source, label: label, scaleNote: note, sourceLine: ds.sourceLine || "", name: ds.name, nDays: nDays, enough: nDays >= MIN_DAYS, message: "", charts: [], saving: "", receiptsN: N, rows: [] };
    if (!v.enough) v.message = "Needs at least " + MIN_DAYS + " days of data; this dataset has " + nDays + ".";
    else {
      ["kwh_t", "hold_h", "late_min"].forEach(function (key) {
        var d = DEFS[key], chart = { key: key, title: d.title, label: label, shown: false, message: "", svg: "", table: "", caption: "" };
        var series = ds.hasPlan
          ? [{ name: "Baseline (operator habit, simulated)", short: "Baseline", kind: "baseline", values: ds.days.map(function (x) { return x.base[key]; }) }, { name: "Plan (planner model output)", short: "Plan", kind: "plan", values: ds.days.map(function (x) { return x.plan[key]; }) }]
          : [{ name: "Actual (from this data)", short: "Actual", kind: "actual", values: ds.days.map(function (x) { return x.actual[key]; }) }];
        if (series[0].values.some(function (x) { return x === null || x === undefined || !isFinite(x); })) {
          chart.message = key === "late_min" ? "Not available for this data: it has no pour times, so lateness cannot be computed." : "Not available for this data: it has no holding-minutes column.";
        } else {
          var spec = { id: "dash-" + key, title: d.title, unit: d.unit, dp: d.dp, zero: d.zero, label: label, series: series, note: note };
          chart.shown = true; chart.svg = chartSvg(spec); chart.table = numbersTable(spec);
          chart.caption = d.def + (ds.hasPlan ? " Baseline is the engine's simulated operator habit. Plan is the planner's model output on these same days, not a measured saving." : " This is a plain per-day figure from the data; there is no plan series because the data has no pour schedule.");
          if (note) chart.caption += " " + note + ".";
        }
        v.charts.push(chart);
      });
      if (ds.hasPlan && typeof ds.engineSavePct === "number") v.saving = "Engine's own figure for these " + nDays + " days: the plan uses " + ds.engineSavePct.toFixed(1) + "% less kWh/t than the simulated operator habit (summarize().save_pct; " + label + " model output, not a measured saving).";
    }
    var recs = ds.receipts.slice(-N); v.rows = recs.map(function (r) { return { id: r.id, tonnes: r.tonnes, kwh: r.kwh, kwh_t: r.kwh / r.tonnes, label: label, anomaly: !!r.anomaly }; });
    return v;
  }

  function receiptsHtml(v) {
    if (!v.rows.length) return '<p class="mut">No receipts in this dataset yet.</p>';
    return (v.sourceLine ? '<p class="note plantLine">' + esc(v.sourceLine) + "</p>" : "") + (v.scaleNote ? '<p class="note">' + esc(v.scaleNote) + "</p>" : "") + '<table><caption class="sr">Last ' + v.rows.length + " receipts" + (v.scaleNote ? ", " + esc(v.scaleNote) : "") + "</caption><tr><th scope=\"col\">Heat ID</th><th scope=\"col\">Tonnes</th><th scope=\"col\">kWh</th><th scope=\"col\">kWh/t</th><th scope=\"col\">Source</th></tr>" +
      v.rows.map(function (r) { return "<tr><td>" + esc(r.id) + (r.anomaly ? " (time anomaly)" : "") + "</td><td>" + r.tonnes.toFixed(2) + "</td><td>" + r.kwh.toFixed(1) + "</td><td>" + r.kwh_t.toFixed(1) + '</td><td class="srcl">' + esc(r.label) + "</td></tr>"; }).join("") + "</table>";
  }

  // Waterfall of the Plant A analyzer energy. Only numbers the engine's data check 2 already computed (E.dataChecks().window):
  // analyzer total, the panel-meter differences of the logged heats, and what is left (analyzer minus panel). Nothing is computed here
  // except where the bars sit. win: {analyzer, panel, remainder}; opts: {heats: number of logged heats in the panel sum}
  var WF_TITLE = "Where the analyzer kWh sit";
  function waterfall(win, opts) {
    if (!win || ![win.analyzer, win.panel, win.remainder].every(function (x) { return typeof x === "number" && isFinite(x); })) return null;
    opts = opts || {}; var n = opts.heats, label = labelFor("plant-export"), W = 300, H = 250, L = 12, R = 12, T = 30, B = 78, MINH = 6;
    var bars = [
      { key: "total", name: "Analyzer total", lines: ["Analyzer", "total"], from: 0, to: win.analyzer, kwh: win.analyzer, fill: "#a9b8b0" },
      { key: "inside", name: "Inside the logged heats" + (n ? " (" + n + " heats, panel meter differences)" : " (panel meter differences)"), lines: ["Logged heats", "(panel-meter", "sum)"], from: 0, to: win.panel, kwh: win.panel, fill: "#5fd3a6" },
      { key: "between", name: "Between heats (analyzer minus panel)", lines: ["Between heats", "(analyzer", "minus panel)"], from: win.panel, to: win.analyzer, kwh: win.remainder, fill: "#f08a4b" }
    ];
    var hi = Math.max.apply(null, bars.map(function (b) { return Math.max(b.from, b.to); })) * 1.08 || 1, lo = Math.min(0, Math.min.apply(null, bars.map(function (b) { return Math.min(b.from, b.to); }))) * 1.08;
    var Y = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); }, bw = 62, gap = (W - L - R - 3 * bw) / 2;
    var tid = "dash-wf-t", did = "dash-wf-d", out = [];
    var desc = WF_TITLE + ". Analyzer total " + fmt(win.analyzer, 1) + " kWh. Inside the logged heats " + fmt(win.panel, 1) + " kWh. Between heats, analyzer minus panel, " + fmt(win.remainder, 1) + " kWh. Source: " + label + ".";
    out.push('<svg role="img" aria-labelledby="' + tid + " " + did + '" aria-label="' + esc(desc) + '" viewBox="0 0 ' + W + " " + H + '" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,Segoe UI,Roboto,sans-serif">');
    out.push('<title id="' + tid + '">' + esc(WF_TITLE) + " (" + esc(label) + ')</title><desc id="' + did + '">' + esc(desc) + "</desc>");
    out.push('<line x1="' + L + '" y1="' + Y(0).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(0).toFixed(1) + '" stroke="' + COLORS.grid + '" stroke-width="1"/>');
    var X0 = function (i) { return L + i * (bw + gap); }, yTot = Y(win.analyzer), yPan = Y(win.panel);
    // thin connectors: the analyzer total level into the third bar, and the top of the second bar into the start of the third
    out.push('<line class="wf-conn" x1="' + (X0(0) + bw).toFixed(1) + '" y1="' + yTot.toFixed(1) + '" x2="' + X0(2).toFixed(1) + '" y2="' + yTot.toFixed(1) + '" stroke="' + COLORS.muted + '" stroke-width="1" stroke-dasharray="3 3"/>');
    out.push('<line class="wf-conn" x1="' + (X0(1) + bw).toFixed(1) + '" y1="' + yPan.toFixed(1) + '" x2="' + X0(2).toFixed(1) + '" y2="' + yPan.toFixed(1) + '" stroke="' + COLORS.muted + '" stroke-width="1"/>');
    bars.forEach(function (b, i) {
      var x = X0(i), y1 = Y(Math.max(b.from, b.to)), y2 = Y(Math.min(b.from, b.to)), h = Math.max(MINH, y2 - y1);
      // a thin step keeps a minimum height and stays anchored at the top of the second bar (the level where it starts)
      if (b.key === "between") { if (b.kwh >= 0) y1 = y2 - h; else y2 = y1 + h; }
      out.push('<rect class="wf-bar" data-key="' + b.key + '" data-kwh="' + b.kwh + '" x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="3" fill="' + b.fill + '" stroke="' + b.fill + '" stroke-opacity=".3" stroke-width="3" paint-order="stroke" data-tip="' + esc(b.lines.join(" ")) + ": " + fmt(b.kwh, 1) + ' kWh"/>');
      out.push('<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (Math.min(y1, yTot) - 6).toFixed(1) + '" font-size="12" font-weight="700" text-anchor="middle" fill="' + COLORS.text + '">' + fmt(b.kwh, 1) + " kWh</text>");
      b.lines.forEach(function (t, k) { out.push('<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - B + 18 + k * 15) + '" font-size="12" text-anchor="middle" fill="' + COLORS.muted + '">' + esc(t) + "</text>"); });
    });
    out.push("</svg>");
    var table = '<table><caption class="sr">' + esc(WF_TITLE) + " (" + esc(label) + ')</caption><tr><th scope="col">Bar</th><th scope="col">kWh</th></tr>' +
      bars.map(function (b) { return '<tr><th scope="row" style="white-space:normal">' + esc(b.name) + "</th><td>" + fmt(b.kwh, 1) + "</td></tr>"; }).join("") + "</table>";
    return { title: WF_TITLE, label: label, caption: label, svg: out.join(""), table: table, bars: bars.map(function (b) { return { key: b.key, kwh: b.kwh }; }),
      note: "The first bar is the analyzer's total for the series. The second is the sum of the panel-meter differences of the logged heats. The third is the analyzer total minus that sum, over the minutes between heats. The data checks only flag inconsistencies; they do not show that the data is genuine." };
  }
  function waterfallCard(w) {
    return '<div class="card chartcard wfcard" id="dashWaterfall" role="group" aria-label="' + esc(w.title) + '"><h3><span class="prov">' + esc(w.label) + "</span> " + esc(w.title) + "</h3>" + w.svg +
      '<p class="note">' + esc(w.caption) + "</p><p class=\"note\">" + esc(w.note) + '</p><details><summary>Show the numbers</summary><div class="tw">' + w.table + "</div></details></div>";
  }

  var api = { waterfall: waterfall, waterfallCard: waterfallCard, MIN_DAYS: MIN_DAYS, PROVENANCE: PROVENANCE, COLORS: COLORS, labelFor: labelFor, contrast: contrast, syntheticDataset: syntheticDataset, fromRows: fromRows, view: view, chartSvg: chartSvg, receiptsHtml: receiptsHtml, DEFS: DEFS };
  if (typeof module === "object" && module.exports) module.exports = api; else root.HLDashboard = api;
})(typeof self !== "undefined" ? self : this);
