(function () {
  "use strict"; const E = window.HeatLedgerEngine, $ = id => document.getElementById(id), BASE = E.BASE;
  const clock = m => { m = Math.round(m); return String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const f1 = x => x.toFixed(1), tile = (v, l) => '<div class="tile"><b>' + v + "</b><span>" + l + "</span></div>";
  // tabs
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => {
    document.querySelectorAll("#tabs button").forEach(x => x.classList.toggle("on", x === b));
    document.querySelectorAll("main section").forEach(s => s.classList.toggle("on", s.id === b.dataset.t)); });

  // ---------- Tab 1 ----------
  const H01 = { readings: [498.7,709.5,965.6,1134.3,1405.1,1752.3,1773.6,1903.7,1777.9,1993.3,1808.3,1861.7,2034.3,2002.1,1979.6,1869.2,1935.6,1943.9,2037.8,2040.2,1861.1,1780.5,1923.1,101.3,98.0], start: 480, end: 505, tonnes: 1.16 };
  const cum = [0]; H01.readings.forEach(v => cum.push(cum[cum.length - 1] + v / 60));
  function drawLive(t) {
    const c = $("live"), x = c.getContext("2d"), W = c.width, H = c.height, rd = H01.readings, N = rd.length, mx = Math.max.apply(null, rd) * 1.1;
    x.clearRect(0, 0, W, H); x.fillStyle = "#14211c"; x.fillRect(0, 0, W, H);
    const px0 = 50, py0 = 20, pw = W - 80, ph = H - 80, X = m => px0 + pw * m / N, Y = v => py0 + ph - ph * v / mx;
    x.strokeStyle = "#2f443a"; x.lineWidth = 2; x.beginPath(); x.moveTo(px0, py0 + ph); x.lineTo(px0 + pw, py0 + ph); x.stroke();
    x.strokeStyle = "#a9b8b0"; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(X(N), py0); x.lineTo(X(N), py0 + ph); x.stroke(); x.setLineDash([]);
    x.fillStyle = "#a9b8b0"; x.font = "14px sans-serif"; x.fillText("08:00", px0, py0 + ph + 20); x.fillText("pour due 08:25", X(N) - 110, py0 + 14); x.fillText("kW", 8, py0 + 12);
    const i = Math.min(Math.floor(t), N - 1), f = t >= N ? 1 : t - i, pw_ = rd[i] * (1 - f) + rd[Math.min(i + 1, N - 1)] * f;
    x.strokeStyle = "#f08a4b"; x.lineWidth = 4; x.beginPath(); for (let k = 0; k <= i; k++) { k ? x.lineTo(X(k), Y(rd[k])) : x.moveTo(X(k), Y(rd[k])); } x.lineTo(X(Math.min(t, N)), Y(pw_)); x.stroke();
    x.fillStyle = "#f08a4b"; x.beginPath(); x.arc(X(Math.min(t, N)), Y(pw_), 6, 0, 7); x.fill();
    const e = t >= N ? cum[N] : cum[i] + rd[i] / 60 * f; x.fillStyle = "#5fd3a6"; x.font = "bold 18px monospace";
    x.fillText(f1(e) + " kWh so far" + (t >= N ? " · " + f1(cum[N] / H01.tonnes) + " kWh/t" : ""), px0, H - 14);
  }
  let raf; function replay() { cancelAnimationFrame(raf); const t0 = performance.now(); (function s(now) { const t = Math.min((now - t0) / 11000 * H01.readings.length, H01.readings.length); drawLive(t); if (t < H01.readings.length) raf = requestAnimationFrame(s); })(t0); }
  $("replay").onclick = replay; drawLive(H01.readings.length);
  const h01 = { id: "H01", start: H01.start, end: H01.end, tonnes: H01.tonnes, kw: H01.readings };
  const r01 = E.receiptFromReadings(h01, E.ZERO, BASE, 3937 * 1.16);
  $("h01").innerHTML = '<table><tr><td>Tonnes</td><td>1.16</td></tr><tr><td>Energy kWh</td><td>' + r01.kwh + '</td></tr><tr><td>kWh/t</td><td>' + r01.kwh_per_t + '</td></tr><tr><td>kgCO₂e/t (0.710)</td><td>' + r01.kgco2e_per_t + '</td></tr><tr><td>Hash</td><td class="hash">' + r01.hash + "</td></tr></table>";

  let chain = null, anchor = null, meta = null;
  // The Anchor panel, shown wherever receipts have been issued. Its buttons publish nothing.
  function anchorPanel(id, x) { // x.scaleNote is set when the receipts come from a scaled meter series
    const box = $(id); if (!x) { box.innerHTML = ""; return; }
    const record = E.anchorRecord(x);
    box.innerHTML = '<h3 style="margin-top:14px">Anchor</h3>' + (x.scaleNote ? '<div class="warn">' + x.scaleNote + "</div>" : "") + '<p>Head hash (' + x.length + ' heats): <span class="hash">' + x.head + "</span></p>" +
      '<p><button class="act" data-a="copy">Copy head hash</button> <button class="act alt" data-a="record">Download anchor record (JSON)</button></p><p class="note" data-a="msg"></p>' +
      '<p class="note">These buttons publish nothing. The head is anchored only when the repository maintainer runs the anchor workflow with it, which adds it to the public anchor log. An anchor shows that this chain head existed by that time, not that the data are true.</p>';
    const msg = box.querySelector('[data-a="msg"]');
    box.querySelector('[data-a="copy"]').onclick = () => copyText(x.head).then(done => { msg.textContent = done ? "Head hash copied." : "Copy was blocked by the browser. Select the hash above."; });
    box.querySelector('[data-a="record"]').onclick = () => { download("heatledger_anchor_" + x.head.slice(0, 12) + ".json", JSON.stringify(record, null, 2), "application/json"); msg.textContent = "Anchor record downloaded."; };
  }
  function genDay() {
    const cfg = BASE, rng = E.makeRng(+$("seed1").value || 1), { q, d, noise } = E.makeDay(rng);
    const ev = E.evaluate(E.planDP(q, d, cfg), q, d, noise, cfg), series = E.powerSeries(ev.recs, cfg, rng);
    const det = E.detectClean(series, cfg.hold_kw), m = E.matchHeats(ev.recs, det), heats = [], rows = [];
    m.pairs.sort((a, b) => a[1][0] - b[1][0]).forEach(([rec, [s, e]], n) => heats.push({ id: "H" + String(n + 1).padStart(2, "0"), start: s, end: e, tonnes: +rec.tonnes.toFixed(2), kw: Array.from(series.slice(s, e), v => +v.toFixed(1)), cost: rec.cost, truth: rec.kwh }));
    chain = E.buildChain(heats); anchor = chain[chain.length - 1].hash; meta = heats;
    anchorPanel("anchorP1", { head: anchor, length: chain.length, issuedAt: new Date().toISOString(), efLabel: E.CEA_EF.label });
    let prev = E.ZERO;
    heats.forEach((h, n) => { const r = E.receiptFromReadings(h, prev, cfg, h.cost); prev = chain[n].hash; const err = 100 * Math.abs(r.kwh - h.truth) / h.truth;
      rows.push("<tr><td>" + h.id + "</td><td>" + clock(h.start) + "–" + clock(h.end) + "</td><td>" + h.tonnes + "</td><td>" + r.kwh + "</td><td>" + r.kwh_per_t + "</td><td>₹" + r.rs_per_t + "</td><td>" + r.kgco2e_per_t + "</td><td>" + f1(err) + "%</td><td class=hash>" + r.hash + "</td></tr>"); });
    $("rec").innerHTML = "<table><tr><th>Heat</th><th>Window</th><th>t</th><th>kWh</th><th>kWh/t</th><th>₹/t</th><th>kgCO₂e/t</th><th>vs truth</th><th>Hash</th></tr>" + rows.join("") + "</table>";
    $("anchorLine").innerHTML = "Detected " + heats.length + " of " + ev.recs.length + " simulated heats. Anchor (head hash): <span class=hash>" + anchor.slice(0, 16) + "…</span>"; $("tOut").textContent = "";
  }
  const edit = d => { d.kw = d.kw.map(x => Math.round(x * 0.9 * 10) / 10); };
  function tamper(kind) { if (!chain || chain.length < 3) return; let t;
    if (kind === "edit") { t = chain.slice(); const d = JSON.parse(t[2].payload); edit(d); t[2] = { payload: JSON.stringify(d), hash: t[2].hash }; }
    else t = E.rechainFrom(chain, 2, edit);
    const internal = kind === "edit" ? null : E.verifyChain(t, t[t.length - 1].hash), v = E.verifyChain(t, anchor);
    $("tOut").innerHTML = (internal ? "Internal consistency check: <b class=ok>" + internal + "</b> (every hash recomputed)<br>" : "") + "Check against anchor: <b class=" + (v === "OK" ? "ok" : "bad") + ">" + v + "</b>"; }
  $("gen").onclick = genDay; $("tEdit").onclick = () => tamper("edit"); $("tRe").onclick = () => tamper("re"); $("tReset").onclick = () => { $("tOut").innerHTML = "Honest chain: <b class=ok>" + (chain ? E.verifyChain(chain, anchor) : "generate a day first") + "</b>"; };
  genDay();

  // ---------- Tab 2 ----------
  const lpVal = () => Math.round(Math.pow(10, Math.log10(5) + (+$("lp").value / 100) * (Math.log10(500) - Math.log10(5))));
  const cfg2 = () => Object.assign({}, BASE, { late_pen: lpVal(), hold_kw: +$("hk").value, fixed: +$("fx").value });
  function gantt(o) {
    const W = 1000, Hh = 190, X = h => 60 + (W - 80) * h / 24; let s = '<svg viewBox="0 0 ' + W + " " + Hh + '" font-family="sans-serif" font-size="13">';
    for (let h = 0; h < 24; h++) { const m = E.multMinute(h * 60); if (m !== 1) s += '<rect x="' + X(h) + '" y="10" width="' + (X(1) - X(0)) + '" height="130" fill="' + (m < 1 ? "#2f5a48" : "#6b4a2c") + '" opacity=".45"/>'; }
    [["Planned", "p", 25], ["Operator habit", "b", 85]].forEach(([lab, k, y]) => { s += '<text x="4" y="' + (y + 22) + '" fill="#a9b8b0">' + lab + "</text>";
      o[k].recs.forEach(r => { s += '<rect x="' + X(r.start / 60) + '" y="' + y + '" width="' + Math.max(1, X(r.ready / 60) - X(r.start / 60)) + '" height="34" fill="' + (k === "p" ? "#5fd3a6" : "#9a9a9a") + '"/>';
        if (r.last_due > r.ready) s += '<rect x="' + X(r.ready / 60) + '" y="' + y + '" width="' + (X(r.last_due / 60) - X(r.ready / 60)) + '" height="34" fill="#f08a4b"/>'; }); });
    o.d.forEach(t => s += '<line x1="' + X(t / 60) + '" x2="' + X(t / 60) + '" y1="10" y2="140" stroke="#f1efe8" stroke-dasharray="3 3" opacity=".7"/>');
    for (let h = 0; h <= 24; h += 3) s += '<text x="' + (X(h) - 8) + '" y="160" fill="#a9b8b0">' + String(h).padStart(2, "0") + ":00</text>";
    return s + '<text x="60" y="182" fill="#a9b8b0">solid = melting · orange = holding · dotted = pour due · green band = night rebate · brown = evening peak</text></svg>'; }
  function runDay() { const cfg = cfg2(), rng = E.makeRng(+$("seed2").value || 1), { q, d, noise } = E.makeDay(rng), brng = E.makeRng(7);
    const b = E.evaluate(E.baselinePlan(q, d, brng, cfg), q, d, noise, cfg), p = E.evaluate(E.planDP(q, d, cfg), q, d, noise, cfg), t = q.reduce((a, c) => a + c, 0);
    $("lpv").textContent = lpVal(); $("hkv").textContent = cfg.hold_kw; $("fxv").textContent = cfg.fixed; $("gantt").innerHTML = gantt({ b, p, d });
    $("dayTiles").innerHTML = tile(f1(b.kwh / t) + " → " + f1(p.kwh / t), "kWh/t, habit → planned") + tile(f1(b.hold_h) + " → " + f1(p.hold_h) + " h", "holding hours") + tile(Math.round(b.late) + " → " + Math.round(p.late) + " min", "late pouring (total)") + tile("₹" + Math.round(b.cost / t) + " → ₹" + Math.round(p.cost / t), "energy cost per tonne"); }
  ["seed2", "lp", "hk", "fx"].forEach(i => $(i).oninput = runDay); runDay();
  $("runStudy").onclick = () => { const b = $("runStudy"); b.disabled = true; $("studyNote").textContent = "running…"; setTimeout(() => { const t0 = performance.now(), c = cfg2(), s = E.summarize(E.study(90, 1, c), c);
    $("studyTiles").innerHTML = tile(f1(s.save_kwh_t) + " kWh/t", "saved (" + f1(s.save_pct) + "%)") + tile(f1(s.b.hold_h_day) + " → " + f1(s.p.hold_h_day) + " h/day", "holding") + tile(f1(s.b.late_min_day) + " → " + f1(s.p.late_min_day) + " min/day", "late pouring") + tile("₹" + f1(s.save_rs_t) + "/t", "energy cost saved");
    $("studyNote").textContent = s.days + " working days · this browser's random generator, so figures differ slightly from the Python reference (15.0 ± 0.6 kWh/t over 7 seeds). " + Math.round(performance.now() - t0) + " ms."; b.disabled = false; }, 30); };

  // ---------- Tab 3 ----------
  // one plain sentence from the grid just computed, using the same 3 kWh/t line as "Check your own furnace"
  function gridSentence(v) { const n = v.length, pay = v.filter(x => x > 3).length, no = v.filter(x => x <= 0).length;
    return pay === n ? "On synthetic data, scheduling saves enough to pay (more than 3 kWh/t) in all " + n + " cases tried: use the planner." : pay === 0 && no === n ? "On synthetic data, scheduling saves nothing in any of the " + n + " cases tried: use receipts only." : pay === 0 ? "On synthetic data, scheduling does not save enough to pay (more than 3 kWh/t) in any of the " + n + " cases tried: use receipts only." : "On synthetic data, scheduling saves enough to pay (more than 3 kWh/t) in " + pay + " of " + n + " cases tried; in the other " + (n - pay) + " use receipts only."; }
  function grade(v) { return v > 10 ? "#1f7a5a" : v > 5 ? "#2f5a48" : v > 0 ? "#4a5a3a" : "#7a3a30"; }
  $("runGrid").onclick = () => { $("gridNote").textContent = "running 12 studies…"; setTimeout(() => { const F = [0, 30, 60, 90], Hk = [50, 100, 150]; const vals = []; let h = '<div style="display:grid;grid-template-columns:110px repeat(3,1fr);gap:6px"><div></div>' + Hk.map(x => '<div class="mut" style="text-align:center">Holding power ' + x + " kW</div>").join("");
    F.forEach(f => { h += '<div class="mut" style="align-self:center">Overhead ' + f + " kWh per heat</div>"; Hk.forEach(k => { const c = Object.assign({}, BASE, { fixed: f, hold_kw: k }), v = E.summarize(E.study(45, 1, c), c).save_kwh_t; vals.push(v); h += '<div class="cell" style="background:' + grade(v) + '">' + f1(v) + "</div>"; }); }); $("grid").innerHTML = h + "</div>"; $("gridNote").textContent = "Each box: energy saved by scheduling, in kWh per tonne. Red means scheduling costs more than it saves."; $("gridSentence").textContent = gridSentence(vals); }, 30); };
  $("chk").onclick = () => { const c = Object.assign({}, BASE, { hold_kw: +$("ch").value, fixed: +$("cf").value }), s = E.summarize(E.study(45, 1, c), c).save_kwh_t;
    $("chkOut").innerHTML = s > 3 ? "Predicted saving <b class=ok>" + f1(s) + " kWh/t</b>: scheduling pays in this model. Planner mode." : s > 0 ? "Predicted saving <b>" + f1(s) + " kWh/t</b>: marginal. Start with receipts, decide after calibration." : "Predicted saving <b class=bad>" + f1(s) + " kWh/t</b>: scheduling does not pay here. Use receipt-only mode."; };
  $("assump").innerHTML = [["Capacity", "3.0 t"], ["Melt energy", "506 kWh/t"], ["Fixed per heat", "60 kWh (assumption)"], ["Holding power", "100 kW (assumption)"], ["Melt power", "1,500 kW"], ["Tariff", "₹7/kWh; night ×0.90 (22–06); peak ×1.20 (18–22), illustrative"], ["Shiftable window", "240 min"], ["Late penalty", "₹500/min"], ["Emission factor", "0.710 tCO₂/MWh (CEA FY2024-25 v21, provisional)"]].map(r => "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td></tr>").join("");

  // ---------- Tab 3, 500 kg real-timing (SYNTHETIC; table numbers are the Python results in data500real.js) ----------
  (function () {
    const D = window.HL500R, LAB = "synthetic; holding power unmeasured";
    const sg = x => (x >= 0 ? "+" : "") + x.toFixed(2);
    const TURN = { habit: "gap is habit (planner may restart in 15 min)", needed: "gap is needed work (planner waits it too)" };
    const KNOW = { foresight: "planner knows each duration (best case)", cautious: "planner assumes 110 min" };
    const cell = c => '<td style="background:' + (c.pays ? "#1f5a44" : "#6b2a22") + ';white-space:normal;text-align:center"><b>' + sg(c.save_mean) + " kWh/t</b><br>seeds " + sg(c.save_min) + " to " + sg(c.save_max) +
      "<br>" + (c.pays ? "scheduling pays" : "receipt-only") + "<br>holding " + c.hold_h_habit.toFixed(2) + " → " + c.hold_h_planned.toFixed(2) + " h/day<br>late pours " + c.late_pours_habit.toFixed(2) + " → " + c.late_pours_planned.toFixed(2) + "/day</td>";
    const s2 = x => (x >= 0 ? "+" : "") + x.toFixed(2);
    const NOTE = "plant-reported holding is about 30-80 kW; this grid has no 30 or 80 kW column";
    const mark = h => h === 20 || h === 50 ? '<br><span class="mut" style="font-weight:normal;white-space:normal;font-size:11px">' + NOTE + "</span>" : "";
    function context() {
      const row = turn => knows => D.variants.filter(v => v.turn === turn && v.knows === knows)[0].grid[1].slice(0, 3);
      const rows = [["planner knows each duration (best case)", row("needed")("foresight")], ["planner assumes 110 min", row("needed")("cautious")]];
      $("ctxReal").innerHTML = "<h2>Plant-reported context</h2><p class=\"mut\">Plant-reported, anonymised, unaudited.</p>" +
        "<p>The gap between heats is mostly work: slag removal, temperature check, sampling and charging. The plant pours when metal and ladle are ready, and the moulding line sets the pace on busy days. Panel power while holding is roughly 30-80 kW.</p>" +
        "<p>The \"gap is needed work\" rows match this description. Results as produced (" + LAB + "; mean saving kWh/t, lowest to highest seed; the same for maximum holding 30, 60 and 120 min). The 100 kW column is for reference. There is no 30 or 80 kW column and nothing is interpolated.</p>" +
        '<div class="tw"><table><caption>' + LAB + "</caption><tr><th>Gap is needed work</th><th>Holding power 20 kW</th><th>Holding power 50 kW</th><th>Holding power 100 kW (reference)</th></tr>" +
        rows.map(r => "<tr><td>" + r[0] + "</td>" + r[1].map(c => '<td style="white-space:normal;text-align:center"><b>' + s2(c.save_mean) + "</b> [" + s2(c.save_min) + ", " + s2(c.save_max) + "]<br>" + (c.pays ? "scheduling pays" : "receipt-only") + "<br>holding " + c.hold_h_habit.toFixed(2) + " → " + c.hold_h_planned.toFixed(2) + " h/day<br>late pours " + c.late_pours_habit.toFixed(2) + " → " + c.late_pours_planned.toFixed(2) + "/day</td>").join("") + "</tr>").join("") + "</table></div>" +
        "<p><b>For a plant like this the tool recommends receipt-only mode.</b></p>" +
        '<p class="note">The model still has fixed pour times, whereas the plant says it pours when metal and ladle are ready. The 30-80 kW figure comes from panel readings, not a logged measurement.</p>';
    }
    function render() {
      if (!D) { $("gridReal").textContent = "Scenario data did not load."; return; }
      context();
      const C = D.constants, all = D.variants.reduce((a, v) => a.concat(...v.grid), []), pays = all.filter(c => c.pays).length;
      const same = D.variants.every(v => v.grid.every(row => JSON.stringify(row.map(c => c.save_mean)) === JSON.stringify(v.grid[0].map(c => c.save_mean))));
      const op = D.variants[0].grid[0][0];
      $("nReal").textContent = D.seeds + " seeds × " + D.working_days + " working days per cell, same days and pour times for both. Pays only if the mean saving is above " + D.pays_above_kwh_t + " kWh/t, no seed is negative and there are no more late pours. All numbers: " + LAB + ".";
      $("sumReal").innerHTML = (pays === 0 ? "On synthetic data (timings from a plant-reported summary, not measured), scheduling does not save enough to pay in any of the " + all.length + " cases tried: use receipts only. " : "On synthetic data (timings from a plant-reported summary, not measured), scheduling pays in " + pays + " of " + all.length + " cases tried; in the other " + (all.length - pays) + " use receipts only. ") + (pays && all.filter(c => c.pays).every(c => c.hold_kw === 150) ? "Those cases are all at 150 kW with a planner that knows each heat's duration in advance, which no real planner does. " : "") +
        "Under the operator rule " + op.late_pours_habit.toFixed(2) + " of " + C.heats + " pours a day are late: these timings cannot keep up with the orders as defined. " +
        (same ? "The maximum holding time (" + D.max_hold_min.join(", ") + " min) changes no result: holding never gets that long. " : "") + "(" + LAB + ")";
      $("gridReal").innerHTML = D.variants.map(v => "<h3 style=\"margin-top:12px\">" + TURN[v.turn] + "; " + KNOW[v.knows] + '</h3><div class="tw"><table><caption>' + LAB + "</caption><tr><th>Maximum holding</th>" + D.holds_kw.map(h => "<th>Holding power " + h + " kW" + mark(h) + "</th>").join("") + "</tr>" +
        v.grid.map((row, i) => "<tr><td>" + D.max_hold_min[i] + " min</td>" + row.map(cell).join("") + "</tr>").join("") + "</table></div>").join("");
      $("assumpReal").innerHTML = [["Heat duration", C.dur_lo + "–" + C.dur_hi + " min, mean " + D.mean_duration_min.toFixed(0), "range and mean reported; triangular shape assumed"], ["Power during a heat", C.power_kw + " kW", "reported average; about " + D.mean_energy_kwh_per_heat.toFixed(0) + " kWh per heat"],
        ["Charge", Math.round(C.charge_lo * 1000) + "–" + Math.round(C.charge_hi * 1000) + " kg", "reported"], ["Gap, tap to next start", C.gap_lo + "–" + C.gap_hi + " min", "range reported; uniform assumed"], ["Heats per day", C.heats, "reported"],
        ["Pours due", "every " + C.spacing_lo + "–" + C.spacing_hi + " min", "assumed"], ["Holding inside start-to-tap", "none separated", "assumed: the log does not record it"], ["Holding power", D.holds_kw.join(", ") + " kW swept", "NOT measured"], ["Maximum holding", D.max_hold_min.join(", ") + " min", "assumption"],
        ["Planner", "just-in-time start", "no grouping (one charge per pour); no tariff shifting"]].map(r => "<tr><td>" + r[0] + "</td><td>" + r[1] + '</td><td style="white-space:normal;text-align:left">' + r[2] + "</td></tr>").join("");
    }
    $("preset").addEventListener("change", () => { const on = $("preset").value === "real"; $("boxReal").style.display = on ? "block" : "none"; if (on) render(); });
    $("chkReal").onclick = () => {
      const h = $("hReal").value.trim() === "" ? NaN : +$("hReal").value;
      if (!(h > 0)) { $("outReal").textContent = "Enter a holding power above 0. It is not measured, so there is no default."; return; }
      const days = E.realDays(1, D ? D.working_days : 78), s = E.realStudy(days, h, +$("mReal").value, $("tReal").value, $("kReal").value);
      const later = s.p.late > s.b.late + 0.005;
      $("outReal").innerHTML = "Result (" + LAB + "): saving <b>" + sg(s.save) + " kWh/t</b>, holding " + s.b.hold_h.toFixed(2) + " → " + s.p.hold_h.toFixed(2) + " h/day, late pours " + s.b.late.toFixed(2) + " → " + s.p.late.toFixed(2) + "/day. " +
        (s.save > 3 && !later ? "<b class=ok>Scheduling pays</b> in this model." : "<b class=bad>Use receipt-only mode</b>.");
    };
  })();

  // ---------- Tab 3, 500 kg preset (SYNTHETIC; table numbers are the Python results in data500.js) ----------
  (function () {
    const D = window.HL500, P = E.PRESET_500, C = D && D.constants;
    const sg = x => (x >= 0 ? "+" : "") + x.toFixed(1);
    const cell = (c, extra) => '<td style="background:' + (c.pays ? "#1f5a44" : "#6b2a22") + ';white-space:normal;text-align:center"><b>' + sg(c.save_mean) + " kWh/t</b><br>seeds " + sg(c.save_min) + " to " + sg(c.save_max) +
      "<br>" + (c.pays ? "scheduling pays" : "receipt-only") + (c.planner_later ? " (planner pours later)" : "") + (extra || "") + "</td>";
    const detail = c => "<br>holding " + c.hold_h_habit.toFixed(2) + " → " + c.hold_h_planned.toFixed(2) + " h/day<br>late pours " + c.late_pours_habit.toFixed(2) + " → " + c.late_pours_planned.toFixed(2) + "/day<br>habit " + c.kwh_t_habit.toFixed(0) + " kWh/t" + (c.in_reported_band ? "" : " (outside 600–700)");
    const head = first => "<caption>synthetic; holding power unmeasured</caption><tr><th>" + first + "</th>" + D.holds_kw.map(h => "<th>Holding power " + h + " kW" + (h === 20 || h === 50 ? '<br><span style="font-weight:normal;white-space:normal;font-size:11px">plant-reported holding is about 30-80 kW; this grid has no 30 or 80 kW column</span>' : "") + "</th>").join("") + "</tr>";
    function render() {
      if (!D) { $("grid500").textContent = "Scenario data did not load."; return; }
      $("n500").textContent = "Planner saving against operator habit on identical physics: " + D.seeds + " seeds × " + D.working_days + " working days per cell. Scheduling is called worth it only if the mean saving is above " + D.pays_above_kwh_t + " kWh/t, no seed is negative and pours are not later. Capacity, rating, heats per day and charge range are plant-reported and unaudited.";
      $("grid500").innerHTML = "<table>" + head("Overhead per heat") + D.grid.map((row, i) => "<tr><td>" + D.fixed_kwh[i] + " kWh</td>" + row.map(c => cell(c, detail(c))).join("") + "</tr>").join("") + "</table>";
      const all = [].concat.apply([], D.grid), pays = all.filter(c => c.pays).length;
      $("sum500").innerHTML = (pays === 0 ? "On synthetic data, scheduling does not pay in any of the " + all.length + " combinations tried: use receipts only." : pays === all.length ? "On synthetic data, scheduling pays in all " + all.length + " combinations tried." : "On synthetic data, scheduling pays in " + pays + " of " + all.length + " combinations tried; in the other " + (all.length - pays) + " use receipts only.") + " (synthetic; holding power unmeasured.) Nobody has measured which combination this furnace is in: measure holding power and overhead first.";
      $("hab500").innerHTML = "<table>" + head("Ready before pour (min)") + D.operator_habit_sensitivity_fixed40.map(r => "<tr><td>" + r.buffer_min + "</td>" + r.cells.map(c => cell(c)).join("") + "</tr>").join("") + "</table>";
      $("tim500").innerHTML = "<table>" + head("Pour gap / planner step (min)") + D.timing_sensitivity_fixed40.map(r => "<tr><td>" + r.min_gap + " / " + r.plan_step + (r.min_gap === 40 && r.plan_step === 5 ? " (first setup tried)" : "") + "</td>" + r.cells.map(c => cell(c, "<br>late pours " + c.late_pours_planned.toFixed(2) + "/day")).join("") + "</tr>").join("") + "</table>";
      $("assump500").innerHTML = [["Capacity", C.cap + " t (charges to " + C.cap_max + " t)", "plant-reported"], ["Rated and melting power", C.p_melt + " kW", "plant-reported rating; melting at rating is assumed"], ["Heats per working day", C.heats_lo + "–" + C.heats_hi, "plant-reported"],
        ["Charge", Math.round(C.charge_lo * 1000) + "–" + Math.round(C.charge_hi * 1000) + " kg", "plant-reported"], ["Melt energy", C.e_melt + " kWh/t", "assumed, set so a whole heat lands near 650 kWh/t mid-sweep"], ["Holding power", "20–150 kW swept", "NOT measured"], ["Overhead per heat", "0–120 kWh swept", "NOT measured"],
        ["Operator habit", "ready " + C.buf_lo + "–" + C.buf_hi + " min before the pour", "assumed"], ["Pour times", "07:00–19:00, at least " + C.min_gap + " min apart", "assumed"], ["Planner start step", C.grid + " min", "choice"]].map(r => "<tr><td>" + r[0] + "</td><td>" + r[1] + '</td><td style="white-space:normal;text-align:left">' + r[2] + "</td></tr>").join("");
    }
    $("preset").onchange = () => { const is5 = $("preset").value === "500"; $("refBox").style.display = $("preset").value === "ref" ? "block" : "none"; $("box500").style.display = is5 ? "block" : "none"; if (is5) render(); };
    $("chk500").onclick = () => {
      const n = id => $(id).value.trim() === "" ? NaN : +$(id).value, h = n("h500"), f = n("f500");
      if (!(h > 0 && f >= 0)) { $("out500").textContent = "Enter both values: holding power above 0 (keeping metal hot is never free) and overhead 0 or more. Neither is known for this furnace, so there is no default."; return; }
      $("out500").textContent = "running…";
      setTimeout(() => { const cfg = Object.assign({}, P, { hold_kw: h, fixed: f }), out = E.study(45, 1, cfg, null, E.makeDay500), s = E.summarize(out, cfg);
        const pours = k => out.reduce((a, o) => a + o[k].recs.filter(r => r.ready - r.first_due > 0.5).length, 0) / out.length, later = pours("p") > pours("b") + 0.005;
        $("out500").innerHTML = "Result (synthetic; holding power unmeasured): saving <b>" + sg(s.save_kwh_t) + " kWh/t</b>, holding " + s.b.hold_h_day.toFixed(2) + " → " + s.p.hold_h_day.toFixed(2) + " h/day, late pours " + pours("b").toFixed(2) + " → " + pours("p").toFixed(2) + "/day (" + s.b.late_min_day.toFixed(1) + " → " + s.p.late_min_day.toFixed(1) + " min/day). " +
          (s.save_kwh_t > 3 && !later ? "<b class=ok>Scheduling pays</b> in this model." : "<b class=bad>Use receipt-only mode</b>" + (later ? " (the planner pours later)." : " (saving is 3 kWh/t or less).")); }, 30);
    };
  })();

  // ---------- Tab 4 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const abs = m => clock(m) + (m >= 1440 ? " +" + Math.floor(m / 1440) + "d" : "");
  const hid = n => "H" + String(n).padStart(2, "0");
  document.querySelectorAll("#modes button").forEach(b => b.onclick = () => {
    document.querySelectorAll("#modes button").forEach(x => x.classList.toggle("on", x === b));
    ["mLog", "mSer"].forEach(id => $(id).style.display = id === b.dataset.m ? "block" : "none"); });

  // --- receipt settings shared by both modes (hashed into every receipt) ---
  function settings() {
    const custom = $("efSel").value === "custom", n = id => $(id).value.trim() === "" ? NaN : +$(id).value;
    const s = { custom, ef: custom ? n("efVal") : E.CEA_EF.ef, efLabel: custom ? $("efSrc").value.trim() : E.CEA_EF.label,
      unc: { meter_pct: n("uMeter"), ct_pct: n("uCt"), boundary_min: n("uBnd"), weight_kg: n("uKg") } };
    s.error = E.checkSettings(s); return s;
  }
  const pm = (v, u) => u == null ? v : v + ' <span class="mut">± ' + u.toFixed(1) + "</span>";
  let lastSet = null;

  // --- mode 1: heat log ---
  const SAMPLE = "heat,grade,weight_kg,start,tap,kwh,remarks\n1,SYN-A,1100,18:10,19:50,640,\n2,SYN-A,1250,20:20,21:55,722,\n3,SYN-B,1050,22:30,00:15,690,long wait for pour\n4,SYN-A,1200,00:40,02:10,690,\n5,SYN-B,1150,02:45,04:30,684,hold for ladle\n6,SYN-A,1300,05:10,06:40,742,\n7,SYN-A,1180,07:20,08:50,690,";
  let lastRows = [];
  // true while the Heat log box holds the Plant A log, so its time-anomaly heats are marked
  let plantOn = false;
  let plantSeries = false; // true while the series box holds the Plant A analyzer export
  const showPlant = () => { const line = window.HLPlant.SOURCE_LINE; [[".seriesLine", plantSeries], [".logLine", plantOn]].forEach(([sel, on]) => document.querySelectorAll(sel).forEach(el => { el.textContent = on ? line : ""; el.hidden = !on; })); };
  // the plant's own factor carries its verified wording; any other factor on those values is the user's
  const seriesNote = f => !plantSeries || f === 1 ? E.scaleNote(f) : Math.abs(f - E.parseScale(window.HLPlant.SCALE_TEXT)) < 1e-9 ? window.HLPlant.SCALE_NOTE : "scale ×" + +f.toFixed(4) + " entered by the user";
  const PLANT_NOTE = "Plant A: identity withheld. Heat log plant-supplied, not independently audited. Time-order anomalies in the plant's log (" + window.HLPlant.ANOMALY.join(", ") + ") affect duration and gap figures only; their energy is included in every total.";
  let userMap = null, lastStats = null, lastCmp = null;
  const FIELDS = [["weight", "Weight", 1], ["start", "Start time", 1], ["tap", "Tap time", 1], ["kwh", "kWh", 1], ["heat", "Heat no.", 0], ["grade", "Grade", 0], ["remarks", "Remarks", 0]];
  function parseLog() { const text = $("csv").value; let P = E.parseHeatLog(text);
    if (userMap && P.headers.join("") === userMap.sig) P = E.parseHeatLog(text, { map: userMap.map, weightUnit: userMap.weightUnit }); return P; }
  function mapUi(P) {
    const opt = (f) => '<option value="">— none —</option>' + P.headers.map(h => '<option' + (P.mapping[f] === h ? " selected" : "") + ' value="' + esc(h) + '">' + esc(h) + "</option>").join("");
    return '<div class="card" style="margin-top:12px"><h3>Map your columns</h3><p class="mut">Some required columns were not recognised' + (P.unmapped.length ? " (" + P.unmapped.join(", ") + ")" : "") + ". Pick which column of your file holds each field.</p><div class=\"row\">" +
      FIELDS.map(([f, l, req]) => "<div><label>" + l + (req ? " *" : " (optional)") + '</label><select data-f="' + f + '">' + opt(f) + "</select></div>").join("") +
      '<div><label>Weight unit</label><select id="mapUnit"><option value="kg"' + (P.weightUnit === "kg" ? " selected" : "") + '>kilograms</option><option value="t"' + (P.weightUnit === "t" ? " selected" : "") + ">tonnes</option></select></div></div>" +
      '<p><button class="act" id="mapApply">Apply mapping</button> <span class="mut">Detected delimiter: ' + (P.delimiter === "	" ? "tab" : P.delimiter === ";" ? "semicolon" : "comma") + "</span></p></div>"; }
  $("mapBox").onclick = ev => { if (ev.target.id !== "mapApply") return; const map = {}; $("mapBox").querySelectorAll("select[data-f]").forEach(sel => map[sel.dataset.f] = sel.value);
    const P0 = E.parseHeatLog($("csv").value); userMap = { sig: P0.headers.join(""), map, weightUnit: $("mapUnit").value }; calc(); };
  $("csv").addEventListener("input", () => { userMap = null; plantOn = false; showPlant(); });
  $("scsv").addEventListener("input", () => { plantSeries = false; showPlant(); }); $("file").addEventListener("change", () => { plantOn = false; showPlant(); }); $("sfile").addEventListener("change", () => { plantSeries = false; showPlant(); });
  function calc() {
    const P = parseLog(), set = settings(), ef = set.ef, tar = +$("tar").value; lastRows = []; showPlant(); $("outCard").style.display = "block"; $("flagBox").innerHTML = ""; anchorPanel("anchorP2", null);
    $("mapBox").innerHTML = ""; lastStats = null;
    if (set.error) { $("lWarn").innerHTML = '<div class="warn">' + esc(set.error) + " No receipts until this is fixed (Receipt settings, above).</div>"; $("sumTiles").innerHTML = ""; $("tbl").innerHTML = ""; return; }
    lastSet = set;
    if (P.needsMapping) { $("lWarn").innerHTML = ""; $("sumTiles").innerHTML = ""; $("tbl").innerHTML = ""; $("mapBox").innerHTML = mapUi(P); return; }
    $("lWarn").innerHTML = P.errors.concat(P.warnings).map(w => '<div class="warn">' + esc(w) + "</div>").join("");
    if (!P.rows.length) { $("sumTiles").innerHTML = ""; $("tbl").innerHTML = "<p class=bad>" + (P.errors.length ? "Fix the header and try again." : "No valid rows. Check HH:MM times, weights and kWh.") + "</p>" +
      P.skipped.map(s => "<div class=mut>line " + s.line + ": " + s.reason + "</div>").join(""); return; }
    let prev = E.ZERO; const hasGrade = P.rows.some(r => r.grade), hasRem = P.rows.some(r => r.remarks), hasHold = P.rows.some(r => r.hold != null);
    const good = P.rows.map((r, n) => { const dur = r.tap - r.start, cost = tar * r.kwh * E.avgm(r.start % 1440, r.start % 1440 + Math.min(dur, 2880));
      const date = E.dayDate($("fpDate").value, r.start); // a heat log keeps clock times only, so the date is the one entered
      const pl = E.payload({ id: hid(n + 1), start: r.start, end: r.tap, tonnes: r.tonnes, kw: [r.kwh], date, grade: r.grade, ef, ef_label: set.efLabel, unc: set.unc }, prev), hash = E.sha256(pl);
      // a heat log has no power readings, so the heat's average kW stands in for the kW at its start and end
      const avgKw = dur > 0 ? r.kwh / (dur / 60) : 0, unc = E.uncertainty({ kwh: r.kwh, tonnes: r.tonnes, startKw: avgKw, endKw: avgKw }, set.unc, ef);
      const g = Object.assign({}, r, { date, unc, rsT: cost / r.tonnes, hash: hash.slice(0, 12), full: hash, prev: prev.slice(0, 12) }); prev = hash; return g; });
    lastRows = good; const S = E.logStats(good, ef); lastStats = S;
    anchorPanel("anchorP2", { head: good[good.length - 1].full, length: good.length, issuedAt: new Date().toISOString(), efLabel: set.efLabel });
    const sk = P.skipped.length ? " (" + P.skipped.length + " rows skipped)" : "";
    $("sumTiles").innerHTML = tile(good.length, "heats read" + sk) + tile(S.all.tonnes.toFixed(2) + " t", "total metal") + tile(Math.round(S.all.kwh_t) + " kWh/t", "weighted average (range " + Math.round(S.min) + "–" + Math.round(S.max) + ")") + tile(Math.round(S.all.kg_t) + " kgCO₂e/t", "at " + ef + " tCO₂/MWh");
    $("tbl").innerHTML = "<table><tr><th>Heat</th>" + (hasGrade ? "<th>Grade</th>" : "") + "<th>Window</th><th>t</th><th>kWh</th><th>kWh/t</th><th>₹/t</th><th>kgCO₂e/t</th>" + (hasHold ? "<th>Hold min</th>" : "") + (hasRem ? "<th>Remarks</th>" : "") + "<th>Hash</th></tr>" +
      good.map(g => "<tr" + (g.flagged ? ' class="flag"' : "") + "><td>" + esc(g.heat) + (plantOn && window.HLPlant.isAnomaly(g.heat) ? ' <span class="pill bad">time anomaly</span>' : "") + "</td>" + (hasGrade ? "<td>" + esc(g.grade) + "</td>" : "") + "<td>" + abs(g.start) + "–" + abs(g.tap) + "</td><td>" + g.tonnes.toFixed(3) + "</td><td>" + pm(g.kwh, g.unc.kwh) + "</td><td>" + pm(Math.round(g.perT), g.unc.kwh_per_t) + "</td><td>₹" + Math.round(g.rsT) + "</td><td>" + pm(Math.round(g.perT * ef), g.unc.kgco2e_per_t) + "</td>" +
        (hasHold ? "<td>" + (g.hold == null ? "–" : g.hold) + "</td>" : "") + (hasRem ? "<td>" + esc(g.remarks) + (g.flagged ? " ⚑" : "") + "</td>" : "") + "<td class=hash>" + g.hash + "</td></tr>").join("") + "</table>" +
      (P.skipped.length ? "<p class=mut>Skipped: " + P.skipped.map(s => "line " + s.line + " (" + s.reason + ")").join("; ") + "</p>" : "");
    $("flagBox").innerHTML = S.flagged.n ? '<div class="card" style="margin-top:12px"><h3>Flagged heats (remarks contain "hold" or "long") · observational</h3><div class="row">' + tile(S.flagged.n + " heats", "flagged") + tile(Math.round(S.flagged.kwh_t) + " kWh/t", "flagged average") +
      (S.rest.n ? tile(Math.round(S.rest.kwh_t) + " kWh/t", "other " + S.rest.n + " heats") + tile((S.diff >= 0 ? "+" : "") + Math.round(S.diff) + " kWh/t", "flagged minus rest (" + (S.diff >= 0 ? "+" : "") + (100 * S.diff / S.rest.kwh_t).toFixed(1) + "%)") : tile("–", "no unflagged heats to compare")) +
      '</div><p class="note">Observational only: this compares groups of heats as they happened, not a controlled test. Flagged heats may also differ in grade, size or start-up condition, and small samples are noisy.</p></div>'
      : '<p class="mut">No remarks contain "hold" or "long", so no heats are flagged.</p>';
    $("yNote").textContent = "Receipts from a heat log hash the totals you entered, not a 1-minute meter series, so they prove the log was not changed afterwards, not that it was right. Meter-grade receipts need the CT meter (see the meter series mode).";
  }
  $("calc").onclick = calc; $("sample").onclick = () => { plantOn = false; $("csv").value = SAMPLE; calc(); showPlant(); };
  $("file").onchange = ev => { const f = ev.target.files[0]; if (f) f.text().then(t => { $("csv").value = t; calc(); }); };
  const q = v => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // text from a user file must not run as a spreadsheet formula
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const bom = csv => E.withBom(csv, $("bom").checked);
  $("dl").onclick = () => { if (!lastRows.length) return; const S = lastSet, ef = S.ef, u = S.unc, csv = "heat,grade,window,tonnes,kwh,kwh_per_t,rs_per_t,kgco2e_per_t,hold_min,remarks,flagged,prev_hash,hash,kwh_pm,kwh_per_t_pm,kgco2e_per_t_pm,ef_tco2_per_mwh,ef_label,meter_pct,ct_pct,boundary_min,weight_kg\n" + lastRows.map(g => [q(g.heat), q(g.grade), abs(g.start) + "-" + abs(g.tap), g.tonnes, g.kwh, g.perT.toFixed(1), Math.round(g.rsT), (g.perT * ef).toFixed(1), g.hold == null ? "" : g.hold, q(g.remarks), g.flagged ? 1 : 0, g.prev, g.hash, g.unc.kwh.toFixed(1), g.unc.kwh_per_t.toFixed(1), g.unc.kgco2e_per_t.toFixed(1), ef, q(S.efLabel), u.meter_pct, u.ct_pct, u.boundary_min, u.weight_kg].join(",")).join("\n");
    download("heatledger_receipts.csv", bom(csv), "text/csv"); };

  // --- mode 2: meter series ---
  let SER = null, mtTouched = false;
  $("np").oninput = () => { if (!mtTouched) $("mt").value = E.defaultMeltThreshold(+$("np").value); }; $("mt").oninput = () => { mtTouched = true; };
  const warnBox = (id, a) => $(id).innerHTML = a.map(w => '<div class="warn">' + esc(w) + "</div>").join("");
  function renderDet() {
    const S = SER, L = S.log;
    $("detTbl").innerHTML = "<table><tr><th>#</th><th>Window</th><th>Min</th><th>kWh detected</th><th>Melt kWh</th><th>Hold kW</th><th>Log heat</th><th>Tonnes</th></tr>" + S.desc.map((d, i) => "<tr><td>" + (i + 1) + "</td><td>" + abs(d.start) + "–" + abs(d.end) + "</td><td>" + (d.end - d.start) + "</td><td>" + f1(d.kwhDet) + "</td><td>" + f1(d.meltKwh) + "</td><td>" + (d.holdKw == null ? "–" : f1(d.holdKw)) +
      "</td><td>" + (S.match[i] >= 0 && L ? esc(L[S.match[i]].heat) : "–") + '</td><td><input class="tn" type="number" step="0.01" min="0" data-i="' + i + '" value="' + (S.tonnes[i] > 0 ? +S.tonnes[i].toFixed(3) : "") + '"></td></tr>').join("") + "</table>";
  }
  // --- data checks (only when the heat log carries panel-meter readings); read-only, gates "Issue receipts" on FAIL ---
  let lastPs = null, CHK = null;
  const pill = s => '<span class="pill ' + (s === "PASS" ? "ok" : s === "FAIL" ? "bad" : "") + '">' + s + "</span>";
  function runChecks() {
    const prev = CHK, card = $("chkCard"), P = lastPs ? parseLog() : null; CHK = null; $("issue").disabled = false;
    if (!lastPs) { card.style.display = "none"; return; }
    card.style.display = "block";
    if (!E.hasPanelReadings(P)) { $("chkBody").style.display = "none"; $("ack").checked = false; $("chkNote").textContent = "Data checks have not run: load a heat log with meter_before and meter_after columns in the Heat log CSV mode."; return; }
    const R = E.dataChecks(lastPs, P, { rated: +$("np").value, capacity: +$("cap").value, vnom: +$("vnom").value, dayOffset: +$("dayOff").value || 0 }), text = E.checksReportText(R);
    CHK = { R, text, scaleNote: [seriesNote(lastPs.scale || 1), plantSeries ? window.HLPlant.SOURCE_LINE : ""].filter(Boolean).join("\n") };
    if (!prev || prev.text !== text) { // results changed: withdraw any earlier acknowledgement and receipts
      $("ack").checked = false; $("recCard").style.display = "none"; issuedCtx = null; if (SER) SER.issued = null; }
    $("chkNote").textContent = "These checks read the data and never change it. They only flag inconsistencies; they do not show that the data is genuine."; $("chkBody").style.display = "block";
    $("chkVerdict").innerHTML = "Overall: " + pill(R.verdict);
    $("chkList").innerHTML = R.checks.map(c => "<p>" + pill(c.status) + " <b>" + c.n + ". " + esc(c.title) + "</b><br>" + c.messages.map(m => '<span class="mut">' + esc(m) + "</span>").join("<br>") + (c.n === 1 && c.status !== "PASS" && E.reconLine(R, plantSeries ? "analyzer" : "meter series") ? '<span class="reconPlain">' + esc(E.reconLine(R, plantSeries ? "analyzer" : "meter series")) + "</span>" : "") + "</p>").join("");
    const v = (x, d) => x == null ? "–" : x.toFixed(d);
    $("chkTbl").innerHTML = "<table><tr><th>Heat</th><th>Window</th><th>Series kWh</th><th>Panel kWh</th><th>Shift min</th><th>Jitter min</th><th>Difference %</th><th>Result</th></tr>" + R.heats.map(h => "<tr><td>" + esc(h.heat) + "</td><td>" + h.start + "–" + h.tap + "</td><td>" + v(h.series, 1) + "</td><td>" + v(h.panel, 1) + "</td><td>" + (h.shift == null ? "–" : (h.shift > 0 ? "+" : "") + h.shift) + "</td><td>" + (h.jitter == null ? "–" : (h.jitter > 0 ? "+" : "") + h.jitter) + "</td><td>" + v(h.diffPct, 1) + "</td><td>" + h.status + "</td></tr>").join("") + "</table><p class=mut>Common shift: " + (R.commonShift == null ? "–" : (R.commonShift > 0 ? "+" : "") + R.commonShift) + " min · median series/panel ratio before any shift " + v(R.medianRatio0, 3) + ", after common shift " + v(R.medianRatioCommon, 3) + ", after per-heat fit " + v(R.medianRatio, 3) + "</p>";
    $("ackRow").style.display = R.verdict === "FAIL" ? "block" : "none";
    $("issue").disabled = R.verdict === "FAIL" && !$("ack").checked;
  }
  $("ack").onchange = () => { $("issue").disabled = !!CHK && CHK.R.verdict === "FAIL" && !$("ack").checked; if (!$("ack").checked) { $("recCard").style.display = "none"; issuedCtx = null; if (SER) SER.issued = null; } };
  ["np", "cap", "vnom", "dayOff"].forEach(id => $(id).addEventListener("input", runChecks));
  document.querySelector('#modes button[data-m="mSer"]').addEventListener("click", runChecks);
  $("chkDl").onclick = () => { if (!CHK) return; const d = new Date(); download("heatledger_checks.txt", E.checksReportText(CHK.R, d.toISOString().slice(0, 10), CHK.scaleNote), "text/plain"); };
  let serMap = null; const SFIELDS = [["ts", "Timestamp", 1], ["kw", "Total power", 1], ["l1", "Phase 1 power", 0], ["l2", "Phase 2 power", 0], ["l3", "Phase 3 power", 0], ["kva", "kVA", 0], ["pf", "Power factor", 0]];
  function sMapUi(P) {
    const opt = f => '<option value="">— none —</option>' + P.headers.map(h => '<option' + (P.mapping[f] === h ? " selected" : "") + ' value="' + esc(h) + '">' + esc(h) + "</option>").join("");
    return '<div class="card" style="margin-top:12px"><h3>Map your columns</h3><p class="mut">Could not find ' + (P.unmapped.indexOf("ts") >= 0 ? "a timestamp column" : "") + (P.unmapped.length > 1 ? " and " : "") + (P.unmapped.indexOf("kw") >= 0 ? "a power column (total, or all phases)" : "") + ". Pick the columns of your file. Leave phases empty if you have a total.</p><div class=\"row\">" +
      SFIELDS.map(([f, l, req]) => "<div><label>" + l + (req ? " *" : " (optional)") + '</label><select data-f="' + f + '">' + opt(f) + "</select></div>").join("") +
      '<div><label>Power unit</label><select id="sMapUnit"><option value="auto">auto-detect</option><option value="kw">kilowatts</option><option value="w">watts</option></select></div></div>' +
      '<p><button class="act" id="sMapApply">Apply mapping</button> <span class="mut">Header row found at line ' + (P.preamble + 1) + "; delimiter: " + (P.delimiter === "	" ? "tab" : P.delimiter === ";" ? "semicolon" : "comma") + "</span></p></div>"; }
  $("sMapBox").onclick = ev => { if (ev.target.id !== "sMapApply") return; const map = {}; $("sMapBox").querySelectorAll("select[data-f]").forEach(sel => map[sel.dataset.f] = sel.value);
    const P0 = E.parseSeries($("scsv").value); serMap = { sig: P0.sig, map, unit: $("sMapUnit").value }; detect(); };
  $("scsv").addEventListener("input", () => { serMap = null; });
  const setScaleNotes = note => document.querySelectorAll(".scaleNote").forEach(el => { el.textContent = note; el.hidden = !note; });
  function detect() {
    const np = +$("np").value, txt = $("scsv").value; let ps = E.parseSeries(txt, { nameplate: np, now: new Date() });
    if (serMap && ps.sig === serMap.sig) ps = E.parseSeries(txt, { nameplate: np, now: new Date(), map: serMap.map, unit: serMap.unit }); else serMap = null;
    const he = +$("he").value, mt = +$("mt").value;
    $("detCard").style.display = "none"; $("recCard").style.display = "none"; SER = null; $("sMapBox").innerHTML = "";
    lastPs = null; runChecks(); setScaleNotes("");
    if (ps.needsMapping) { $("sWarn").innerHTML = ps.warnings.map(w => '<div class="warn">' + esc(w) + "</div>").join(""); $("sMapBox").innerHTML = sMapUi(ps); return; }
    const w = ps.warnings.slice(); if (ps.errors.length) { warnBox("sWarn", ps.errors.concat(w)); return; }
    const factor = E.parseScale($("scale").value);
    if (!(factor > 0)) { warnBox("sWarn", ["The scale factor must be a number above 0, such as 1, 0.6667 or 1/1.5. Nothing was processed."]); return; }
    ps = E.scaleSeries(ps, factor); // a scaled copy: the loaded text and the parsed series stay as they were
    const note = seriesNote(factor); if (note) w.unshift(note); setScaleNotes(note); showPlant();
    lastPs = ps; runChecks();
    if (mt <= 1.2 * he) w.push("Melt threshold (" + mt + " kW) is close to the holding-power estimate (" + he + " kW): holding periods may be detected as melts. Lower the holding estimate or raise the threshold if you see false heats.");
    const det = E.detectClean(ps.p, he, mt), desc = E.describeDetected(ps.p, det, mt, ps.t0);
    w.push(ps.n + " readings (" + (ps.step === 1 ? "1-minute" : ps.step + "-minute") + ") spanning " + Math.round(ps.p.length / 60 * 10) / 10 + " h; " + desc.length + " heat(s) detected at melt threshold " + mt + " kW.");
    warnBox("sWarn", w); if (!desc.length) return;
    SER = { ps, desc, tonnes: desc.map(() => NaN), match: desc.map(() => -1), log: null, issued: null, mt, scaleNote: note };
    $("detCard").style.display = "block"; $("matchNote").textContent = ""; renderDet();
  }
  $("detect").onclick = detect;
  $("scale").addEventListener("input", () => { $("detCard").style.display = "none"; $("recCard").style.display = "none"; SER = null; issuedCtx = null; lastPs = null; runChecks(); setScaleNotes(""); $("sWarn").innerHTML = '<div class="warn">Scale factor changed: press "Detect heats" again.</div>'; });
  $("sfile").onchange = ev => { const f = ev.target.files[0]; if (f) f.text().then(t => { $("scsv").value = t; serMap = null; detect(); }); };
  $("detTbl").oninput = ev => { const i = ev.target.dataset && ev.target.dataset.i; if (i != null && SER) SER.tonnes[+i] = parseFloat(ev.target.value); };
  $("matchBtn").onclick = () => { if (!SER) return; const P = parseLog();
    if (!P.rows.length) { $("matchNote").textContent = "No valid heat log loaded. Paste one in the “Heat log CSV” mode first (or use the synthetic sample series, which also loads a synthetic log)."; return; }
    const mi = E.matchLog(SER.desc, P.rows, +$("dayOff").value || 0); SER.log = P.rows; SER.match = mi; runChecks();
    mi.forEach((j, i) => { if (j >= 0) SER.tonnes[i] = P.rows[j].tonnes; });
    $("matchNote").textContent = "Paired " + mi.filter(j => j >= 0).length + " of " + SER.desc.length + " detected heats to " + P.rows.length + " log rows by time overlap. Check the table; edit tonnes if a pairing is wrong."; renderDet(); };
  let issuedCtx = null;
  $("issue").onclick = () => { if (!SER) return; runChecks();
    const failed = !!CHK && CHK.R.verdict === "FAIL";
    if (failed && !$("ack").checked) { $("matchNote").textContent = "Data checks FAILED. Review them above, or tick “I understand, proceed” to issue receipts marked UNVERIFIED."; return; }
    const set = settings(), ef = set.ef, idx = [];
    if (set.error) { $("matchNote").textContent = set.error + " No receipts until this is fixed (Receipt settings, above)."; return; }
    SER.desc.forEach((d, i) => { if (SER.tonnes[i] > 0) idx.push(i); });
    if (!idx.length) { $("matchNote").textContent = "Enter tonnes for at least one heat (or pair with a heat log) first."; return; }
    const logRow = i => SER.log && SER.match[i] >= 0 ? SER.log[SER.match[i]] : null;
    const dateOf = m => SER.ps.startAbs == null ? E.dayDate($("fpDate").value, m) : new Date((SER.ps.startAbs - SER.ps.t0 + m) * 60000).toISOString().slice(0, 10);
    const heats = idx.map((i, n) => { const d = SER.desc[i], row = logRow(i); return { id: hid(n + 1), start: d.start, end: d.end, s: d.s, e: d.e, tonnes: +SER.tonnes[i].toFixed(3), status: failed ? "UNVERIFIED" : undefined, date: dateOf(d.start), grade: row ? row.grade : "" }; });
    const R = E.seriesReceipts(SER.ps.p, heats, ef, { efLabel: set.efLabel, unc: set.unc, scaleNote: SER.scaleNote }); // captured at issue time, so a later re-match or edit cannot change what an export says about these receipts
    const fp = { verdict: CHK ? CHK.R.verdict : "NOT RUN", rows: R.rows.map((r, n) => { const row = logRow(idx[n]);
      return { id: r.id, heatNo: row ? row.heat : "", grade: heats[n].grade, tonnes: r.tonnes, kwh: r.kwh, perT: r.kwh_per_t, kgPerT: r.kgco2e_per_t, u: r.unc, unverified: failed, hash: R.chain[n].hash, date: heats[n].date }; }) };
    SER.issued = { R, idx, unverified: failed, set, fp, scaleNote: SER.scaleNote }; $("matchNote").textContent = ""; issuedCtx = { chain: R.chain, anchor: R.chain[R.chain.length - 1].hash, scaleNote: SER.scaleNote };
    anchorPanel("anchorP3", { head: issuedCtx.anchor, length: R.chain.length, issuedAt: new Date().toISOString(), efLabel: set.efLabel, scaleNote: SER.scaleNote });
    $("recCard").style.display = "block"; $("expNote2").textContent = failed ? "UNVERIFIED: data checks failed; every payload in this chain carries status UNVERIFIED." : "";
    $("sRec").innerHTML = (failed ? '<div class="warn"><b>UNVERIFIED.</b> Data checks failed; these receipts are marked UNVERIFIED.</div>' : "") + "<table><tr><th>Heat</th><th>Window</th><th>t</th><th>kWh</th><th>kWh/t</th><th>kgCO₂e/t</th><th>Prev hash</th><th>Hash</th></tr>" + R.rows.map(r => "<tr><td>" + r.id + "</td><td>" + abs(r.start) + "–" + abs(r.end) + "</td><td>" + r.tonnes + "</td><td>" + pm(r.kwh, r.unc.kwh) + "</td><td>" + pm(r.kwh_per_t, r.unc.kwh_per_t) + "</td><td>" + pm(r.kgco2e_per_t, r.unc.kgco2e_per_t) + "</td><td class=hash>" + r.prev_hash + "</td><td class=hash>" + r.hash + "</td></tr>").join("") + "</table>";
    // side-by-side vs heat log
    if (SER.log && idx.some(i => SER.match[i] >= 0)) { const C = E.compareLog(R.rows, SER.log, idx.map(i => SER.match[i])); SER.issued.C = C;
      $("cmpBox").innerHTML = '<h2 style="margin-top:14px">Meter series vs heat log (kWh per heat)</h2><div class="row">' + tile(C.pairs.length, "heats compared") + tile(C.mad.toFixed(1) + "%", "mean absolute difference") + "</div>" +
        (plantSeries ? '<p class="note plantLine">' + window.HLPlant.SOURCE_LINE + "</p>" : "") + '<div class="tw"><table><tr><th>Heat</th><th>Meter kWh</th><th>Log kWh</th><th>Difference</th></tr>' + C.pairs.map(p => "<tr><td>" + p.id + "</td><td>" + f1(p.meter) + "</td><td>" + f1(p.log) + "</td><td>" + (p.pct >= 0 ? "+" : "") + p.pct.toFixed(1) + "%</td></tr>").join("") + '</table></div><p class="note">Difference = (meter − log) / log. Positive means the meter series recorded more energy than the log. The meter window may include holding time the log does not.</p>';
    } else $("cmpBox").innerHTML = SER.log ? '<p class="mut">A heat log is loaded but no detected heat in these receipts is paired with it. Use “Pair with heat log by time” to compare.</p>' : '<p class="mut">Load a heat log (Heat log CSV mode) and pair by time to see a side-by-side comparison.</p>';
    // calibration
    const cal = E.calibrate(idx.map(i => ({ tonnes: SER.tonnes[i], meltKwh: SER.desc[i].meltKwh, holdKw: SER.desc[i].holdKw }))), nh = idx.filter(i => SER.desc[i].holdKw != null).length, fin = v => v != null && isFinite(v); SER.issued.cal = cal; SER.issued.nHold = nh;
    $("calBox").innerHTML = (cal.n < 20 ? '<div class="warn">Only ' + cal.n + " heat(s) used; calibration needs 20 or more to be reliable. Treat these as rough.</div>" : "") +
      '<div class="row">' + tile(fin(cal.hold_kw_est) ? f1(cal.hold_kw_est) + " kW" : "n/a", "estimated holding power (median over " + nh + " heats with a hold phase)") + tile(fin(cal.fixed_est) ? f1(cal.fixed_est) + " kWh" : "n/a", "fixed energy per heat (regression intercept)") +
      tile(fin(cal.kwh_per_t_melt_est) ? f1(cal.kwh_per_t_melt_est) + " kWh/t" : "n/a", "melt energy (slope)") + tile(cal.n, "heats used") + "</div>" +
      '<p class="note">Melt energy is regressed on tonnes, so it needs heats of different sizes' + (fin(cal.fixed_est) ? "" : " (not estimable here: fewer than 2 heats or identical tonnes)") + ". Feed these into the Break-even tab’s “Check your own furnace” to see whether scheduling pays.</p>"; };

  // any change to the settings recomputes heat-log receipts and withdraws series receipts, so nothing on screen carries old inputs
  function settingsChanged() {
    const custom = $("efSel").value === "custom"; $("efValBox").style.display = $("efSrcBox").style.display = custom ? "block" : "none";
    if (SER && SER.issued) { $("recCard").style.display = "none"; issuedCtx = null; SER.issued = null; $("matchNote").textContent = "Receipt settings changed: issue the receipts again."; }
    if ($("outCard").style.display !== "none") calc();
  }
  ["efSel", "efVal", "efSrc", "uMeter", "uCt", "uBnd", "uKg", "fpDate"].forEach(id => $(id).addEventListener("input", settingsChanged));
  $("efSel").addEventListener("change", settingsChanged);

  // --- shared export / copy ---
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
  function copyText(t) { // execCommand first: synchronous inside the click, never waits on a permission prompt; Clipboard API (with a timeout) as backup
    try { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); const r = document.execCommand("copy"); ta.remove(); if (r) return Promise.resolve(true); } catch (e) { }
    if (!(navigator.clipboard && navigator.clipboard.writeText)) return Promise.resolve(false);
    return Promise.race([navigator.clipboard.writeText(t).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 2000))]); }
  function wireExport(bExp, bCopy, noteId, get) {
    $(bExp).onclick = () => { const c = get(); if (!c) { $(noteId).textContent = "Nothing to export yet."; return; } download("heatledger_chain.json", E.exportChain(c.chain), "application/json"); $(noteId).textContent = "Exported " + c.chain.length + " heats. Anchor (head hash): " + c.anchor; };
    $(bCopy).onclick = () => { const c = get(); if (!c) { $(noteId).textContent = "Nothing to copy yet."; return; } copyText(c.anchor).then(okk => { $(noteId).textContent = okk ? "Anchor copied: " + c.anchor : "Copy was blocked by the browser. Select the anchor here: " + c.anchor; }); };
  }
  wireExport("expChain", "copyAnchor", "expNote", () => chain ? { chain, anchor } : null);
  wireExport("expChain2", "copyAnchor2", "expNote2", () => issuedCtx);

  // --- synthetic sample series (reference model; not real) ---
  function syntheticSample() {
    const cfg = BASE, hh = i => clock(i);
    for (let seed = 21; seed < 60; seed++) {
      const rng = E.makeRng(seed), pieces = [], log = []; let day = 0;
      for (let k = 0; k < 4; k++) { const { q, d, noise } = E.makeDay(rng), ev = E.evaluate(E.planDP(q, d, cfg), q, d, noise, cfg), p = E.powerSeries(ev.recs, cfg, rng);
        pieces.push(p); ev.recs.forEach((r, n) => log.push({ day: k, s: Math.round(r.start), t: Math.round(Math.max(r.ready, r.last_due)), kg: Math.round(r.tonnes * 1000), kwh: Math.round(r.kwh), hold: r.hold_min > 20 })); }
      const text = "heat,grade,weight_kg,start,tap,kwh,remarks\n" + log.map((r, n) => [n + 1, "SYN", r.kg, hh(r.s), hh(r.t), r.kwh, r.hold ? "long hold" : ""].join(",")).join("\n");
      const P = E.parseHeatLog(text); if (P.rows.length !== log.length || !P.rows.every((r, n) => r.start === log[n].day * 1440 + log[n].s)) continue; // day roll-over must be recoverable from clock times
      const lines = ["timestamp,kw"]; pieces.forEach(p => { for (let i = 0; i < p.length; i++) lines.push(hh(i) + "," + p[i].toFixed(1)); });
      return { series: lines.join("\n"), log: text, seed };
    }
    return null;
  }
  $("sSample").onclick = () => { const S = syntheticSample(); if (!S) { warnBox("sWarn", ["Could not generate a sample."]); return; }
    plantOn = false; plantSeries = false; $("scale").value = "1"; $("scsv").value = S.series; serMap = null; $("csv").value = S.log; $("np").value = 1500; $("mt").value = 200; mtTouched = true; $("he").value = 100; calc(); detect();
    $("sWarn").insertAdjacentHTML("afterbegin", '<div class="warn"><b>SYNTHETIC sample.</b> Four simulated days generated in your browser by the reference model (engine.powerSeries) with nameplate 1500 kW and melt threshold 200 kW; a synthetic heat log was also loaded into the Heat log mode so you can try pairing. No real foundry data.</div>'); };

  $("sGateway").onclick = () => { const G = window.HL_GATEWAY; if (!G) { warnBox("sWarn", ["The gateway sample did not load."]); return; }
    plantSeries = false; showPlant(); $("scale").value = "1"; $("scsv").value = G.csv; serMap = null; $("np").value = 1.5; $("mt").value = 0.8; mtTouched = true; $("he").value = 0.2; detect();
    $("sWarn").insertAdjacentHTML("afterbegin", '<div class="warn"><b>' + esc(G.label) + ".</b> Twenty minutes written by the gateway script while it read a simulated Modbus meter (a software load of about 1.5 kW). Nothing here was measured on a furnace or on any real meter. Nameplate 1.5 kW, melt threshold 0.8 kW and holding estimate 0.2 kW were set for it. The simulator pauses for 2 of every 6 minutes, less than the 6-minute gap the detector needs to split heats, so the run reads as one heat.</div>"); };

  // --- product footprint export (CSV / JSON) ---
  function footprintOf(kind) { // -> {method, csv, json} or null when there are no receipts of that kind
    let x = null;
    if (kind === "meter series") { const I = SER && SER.issued; if (I) x = { verdict: I.fp.verdict, set: I.set, head: I.R.chain[I.R.chain.length - 1].hash, rows: I.fp.rows, scaleNote: I.scaleNote, sourceLine: plantSeries ? window.HLPlant.SOURCE_LINE : "" }; }
    else if (lastRows.length) x = { verdict: "NOT RUN", set: lastSet, head: lastRows[lastRows.length - 1].full, // data checks run on a meter series only
      rows: lastRows.map((g, n) => ({ id: hid(n + 1), heatNo: g.heat, date: g.date, grade: g.grade, tonnes: g.tonnes, kwh: g.kwh, perT: g.perT, kgPerT: g.perT * lastSet.ef, u: g.unc, unverified: false, hash: g.full })) };
    if (!x) return null;
    return Object.assign({ method: kind, rows: x.rows }, E.footprint({ method: kind, verdict: x.verdict, ef: x.set.ef, efLabel: x.set.efLabel, unc: x.set.unc, head: x.head, rows: x.rows, scaleNote: x.scaleNote, sourceLine: x.sourceLine !== undefined ? x.sourceLine : plantOn ? window.HLPlant.SOURCE_LINE : "" }));
  }
  const fpExport = (ext, mime) => () => {
    const kind = $("mSer").style.display !== "none" ? "meter series" : "heat log", f = footprintOf(kind);
    if (!f) { $("fpNote").textContent = kind === "meter series" ? "Issue meter-series receipts first." : "Compute receipts from a heat log first."; return; }
    download("heatledger_footprint_" + kind.replace(/ /g, "_") + "." + ext, ext === "csv" ? bom(f.csv) : f.json, mime);
    $("fpNote").textContent = "Exported " + f.rows.length + " heat(s), method: " + kind + (f.rows.some(r => !r.date) ? ". Dates are blank: enter the date of the first day in Receipt settings, then compute or issue again." : ".");
  };
  $("fpCsv").onclick = fpExport("csv", "text/csv"); $("fpJson").onclick = fpExport("json", "application/json");

  // --- pilot report (opens a self-contained printable page; nothing is uploaded) ---
  $("report").onclick = () => {
    const note = $("repNote"); if (!lastRows.length || !lastStats) { note.textContent = "Compute receipts from a heat log first (Heat log CSV mode), then open the report."; return; }
    const ef = lastSet.ef, d = new Date(), pad = n => String(n).padStart(2, "0"), I = SER && SER.issued;
    const data = { date: d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), source: $("srcLabel").value || "user-supplied heat log, unaudited", ef,
      efSource: lastSet.efLabel, efCustom: lastSet.custom, unc: lastSet.unc, seriesRows: I ? I.R.rows : null, footprints: [footprintOf("heat log"), footprintOf("meter series")].filter(Boolean).map(f => Object.assign(f, { csv: bom(f.csv) })),
      stats: E.logStats(lastRows, ef), rows: lastRows, hasGrade: lastRows.some(r => r.grade), hasRemarks: lastRows.some(r => r.remarks), anchor: lastRows[lastRows.length - 1].full,
      calibration: I && I.cal ? Object.assign({ nHold: I.nHold }, I.cal) : null, comparison: I && I.C && !plantSeries ? I.C : null, seriesAnchor: I ? I.R.chain[I.R.chain.length - 1].hash : null, seriesUnverified: !!(I && I.unverified),
      scaleNote: I ? I.scaleNote : "", notes: (plantOn || plantSeries ? [window.HLPlant.SOURCE_LINE] : []).concat(plantOn ? [PLANT_NOTE] : []), seriesInfo: I ? SER.ps.n + " readings, " + (SER.ps.step === 1 ? "1-minute" : SER.ps.step + "-minute") + ", " + (SER.ps.p.length / 60).toFixed(1) + " h; nameplate " + $("np").value + " kW, melt threshold " + SER.mt + " kW, holding estimate " + $("he").value + " kW; " + I.R.rows.length + " heats receipted" : "" };
    const w = window.open("", "_blank");
    if (!w) { note.textContent = "The browser blocked the new window. Allow pop-ups for this page and try again."; return; }
    w.document.open(); w.document.write(E.reportHtml(data)); w.document.close(); w.focus();
    note.textContent = "Report opened in a new tab. Use its “Print / Save as PDF” button.";
  };

  // ---------- Tab 5, Dashboard (per-day charts from the current dataset; see dashboard.js) ----------
  (function () {
    const D = window.HLDashboard; let demo = null; const prov = { heat: "unset", series: "unset" };
    let plantRows = null; // both Plant A heat logs, with dates from their Date column
    let plantWin = null, plantHeats = 0; // the engine's own window totals for the Plant A analyzer series (data check 2), for the waterfall
    const rowsHeat = () => lastRows.map(g => ({ id: String(g.heat), tonnes: g.tonnes, kwh: g.kwh, start: g.start, hold: g.hold == null ? null : g.hold }));
    const rowsSeries = () => { const I = SER && SER.issued; if (!I) return []; const t0 = SER.ps.t0 || 0; return I.R.rows.map(r => ({ id: r.id, tonnes: r.tonnes, kwh: r.kwh, start: t0 + r.start, hold: null })); };
    const scaleOfSeries = () => (SER && SER.issued ? SER.issued.scaleNote : "");
    // Plant A data keeps its own label; it is not for the user to choose
    const fixedSource = k => k === "plant" || (k === "heat" && plantOn) ? window.HLPlant.SOURCE.log : k === "series" && plantSeries ? window.HLPlant.SOURCE.series : "";
    function dataset() {
      const k = $("dashSrc").value;
      if (k === "demo") { demo = demo || D.syntheticDataset(E, { seed: 3, days: 10 }); return demo; }
      const P = window.HLPlant, fixed = fixedSource(k);
      const ds = k === "plant" ? D.fromRows(plantRows || [], P.SOURCE.log, "Plant A heat logs, 27 Nov to 7 Dec 2026 (dates from the logs)")
        : D.fromRows(k === "heat" ? rowsHeat() : rowsSeries(), fixed || prov[k], k === "heat" ? "Heat log (Your data tab)" : "Meter series (Your data tab)");
      if (k === "series") ds.scaleNote = scaleOfSeries();
      if (fixed) ds.sourceLine = P.SOURCE_LINE;
      return ds;
    }
    function render() {
      const k = $("dashSrc").value, ds = dataset(); $("dashProv").value = k === "demo" ? "synthetic" : fixedSource(k) || prov[k]; $("dashProv").disabled = k === "demo" || !!fixedSource(k);
      const v = D.view(ds, { n: $("dashN").value });
      $("dashInfo").textContent = ds.name + ". Source label: " + v.label + (k === "demo" ? ". Generated here by the engine's own simulator, planner and evaluate; no real data." : (fixedSource(k) ? ". " + window.HLPlant.SOURCE_LINE : ". The label comes from the selection above (set to synthetic when a sample button loaded the data); the Studio cannot check it.") + (v.source === "unset" ? " Choose what this data is: synthetic, plant-reported (anonymised, unaudited) or plant meter (not independently audited)." : ""));
      if (v.scaleNote) $("dashInfo").textContent += " " + v.scaleNote + ".";
      $("dashMsg").innerHTML = v.enough ? "" : '<div class="card"><p role="status"><b>' + v.message + "</b></p>" + (k === "demo" ? "" : '<p class="mut">Load data on the Your data tab first. Days are counted from the heat start times.</p>') + "</div>";
      $("dashCharts").innerHTML = v.charts.map(c => '<div class="card chartcard" role="group" aria-label="' + c.title + '"><h3><span class="prov">' + c.label + "</span> " + c.title + "</h3>" +
        (c.shown ? c.svg + '<p class="note">' + c.caption + '</p><details><summary>Show the numbers</summary><div class="tw">' + c.table + "</div></details>" : '<p role="status" class="mut">' + c.message + "</p>") + "</div>").join("");
      if (plantSeries && plantWin && k !== "demo") { const w = D.waterfall(plantWin, { heats: plantHeats }); if (w) $("dashCharts").insertAdjacentHTML("beforeend", D.waterfallCard(w)); }
      $("dashSave").textContent = v.saving;
      $("dashTable").innerHTML = D.receiptsHtml(v);
    }
    $("dashSrc").onchange = render; $("dashN").oninput = render;
    $("dashProv").onchange = () => { const k = $("dashSrc").value; if (k === "heat" || k === "series") prov[k] = $("dashProv").value; render(); };
    document.querySelector('#tabs button[data-t="t5"]').addEventListener("click", render);
    // sample buttons load SYNTHETIC data; anything typed or loaded from a file starts as SOURCE NOT SET until you choose
    $("sample").addEventListener("click", () => { prov.heat = "synthetic"; });
    $("sSample").addEventListener("click", () => { prov.heat = "synthetic"; prov.series = "synthetic"; });
    $("sGateway").addEventListener("click", () => { prov.series = "synthetic"; });
    $("csv").addEventListener("input", () => { prov.heat = "unset"; }); $("scsv").addEventListener("input", () => { prov.series = "unset"; });
    $("file").addEventListener("change", () => { prov.heat = "unset"; }); $("sfile").addEventListener("change", () => { prov.series = "unset"; });
    window.__dashboardRender = render;

    // ---------- Load Plant A data (files served from the repository's data/plant-a folder; never changed) ----------
    const P = window.HLPlant, f1 = (x, d) => Number(x).toFixed(d === undefined ? 1 : d);
    async function fetchText(name) { const r = await fetch(P.BASE + name, { cache: "no-cache" }); if (!r.ok) throw new Error(name + ": HTTP " + r.status); return r.text(); }
    function plantPanel(A) {
      const t = A.time, s = A.series, row = (a, b) => "<tr><td>" + a + "</td><td>" + b + "</td></tr>";
      const logs = [["27-29 Nov log", A.log1], ["29 Nov-07 Dec log", A.log2], ["Both logs", A.all]];
      return '<div class="warn">Heat logs: <b>plant-supplied, not independently audited</b>. Series: <b>plant-supplied analyzer export (not independently audited)</b>, ' + esc(A.note) + '.</div><p class="plantLine">' + P.SOURCE_LINE + '</p><p class="note">The data checks only flag inconsistencies; they do not show that the data is genuine.</p>' +
        '<div class="tw"><table><tr><th>Heat log</th><th>Heats</th><th>kWh</th><th>t</th><th>kWh/t</th></tr>' + logs.map(l => "<tr><td>" + l[0] + "</td><td>" + l[1].heats + "</td><td>" + f1(l[1].kwh, 0) + "</td><td>" + f1(l[1].tonnes, 2) + "</td><td>" + f1(l[1].kwh_t) + "</td></tr>").join("") + "</table></div>" +
        '<div class="tw"><table>' + row("Analyzer, " + s.rows + " one-minute rows, " + esc(A.note), f1(s.correctedKwh, 0) + " kWh (raw " + f1(s.rawKwh, 0) + " kWh)") +         row("Peak power, " + esc(A.note), f1(s.peakKw, 0) + " kW") +
        row("Current, derived from kVA and voltage (the file has no current column)", "at most " + f1(s.derivedAmps, 0) + " A") + row("Mean power between heats, " + esc(A.note), f1(s.betweenKw) + " kW") +
        row("Melt duration (" + t.durations + " heats)", "mean " + f1(t.durMean) + " min, median " + f1(t.durMedian, 0)) + row("Gap between heats (" + t.gaps + " gaps)", "mean " + f1(t.gapMean) + " min, median " + f1(t.gapMedian, 0) + "; " + t.longGaps.length + " gaps over 4 h are in the log") +
        row('<span class="pill bad">time anomaly</span> left out of duration and gap figures only', t.excluded.join(", ")) + row("Logged holding over 15 min", "27-29 Nov: " + A.hold1.over15.length + " heats; later log: " + A.hold2.over15.length + " heats") + "</table></div>" +
        '<p class="note">Nine data checks on the 29 heats and the analyzer series: ' + A.checks.checks.map(c => c.n + " " + c.status).join(", ") + " (overall " + A.checks.verdict + "). Details are in the meter-series view below.</p>";
    }
    async function loadPlant() {
      const out = $("plantOut"); out.textContent = "Loading…";
      let texts;
      try { texts = { heat1: await fetchText(P.FILES.heat1), heat2: await fetchText(P.FILES.heat2), series: await fetchText(P.FILES.series) }; }
      catch (e) { out.innerHTML = '<div class="warn">Could not load the Plant A files (' + esc(e.message) + ").</div>"; return; }
      const A = P.analyse(E, texts);
      plantWin = A.checks.window; plantHeats = A.checks.heats.length;
      plantOn = true; plantSeries = true; plantRows = A.rows.map(r => ({ id: r.id, tonnes: r.tonnes, kwh: r.kwh, start: r.start, hold: r.hold, anomaly: r.anomaly }));
      $("csv").value = texts.heat1; $("scsv").value = texts.series;
      $("np").value = P.PLANT.rated; $("cap").value = P.PLANT.capacity; $("vnom").value = P.PLANT.vnom; $("mt").value = 100; mtTouched = true; $("he").value = 100; $("dayOff").value = 0;
      $("fpDate").value = P.PLANT.firstDay; $("scale").value = P.SCALE_TEXT; $("srcLabel").value = "Plant A heat log, plant-supplied, not independently audited";
      const h = P.parseHeat(E, texts.heat1); userMap = { sig: h.headers.join(String.fromCharCode(1)), map: P.HEAT_MAP, weightUnit: "kg" }; // same signature parseLog builds
      const s = E.parseSeries(texts.series); serMap = { sig: s.sig, map: P.SERIES_MAP, unit: "kw" };
      calc(); detect(); $("matchBtn").click(); $("issue").click();
      if (!Array.from($("dashSrc").options).some(o => o.value === "plant")) $("dashSrc").add(new Option("Plant A heat logs (both, plant-supplied)", "plant"), 1);
      $("dashSrc").value = "plant";
      out.innerHTML = plantPanel(A);
    }
    $("loadPlant").addEventListener("click", loadPlant);
  })();
})();
