#!/usr/bin/env python3
"""
500 kg induction foundry scenario (SYNTHETIC DATA), built on the reference simulator.

Capacity, rating, heats per day, charge range and the 600-700 kWh/t band are
plant-reported figures, unaudited. Holding power and per-heat overhead have NOT
been measured for this furnace, so both are swept and no value is preferred.
Everything else is an assumption, listed below.

Run:  python heatledger_500kg.py
Writes results/500kg_results.json, results/500kg_breakeven.png, results/500kg_conditions.png,
studio/data500.js (the numbers the studio shows) and studio/fixtures500.json
(inputs and outputs for the JavaScript parity test).
"""
import functools
import json
import os
from multiprocessing import Pool

import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

import heatledger_sim as sim

ROOT = os.path.dirname(os.path.abspath(__file__))

# ---------------- constants ----------------
# Plant-reported, unaudited.
CAPACITY_T = 0.5                 # furnace capacity
RATED_KW = 550.0                 # rated power
HEATS_PER_DAY = (12, 14)         # per working day
CHARGE_T = (0.465, 0.515)        # charge per heat
REPORTED_KWH_T = (600.0, 700.0)  # specific energy, whole heat

# Assumptions made here.
E_MELT = 540.0         # kWh/t, melting only. Chosen so that a whole heat lands near 650 kWh/t at the middle of the sweep:
                       # 650 - 20 (mean of the unobservable 0-40 kWh/t noise) - about 82 (40 kWh overhead on 0.49 t) - a few
                       # kWh/t of holding = about 540. It is one constant for every combination (it is NOT re-fitted per cell).
POUR_WINDOW = (420, 1140)  # pour-due times spread over 07:00-19:00
MIN_GAP = 45           # minutes between pours due: the first multiple of 5 above the longest melt (30.3 min) plus 10 min tapping,
                       # so that one furnace can meet every pour on time. TIGHT_GAP below shows what happens without that slack.
PLAN_GRID = 1          # planner start-time step, minutes: the same resolution as the operator habit (reference model: 10)
TIGHT_GAP = 40         # sensitivity only: pours closer together than the longest melt plus tapping
TIMING = ((MIN_GAP, PLAN_GRID), (MIN_GAP, 5), (TIGHT_GAP, PLAN_GRID), (TIGHT_GAP, 5))  # (gap, planner step) sensitivity
BUFFER = (10, 50)      # operator habit: metal ready this many minutes before the pour is due

# Each pour-due item is one furnace charge: charges of 465-515 kg are already full heats, so neither the operator
# nor the planner can merge or split them. The planner can only choose when each melt starts.
PRESET = dict(sim.BASE, cap=CAPACITY_T, cap_max=CHARGE_T[1], p_melt=RATED_KW, e_melt=E_MELT, grid=PLAN_GRID,
              buf_lo=BUFFER[0], buf_hi=BUFFER[1], hold_kw=None, fixed=None)

HOLDS = (20, 50, 100, 150)      # holding power sweep, kW
FIXEDS = (0, 40, 90, 120)       # per-heat overhead sweep, kWh
BUFFERS = ((0, 10), (5, 25), (10, 50), (20, 70))  # operator-habit sensitivity (the habit is also unmeasured)
SEEDS = tuple(range(1, 8))      # 7 seeds
DAYS = 90                       # calendar days = 78 working days
PAYS_ABOVE = 3.0                # kWh/t; the studio's existing "scheduling pays" threshold


def make_day_500(rng, gap=MIN_GAP):
    n = int(rng.integers(HEATS_PER_DAY[0], HEATS_PER_DAY[1] + 1))
    q = [round(float(x), 3) for x in rng.uniform(CHARGE_T[0], CHARGE_T[1], n)]
    d = np.sort(np.round(rng.uniform(POUR_WINDOW[0], POUR_WINDOW[1], n) / 5) * 5)
    for k in range(1, n):
        d[k] = max(d[k], d[k - 1] + gap)
    noise = float(rng.uniform(0, 40))
    return q, [float(x) for x in d], noise


def config(hold, fixed, buf=BUFFER, grid=PLAN_GRID):
    return dict(PRESET, hold_kw=float(hold), fixed=float(fixed), buf_lo=buf[0], buf_hi=buf[1], grid=grid)


