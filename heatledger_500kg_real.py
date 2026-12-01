#!/usr/bin/env python3
"""
"500 kg, real-timing" scenario (SYNTHETIC; holding power unmeasured).

The timing comes only from summary figures of a plant-reported, unaudited log.
No log rows are used. THE DEFINITIONS BELOW WERE FIXED AND COMMITTED BEFORE THE
FIRST RUN. If one is ever changed, publish the results of both versions.

Reported figures
  start-to-tap 85-110 min (mean 94); average power during a heat about 205 kW
  (power-limited, about 37% of the 550 kW rating); gap from tap to the next
  start 15-45 min; cycle about 120 min; 12 heats a day; charge 465-515 kg;
  about 320 kWh per heat.

How they are turned into a model (all of this is assumption)
  Heat duration      triangular(85, 87, 110), which has mean 94; whole minutes; independent of charge.
  Heat energy        205 kW x duration (mean about 321 kWh). The whole start-to-tap is treated as melting:
                     the log does not separate holding. No extra per-heat overhead or noise is added.
  Charge             uniform 0.465-0.515 t.
  Gap                uniform 15-45 whole minutes, drawn once per heat.
  Orders             12 a day; spacing between pours due uniform 110-130 whole minutes (mean 120 =
                     24 h / 12), so the furnace can only just keep up. Each day starts as if a pour had just
                     been tapped on time at minute 0; the first pour is due one spacing later.
  Pour               tapped when due, or as soon as the metal is ready if that is later.
  Holding            from ready to tap, at the swept holding power. Late = ready more than 0.5 min after due.
  Maximum holding    30, 60 or 120 min (assumption). Neither policy may start so early that holding exceeds it.
  Operator habit     starts the next heat when the drawn gap after the previous tap has passed.
  Planner            just in time: starts at the later of "earliest allowed" and "pour due minus the duration
                     it assumes". With one full charge per pour there is nothing to group, and this gives the
                     least holding without adding lateness. It does not shift heats to cheaper tariff hours.

Two things the log cannot tell us, so all four combinations are reported and none is picked
  Is the gap habit or needed work?
    "habit":  the planner may restart 15 min after a tap (the shortest reported gap).
    "needed": the planner must wait the same drawn gap as the operator.
  What does the planner know about a heat's duration?
    "foresight": the actual duration (a best case no real planner has).
    "cautious":  assumes the longest reported duration, 110 min.

"Scheduling pays" (same rule as the other 500 kg scenario): mean saving above 3 kWh/t, no seed negative, and
no more late pours per day than the operator (0.005 tolerance). Otherwise: receipt-only.
Seven seeds, 90 calendar days = 78 working days (Sundays off), same days for every combination.

Run:  python heatledger_500kg_real.py
Writes results/500kg_real_results.json, studio/data500real.js and studio/fixtures500real.json.
"""
import json
import os

import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))

POWER_KW = 205.0
DURATION = (85, 87, 110)   # triangular low, mode, high (minutes)
CHARGE_T = (0.465, 0.515)
GAP = (15, 45)
SPACING = (110, 130)
HEATS = 12
LATE_ABOVE = 0.5
HOLDS = (20, 50, 100, 150)
MAXHOLDS = (30, 60, 120)
TURNS = ("habit", "needed")
KNOWS = ("foresight", "cautious")
SEEDS = tuple(range(1, 8))
DAYS = 90
PAYS_ABOVE = 3.0


def make_day(rng):
    dur = [int(round(float(x))) for x in rng.triangular(DURATION[0], DURATION[1], DURATION[2], HEATS)]
    q = [round(float(x), 3) for x in rng.uniform(CHARGE_T[0], CHARGE_T[1], HEATS)]
    due = [int(x) for x in np.cumsum(rng.integers(SPACING[0], SPACING[1] + 1, HEATS))]
    gap = [int(x) for x in rng.integers(GAP[0], GAP[1] + 1, HEATS)]
    return dict(dur=dur, q=q, due=due, gap=gap)


def run_day(day, maxhold, policy, turn="habit", knows="foresight"):
    """policy is "operator" or "planner". Returns holding minutes, late pours and minutes, and the starts."""
    free = 0.0
    hold = late_min = 0.0
    late = 0
    starts = []
    for dur, due, gap in zip(day["dur"], day["due"], day["gap"]):
        if policy == "operator":
            s = max(free + gap, due - dur - maxhold)
        else:
            earliest = free + (GAP[0] if turn == "habit" else gap)
            assumed = dur if knows == "foresight" else DURATION[2]
            s = max(earliest, due - assumed, due - dur - maxhold)
        ready = s + dur
        tap = max(ready, due)
        hold += tap - ready
        late_min += max(0.0, ready - due)
        late += int(ready - due > LATE_ABOVE)
        starts.append(s)
        free = tap
    return dict(hold_min=hold, late=late, late_min=late_min, starts=starts)


def days_for(seed):
    rng = np.random.default_rng(seed)
    return [make_day(rng) for d in range(DAYS) if d % 7 != 6]


def study(days, hold_kw, maxhold, turn, knows):
    t = sum(sum(d["q"]) for d in days)
    melt = sum(POWER_KW * sum(d["dur"]) / 60.0 for d in days)
    r = {}
    for key, policy in (("b", "operator"), ("p", "planner")):
        res = [run_day(d, maxhold, policy, turn, knows) for d in days]
        kwh = melt + hold_kw * sum(x["hold_min"] for x in res) / 60.0
        r[key] = dict(kwh_t=kwh / t, hold_h=float(np.mean([x["hold_min"] / 60.0 for x in res])),
                      late=float(np.mean([x["late"] for x in res])), late_min=float(np.mean([x["late_min"] for x in res])))
    r["save"] = r["b"]["kwh_t"] - r["p"]["kwh_t"]
    return r


