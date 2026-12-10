/* Operator view logic. SYNTHETIC demo day from the same engine and the same day as the Studio's Receipts tab
   (seed 3: makeDay, planDP, evaluate). The clock is a demo clock. Nothing is sent anywhere. Does not change the engine. */
(function (root) {
  "use strict";
  var KEY = "hl_operator_v1";

  function clock(m) { m = Math.round(m); return String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(((m % 60) + 60) % 60).padStart(2, "0"); }
  function mins(x) { return Math.max(0, Math.round(x)); }

  // opts: { E, seed, store: {getItem,setItem,removeItem} or null }
  function create(opts) {
    var E = opts.E, seed = opts.seed || 3, store = opts.store || null, cfg = E.BASE;
    var day = E.makeDay(E.makeRng(seed));
    var recs = E.evaluate(E.planDP(day.q, day.d, cfg), day.q, day.d, day.noise, cfg).recs;
    var st = { seed: seed, records: [], phase: "waiting", started: null, now: recs.length ? recs[0].start - 15 : 0 };

    function load() {
      try { var s = store && JSON.parse(store.getItem(KEY) || "null");
        if (s && s.seed === seed && Array.isArray(s.records)) { st.records = s.records; st.now = s.now != null ? s.now : st.now; } } catch (e) { }
      if (st.records.length >= recs.length) st.phase = "done";
    }
    function save() { try { if (store) store.setItem(KEY, JSON.stringify({ seed: seed, records: st.records, now: st.now })); } catch (e) { } }
    load();

    function cur() { return recs[st.records.length]; }

    // projected state of the current heat given when it starts
    function project(r, startAt) {
      var ready = startAt + (r.ready - r.start), late = Math.max(0, ready - r.first_due), hold = Math.max(0, r.first_due - ready); // the wait for the first pour; later pours of a grouped heat come after it
      return { ready: ready, late: late, hold: hold };
    }
    function pourWord(r) { return r.last_due - r.first_due >= 1 ? "the first pour" : "the pour"; }
    function projectedStatus(p, r) {
      if (p.late >= 1) return { text: "Metal will be " + mins(p.late) + " min late for " + pourWord(r), kind: "late" };
      if (p.hold >= 1) return { text: "Metal waits " + mins(p.hold) + " min for " + pourWord(r), kind: "wait" };
      return { text: "On time", kind: "ok" };
    }

    function view() {
      if (st.phase === "done" || !cur()) return { phase: "done", heat: "", big: "Done", unit: "all " + recs.length + " heats recorded", button: "", status: "All heats recorded on this phone", kind: "ok", tonnes: "", planned: "", n: recs.length, of: recs.length };
      var r = cur(), n = st.records.length + 1, v = { phase: st.phase, n: n, of: recs.length, tonnes: r.tonnes.toFixed(1), planned: clock(r.start) };
      v.heat = "Heat " + n + " of " + recs.length;
      if (st.phase === "waiting") {
        var d = r.start - st.now, p = project(r, Math.max(st.now, r.start)), s = projectedStatus(p, r);
        v.big = d > 0.5 ? String(mins(d)) : d > -0.5 ? "0" : String(mins(-d)); v.unit = d > 0.5 ? "min to start" : d > -0.5 ? "start now" : "min past the planned start";
        v.button = "Start"; v.status = s.text; v.kind = s.kind;
      } else {
        var pr = project(r, st.started), left;
        if (st.now < pr.ready) { left = pr.ready - st.now; v.big = String(mins(left)); v.unit = "min until the metal is ready"; var s2 = projectedStatus(pr, r); v.status = s2.text; v.kind = s2.kind; }
        else if (st.now < r.first_due) { left = r.first_due - st.now; v.big = String(mins(left)); v.unit = "min until the pour"; v.status = "Metal ready, waits " + mins(left) + " min for " + pourWord(r); v.kind = "wait"; }
        else { v.big = "0"; v.unit = "pour now"; v.status = st.now - r.first_due >= 1 ? "Pour is " + mins(st.now - r.first_due) + " min past its time" : "Pour due now"; v.kind = st.now - r.first_due >= 1 ? "late" : "ok"; }
        v.button = "Tapped"; v.early = r.start - st.started > 5; // pressed Start more than 5 minutes before the planned start
      }
      return v;
    }

    function tick(deltaMin) { st.now += deltaMin; save(); }
    function setNow(m) { st.now = m; save(); }
    function press() { // the one button
      if (st.phase === "waiting" && cur()) { st.started = st.now; st.phase = "melting"; save(); return { action: "start" }; }
      if (st.phase === "melting" && cur()) {
        var r = cur(), n = st.records.length + 1;
        var rec = { heat: "H" + String(n).padStart(2, "0"), tonnes: +r.tonnes.toFixed(2), planned_start: clock(r.start), started: clock(st.started), tapped: clock(st.now),
          started_min: st.started, tapped_min: st.now, start_minus_plan_min: Math.round(st.started - r.start), synthetic: true, seed: seed, saved_at: new Date().toISOString() };
        st.records.push(rec); st.phase = st.records.length >= recs.length ? "done" : "waiting"; st.started = null; save();
        return { action: "tap", record: rec };
      }
      return { action: "none" };
    }
    function reset() { st.records = []; st.phase = "waiting"; st.started = null; st.now = recs.length ? recs[0].start - 15 : 0; try { if (store) store.removeItem(KEY); } catch (e) { } }
    return { view: view, tick: tick, setNow: setNow, press: press, reset: reset, records: function () { return st.records.slice(); }, plan: function () { return recs.slice(); }, now: function () { return st.now; }, clock: clock };
  }

  var api = { create: create, clock: clock, KEY: KEY };
  if (typeof module === "object" && module.exports) module.exports = api; else root.HLOperator = api;
})(typeof self !== "undefined" ? self : this);