def one_run(job):
    hold, fixed, buf, seed, timing = job
    cfg = config(hold, fixed, buf, timing[1])
    out = sim.simulate(DAYS, seed, cfg, day_fn=functools.partial(make_day_500, gap=timing[0]))
    s = sim.summarize(out, cfg)
    late = lambda k: float(np.mean([sum(r["ready"] - r["first_due"] > 0.5 for r in o[k]["recs"]) for o in out]))
    return dict(hold=hold, fixed=fixed, buf=buf, timing=timing, seed=seed, days=s["days"], save=float(s["save_kwh_t"]),
                kwh_t_b=float(s["b"]["kwh_t"]), kwh_t_p=float(s["p"]["kwh_t"]),
                hold_h_b=float(s["b"]["hold_h_day"]), hold_h_p=float(s["p"]["hold_h_day"]),
                late_n_b=late("b"), late_n_p=late("p"),
                late_min_b=float(s["b"]["late_min_day"]), late_min_p=float(s["p"]["late_min_day"]),
                heats=float(s["b"]["heats_day"]))


def aggregate(runs):
    m = lambda k: float(np.mean([r[k] for r in runs]))
    saves = [r["save"] for r in runs]
    c = dict(hold_kw=runs[0]["hold"], fixed_kwh=runs[0]["fixed"], save_mean=float(np.mean(saves)),
             save_min=min(saves), save_max=max(saves), kwh_t_habit=m("kwh_t_b"), kwh_t_planned=m("kwh_t_p"),
             hold_h_habit=m("hold_h_b"), hold_h_planned=m("hold_h_p"),
             late_pours_habit=m("late_n_b"), late_pours_planned=m("late_n_p"),
             late_min_habit=m("late_min_b"), late_min_planned=m("late_min_p"), heats_day=m("heats"))
    c["in_reported_band"] = REPORTED_KWH_T[0] <= c["kwh_t_habit"] <= REPORTED_KWH_T[1]
    # "later" means more pours more than half a minute late (above 1 extra in 200 days); minutes are reported alongside
    later = c["late_pours_planned"] > c["late_pours_habit"] + 0.005
    c["pays"] = bool(c["save_mean"] > PAYS_ABOVE and c["save_min"] > 0 and not later)
    c["planner_later"] = bool(later)
    c["recommend"] = "planner" if c["pays"] else "receipt-only"
    return c


def chart(cells, path):
    fig, ax = plt.subplots(figsize=(10.5, 6.6))
    for i, f in enumerate(FIXEDS):
        for j, h in enumerate(HOLDS):
            c = cells[i][j]
            colour = "#bfe3cf" if c["pays"] else "#f3c9c0"
            ax.add_patch(Rectangle((j, i), 1, 1, facecolor=colour, edgecolor="white", lw=2))
            if not c["in_reported_band"]:
                ax.add_patch(Rectangle((j, i), 1, 1, fill=False, hatch="//", edgecolor="#00000030", lw=0))
            ax.text(j + .5, i + .27, f"{c['save_mean']:+.1f} kWh/t", ha="center", va="center", fontsize=13, weight="bold")
            ax.text(j + .5, i + .48, f"seeds {c['save_min']:+.1f} to {c['save_max']:+.1f}", ha="center", va="center", fontsize=8.5)
            ax.text(j + .5, i + .65, "scheduling pays" if c["pays"] else "RECEIPT-ONLY", ha="center", va="center", fontsize=9.5)
            ax.text(j + .5, i + .83, f"habit {c['kwh_t_habit']:.0f} kWh/t" + ("" if c["in_reported_band"] else " (outside 600-700)"),
                    ha="center", va="center", fontsize=7.5)
    ax.set_xlim(0, len(HOLDS)); ax.set_ylim(len(FIXEDS), 0)
    ax.set_xticks([j + .5 for j in range(len(HOLDS))]); ax.set_xticklabels([f"{h} kW" for h in HOLDS])
    ax.set_yticks([i + .5 for i in range(len(FIXEDS))]); ax.set_yticklabels([f"{f} kWh" for f in FIXEDS])
    ax.set_xlabel("Holding power (NOT measured for this furnace)")
    ax.set_ylabel("Overhead per heat (NOT measured for this furnace)")
    ax.set_title("500 kg, rated-power melts (synthetic; holding power unmeasured)\n"
                 "7 seeds x 78 working days; hatched = modelled energy outside the plant-reported 600-700 kWh/t", fontsize=10.5, loc="left")
    ax.tick_params(length=0)
    for s in ax.spines.values():
        s.set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=160)
    plt.close(fig)