def cell(per_seed_days, hold_kw, maxhold, turn, knows):
    rs = [study(days, hold_kw, maxhold, turn, knows) for days in per_seed_days]
    m = lambda k, f: float(np.mean([x[k][f] for x in rs]))
    saves = [x["save"] for x in rs]
    c = dict(hold_kw=hold_kw, max_hold_min=maxhold, save_mean=float(np.mean(saves)), save_min=min(saves), save_max=max(saves),
             kwh_t_habit=m("b", "kwh_t"), kwh_t_planned=m("p", "kwh_t"), hold_h_habit=m("b", "hold_h"), hold_h_planned=m("p", "hold_h"),
             late_pours_habit=m("b", "late"), late_pours_planned=m("p", "late"),
             late_min_habit=m("b", "late_min"), late_min_planned=m("p", "late_min"))
    later = c["late_pours_planned"] > c["late_pours_habit"] + 0.005
    c["planner_later"] = bool(later)
    c["pays"] = bool(c["save_mean"] > PAYS_ABOVE and c["save_min"] > 0 and not later)
    return c


def constants():
    return dict(power_kw=POWER_KW, dur_lo=DURATION[0], dur_mode=DURATION[1], dur_hi=DURATION[2], charge_lo=CHARGE_T[0],
                charge_hi=CHARGE_T[1], gap_lo=GAP[0], gap_hi=GAP[1], spacing_lo=SPACING[0], spacing_hi=SPACING[1],
                heats=HEATS, late_above=LATE_ABOVE)


def fixtures():
    """Fixed days and the Python outputs for the JavaScript parity test. The last day has wide order spacing,
    which no scenario day has, so that the maximum holding time actually binds."""
    rng = np.random.default_rng(205)
    days = [make_day(rng) for _ in range(6)]
    wide = make_day(rng)
    wide["due"] = [300 * (k + 1) for k in range(HEATS)]
    days.append(wide)
    out = []
    for d in days:
        runs = []
        for mh in MAXHOLDS:
            runs.append(dict(max_hold=mh, policy="operator", turn="habit", knows="foresight", out=run_day(d, mh, "operator")))
            for turn in TURNS:
                for knows in KNOWS:
                    runs.append(dict(max_hold=mh, policy="planner", turn=turn, knows=knows, out=run_day(d, mh, "planner", turn, knows)))
        out.append(dict(day=d, runs=runs))
    return out


def main():
    per_seed = [days_for(s) for s in SEEDS]
    variants = [dict(turn=turn, knows=knows, grid=[[cell(per_seed, h, mh, turn, knows) for h in HOLDS] for mh in MAXHOLDS])
                for turn in TURNS for knows in KNOWS]
    every = [d for days in per_seed for d in days]
    mean_dur = float(np.mean([x for d in every for x in d["dur"]]))
    res = dict(label="SYNTHETIC; holding power unmeasured", constants=constants(), holds_kw=list(HOLDS),
               max_hold_min=list(MAXHOLDS), seeds=len(SEEDS), working_days=len(per_seed[0]), pays_above_kwh_t=PAYS_ABOVE,
               mean_duration_min=mean_dur, mean_energy_kwh_per_heat=POWER_KW * mean_dur / 60.0, variants=variants)
    os.makedirs(os.path.join(ROOT, "results"), exist_ok=True)
    with open(os.path.join(ROOT, "results", "500kg_real_results.json"), "w", newline="\n") as fh:
        json.dump(res, fh, indent=1)
    with open(os.path.join(ROOT, "studio", "data500real.js"), "w", newline="\n") as fh:
        fh.write("/* Generated by heatledger_500kg_real.py. SYNTHETIC; holding power unmeasured. Do not edit by hand. */\n")
        fh.write("(function (root) { var d = " + json.dumps(res, separators=(",", ":")) +
                 ';\n  if (typeof module === "object" && module.exports) module.exports = d; else root.HL500R = d; })(typeof self !== "undefined" ? self : this);\n')
    with open(os.path.join(ROOT, "studio", "fixtures500real.json"), "w", newline="\n") as fh:
        json.dump(dict(constants=constants(), days=fixtures()), fh)
    print("mean duration %.2f min, mean energy %.1f kWh/heat, %d working days" % (mean_dur, res["mean_energy_kwh_per_heat"], res["working_days"]))
    for v in variants:
        print("--- gap is %s / planner %s" % (v["turn"], v["knows"]))
        for row in v["grid"]:
            for c in row:
                print("max hold %3d hold %3d kW | save %+7.2f [%+7.2f %+7.2f] | kWh/t %.1f | hold h/day %.2f -> %.2f | late pours/day %.2f -> %.2f | late min/day %.1f -> %.1f | %s"
                      % (c["max_hold_min"], c["hold_kw"], c["save_mean"], c["save_min"], c["save_max"], c["kwh_t_habit"], c["hold_h_habit"],
                         c["hold_h_planned"], c["late_pours_habit"], c["late_pours_planned"], c["late_min_habit"], c["late_min_planned"],
                         "pays" if c["pays"] else "RECEIPT-ONLY"))


if __name__ == "__main__":
    main()
