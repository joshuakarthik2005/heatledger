// Operator view logic: same engine and same synthetic day as the Studio's Receipts tab, and the button flow records a heat.
const E = require("./engine.js"), O = require("./operator.js");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; };

// the plan is the Studio's: seed 3, makeDay, planDP, evaluate (the Receipts tab's simulated day)
const day = E.makeDay(E.makeRng(3)), ev = E.evaluate(E.planDP(day.q, day.d, E.BASE), day.q, day.d, day.noise, E.BASE);
const store = mem(), op = O.create({ E, seed: 3, store });
ok(JSON.stringify(op.plan()) === JSON.stringify(ev.recs), "operator plan equals the engine's plan for the Receipts tab's day");

let v = op.view();
ok(v.phase === "waiting" && v.button === "Start" && v.n === 1 && v.of === ev.recs.length, "starts on heat 1 with a Start button");
ok(v.tonnes === ev.recs[0].tonnes.toFixed(1) && v.planned === O.clock(ev.recs[0].start), "shows the planned heat's tonnes and start time");
ok(v.big === "15" && v.unit === "min to start", "countdown: " + v.big + " " + v.unit);
ok(/^Metal waits \d+ min for the pour$/.test(v.status) && v.kind === "wait", "status line: " + v.status);

// button flow: Start, wait, Tapped -> one heat recorded
op.tick(15); v = op.view(); ok(v.big === "0" && v.unit === "start now", "countdown reaches start now");
ok(op.press().action === "start", "Start pressed");
v = op.view(); ok(v.phase === "melting" && v.button === "Tapped" && /min until the metal is ready/.test(v.unit), "button becomes Tapped while melting: " + v.unit);
op.tick(30); // 08:20 + 30 = 08:50, the pour time
const r = op.press();
ok(r.action === "tap" && r.record.heat === "H01" && r.record.tonnes === +ev.recs[0].tonnes.toFixed(2) && r.record.planned_start === "08:20" && r.record.started === "08:20" && r.record.tapped === "08:50" && r.record.synthetic === true, "Tapped records heat H01: " + JSON.stringify(r.record));
ok(op.records().length === 1 && JSON.parse(store.getItem(O.KEY)).records.length === 1, "the heat is saved in the phone's storage");
v = op.view(); ok(v.n === 2 && v.button === "Start", "moves to heat 2");

// resumes from storage (reload, offline)
const again = O.create({ E, seed: 3, store });
ok(again.records().length === 1 && again.view().n === 2, "a reload resumes at heat 2 with the saved heat");

// statuses
const s = O.create({ E, seed: 3, store: null });
s.setNow(ev.recs[0].start + 30); ok(/^Metal will be \d+ min late for the pour$/.test(s.view().status) && s.view().kind === "late", "late start gives a late status: " + s.view().status);
const t = O.create({ E, seed: 3, store: null }); for (let k = 0; k < 3; k++) { t.setNow(ev.recs[k].start); t.press(); t.setNow(ev.recs[k].first_due); t.press(); }
t.setNow(ev.recs[3].start); ok(t.view().status === "On time" && t.view().kind === "ok", "a heat whose metal is ready at the pour is on time: " + t.view().status);
// grouped heat (first and last pour apart) says so
const g = ev.recs.findIndex(x => x.last_due - x.first_due >= 1); const u = O.create({ E, seed: 3, store: null });
for (let k = 0; k < g; k++) { u.setNow(ev.recs[k].start); u.press(); u.setNow(ev.recs[k].first_due); u.press(); }
u.setNow(ev.recs[g].start); ok(/first pour/.test(u.view().status), "a grouped heat names the first pour: " + u.view().status);

// all heats -> done, no button
const w = O.create({ E, seed: 3, store: null }); ev.recs.forEach(x => { w.setNow(x.start); w.press(); w.setNow(x.first_due); w.press(); });
ok(w.view().phase === "done" && w.view().button === "" && w.records().length === ev.recs.length, "after the last heat: done, no button, all heats recorded");
w.reset(); ok(w.records().length === 0 && w.view().n === 1, "restart clears the demo day");

// early-start note: shown only when Start was pressed more than 5 minutes before the planned start
const early = (minus) => { const x = O.create({ E, seed: 3, store: null }); x.setNow(ev.recs[0].start - minus); x.press(); return x.view().early; };
ok(early(15) === true && early(6) === true && early(5) === false && early(0) === false, "early note: 15 and 6 min early yes, 5 and 0 min no");
ok(O.create({ E, seed: 3, store: null }).view().early !== true, "no early note before Start is pressed");
console.log(fail ? fail + " FAILED" : "OPERATOR TESTS PASS");
process.exit(fail ? 1 : 0);