def conditions_chart(habit, timing, path):
    """Where the planner does not pay: depends on how the operator works and how tight the pour schedule is."""
    fig, axes = plt.subplots(2, 1, figsize=(10.5, 7))
    panels = ((axes[0], [(f"ready {r['buffer_min']} min early", r["cells"]) for r in habit], "How early the operator has metal ready (pours 45 min apart, planner step 1 min)"),
              (axes[1], [(f"gap {r['min_gap']} / step {r['plan_step']} min", r["cells"]) for r in timing], "Closest pour gap / planner start step (operator ready 10-50 min early)"))
    for ax, rows, title in panels:
        for i, (_, cells) in enumerate(rows):
            for j, c in enumerate(cells):
                ax.add_patch(Rectangle((j, i), 1, 1, facecolor="#bfe3cf" if c["pays"] else "#f3c9c0", edgecolor="white", lw=2))
                ax.text(j + .5, i + .36, f"{c['save_mean']:+.1f} kWh/t", ha="center", va="center", fontsize=11, weight="bold")
                ax.text(j + .5, i + .72, "scheduling pays" if c["pays"] else ("RECEIPT-ONLY: pours later" if c["planner_later"] else "RECEIPT-ONLY"), ha="center", va="center", fontsize=8)
        ax.set_xlim(0, len(HOLDS)); ax.set_ylim(len(rows), 0)
        ax.set_xticks([j + .5 for j in range(len(HOLDS))]); ax.set_xticklabels([f"hold {h} kW" for h in HOLDS])
        ax.set_yticks([i + .5 for i in range(len(rows))]); ax.set_yticklabels([r[0] for r in rows])
        ax.set_title(title, fontsize=10, loc="left"); ax.tick_params(length=0)
        for s in ax.spines.values():
            s.set_visible(False)
    fig.suptitle("500 kg, rated-power melts (synthetic; holding power unmeasured), overhead 40 kWh. Habit and schedule also unmeasured.", fontsize=10.5, x=0.02, ha="left")
    fig.tight_layout()
    fig.savefig(path, dpi=160)
    plt.close(fig)


def fixtures():
    """Fixed inputs and the Python outputs, for the JavaScript parity test."""
    out = []
    combos = [(h, f) for f in FIXEDS for h in HOLDS]
    rng = np.random.default_rng(500)
    for k, (h, f) in enumerate(combos):
        cfg = config(h, f)
        q, d, noise = make_day_500(rng)
        heats = sim.plan_dp(q, d, cfg)
        ev = sim.evaluate(heats, q, d, noise, cfg)
        base = sim.baseline_plan(q, d, np.random.default_rng(k), cfg)
        eb = sim.evaluate(base, q, d, noise, cfg)
        out.append(dict(hold_kw=h, fixed=f, q=q, d=d, noise=noise, plan=[list(x) for x in heats],
                        plan_kwh=float(ev["kwh"]), plan_cost=float(ev["cost"]), plan_late=float(ev["late"]), plan_hold_h=float(ev["hold_h"]),
                        base=[[int(i), int(j), float(s)] for i, j, s in base], base_kwh=float(eb["kwh"]), base_cost=float(eb["cost"]),
                        base_late=float(eb["late"]), base_hold_h=float(eb["hold_h"])))
    return out


def constants():
    keys = ("cap", "cap_max", "p_melt", "e_melt", "grid", "buf_lo", "buf_hi", "lead", "late_pen", "tap", "tariff", "ef")
    return dict({k: PRESET[k] for k in keys}, pour_from=POUR_WINDOW[0], pour_to=POUR_WINDOW[1], min_gap=MIN_GAP,
                heats_lo=HEATS_PER_DAY[0], heats_hi=HEATS_PER_DAY[1], charge_lo=CHARGE_T[0], charge_hi=CHARGE_T[1])


def main():
    main_timing = TIMING[0]
    jobs = [(h, f, BUFFER, s, main_timing) for f in FIXEDS for h in HOLDS for s in SEEDS]
    jobs += [(h, 40, b, s, main_timing) for b in BUFFERS for h in HOLDS for s in SEEDS if b != BUFFER]
    jobs += [(h, 40, BUFFER, s, t) for t in TIMING[1:] for h in HOLDS for s in SEEDS]
    with Pool(min(6, os.cpu_count() or 1)) as pool:  # each worker needs a few hundred MB
        runs = pool.map(one_run, jobs, chunksize=1)
    pick = lambda h, f, b, t=main_timing: aggregate([r for r in runs if (r["hold"], r["fixed"], r["buf"], r["timing"]) == (h, f, b, t)])
    cells = [[pick(h, f, BUFFER) for h in HOLDS] for f in FIXEDS]
    habit = [dict(buffer_min=f"{b[0]}-{b[1]}", cells=[pick(h, 40, b) for h in HOLDS]) for b in BUFFERS]
    timing = [dict(min_gap=t[0], plan_step=t[1], cells=[pick(h, 40, BUFFER, t) for h in HOLDS]) for t in TIMING]
    res = dict(timing_sensitivity_fixed40=timing, label="SYNTHETIC. Holding power and per-heat overhead are unmeasured for this furnace.",
               constants=constants(), holds_kw=list(HOLDS), fixed_kwh=list(FIXEDS), seeds=len(SEEDS),
               working_days=runs[0]["days"], pays_above_kwh_t=PAYS_ABOVE, grid=cells, operator_habit_sensitivity_fixed40=habit)
    os.makedirs(os.path.join(ROOT, "results"), exist_ok=True)
    with open(os.path.join(ROOT, "results", "500kg_results.json"), "w", newline="\n") as fh:
        json.dump(res, fh, indent=1)
    with open(os.path.join(ROOT, "studio", "data500.js"), "w", newline="\n") as fh:
        fh.write("/* Generated by heatledger_500kg.py. SYNTHETIC. Do not edit by hand. */\n")
        fh.write("(function (root) { var d = " + json.dumps(res, separators=(",", ":")) +
                 ';\n  if (typeof module === "object" && module.exports) module.exports = d; else root.HL500 = d; })(typeof self !== "undefined" ? self : this);\n')
    with open(os.path.join(ROOT, "studio", "fixtures500.json"), "w", newline="\n") as fh:
        json.dump(dict(constants=constants(), days=fixtures()), fh)
    chart(cells, os.path.join(ROOT, "results", "500kg_breakeven.png"))
    conditions_chart(habit, timing, os.path.join(ROOT, "results", "500kg_conditions.png"))
    for row in cells:
        for c in row:
            print("fixed %3d hold %3d | save %+6.1f [%+6.1f %+6.1f] | habit %5.0f planned %5.0f kWh/t | hold h/day %4.2f -> %4.2f | late pours/day %4.2f -> %4.2f | late min/day %5.1f -> %5.1f | band %s | %s"
                  % (c["fixed_kwh"], c["hold_kw"], c["save_mean"], c["save_min"], c["save_max"], c["kwh_t_habit"], c["kwh_t_planned"],
                     c["hold_h_habit"], c["hold_h_planned"], c["late_pours_habit"], c["late_pours_planned"], c["late_min_habit"],
                     c["late_min_planned"], "yes" if c["in_reported_band"] else "NO ", c["recommend"]))
    print("operator habit sensitivity (overhead 40 kWh):")
    for r in habit:
        print("  buffer %6s |" % r["buffer_min"], " ".join("hold %3d: %+6.1f %s" % (c["hold_kw"], c["save_mean"], "pays" if c["pays"] else "RECEIPT-ONLY") for c in r["cells"]))
    print("timing sensitivity (overhead 40 kWh, habit buffer 10-50):")
    for r in timing:
        print("  gap %d step %d |" % (r["min_gap"], r["plan_step"]), " ".join("hold %3d: %+6.1f late pours %.2f->%.2f %s" % (c["hold_kw"], c["save_mean"], c["late_pours_habit"], c["late_pours_planned"], "pays" if c["pays"] else "RECEIPT-ONLY") for c in r["cells"]))
    print("working days", res["working_days"], "heats/day", round(cells[0][0]["heats_day"], 2))


if __name__ == "__main__":
    main()
