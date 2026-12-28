# HeatLedger

**Every heat gets an energy-and-carbon receipt.** A live heat view, a melt planner and a tamper-evident receipt for Indian induction foundries.
Submission to the Yuva Yodha Energy Tech Hackathon 2026, Challenge 04 (Smart Manufacturing).

> **Status: all performance numbers here come from a synthetic simulation.** The operator baseline, grade rules, holding power, per-heat overhead and solar profile are assumptions to be replaced with a plant's own data. Field evidence is summarised at the bottom.

![Live heat view replay (simulated heat H01)](heatledger_live_heat_replay.gif)

*Replay of simulated heat H01. The MP4 version is `heatledger_live_heat_replay.mp4`.*

## What is in this repository

| Path | What it is |
|---|---|
| `HeatLedger_problem_statement.md` | The full problem statement, with the break-even disclosure |
| `heatledger_sim.py` | Simulator, exact planner, heat detection, calibration, hash-chained receipts, guardrails and solar scenarios |
| `heatledger_results.json` | Every number quoted in the statement and deck |
| `make_replay.py`, `live_heat_H01.json` | Render the replay clip from the simulated heat |
| `charts/` | Daily kWh/t, one-day schedule, shiftable window and sensitivity charts |
| `heatledger_500kg_real.py` | 500 kg, real-timing scenario (synthetic; holding power unmeasured) |
| `heatledger_500kg.py`, `results/` | 500 kg first version with rated-power melts (synthetic), and result files for both |
| `hardware_kit/` | Planned metering node kit: firmware (written, not built), gateway and simulated meter, docs. Simulated meter only; no furnace data (see "Hardware node") |
| `design/`, `tools/make_design.py` | Architecture, data schema, manager dashboard, operator screen, receipt and live heat view, and verifier screenshots (synthetic chains; `10_` serves an invented log line and says so on the image) |

## Architecture

```mermaid
flowchart LR
  subgraph Plant[At the plant]
    M[Three-phase meter] --> G[Edge gateway] --> D[Heat detector]
  end
  subgraph Cloud[In the cloud]
    L[Ledger: hash-chained receipts]
    PL[Planner: heat sizes, start times, dial]
    A[Anchor: head hash added to a public log, run by hand]
  end
  subgraph People
    O[Operator phone]
    DB[Dashboard]
    B[Buyer or verifier record]
  end
  D --> L
  PF[Pour file: Excel or Tally] --> PL
  L --> PL
  PL --> O
  L --> DB
  L --> B
  L -.-> A
```

## Data schema

| Table | Key fields |
|---|---|
| `meter_reading` | ts, furnace_id, kw, kvar, pf, thd_pct, seq |
| `pour` | pour_id, due_ts, tonnes, alloy, source_ref |
| `plan` | plan_id, heat_seq, pour_ids, tonnes, start_ts, ready_ts, settings_version |
| `site_settings` | capacity_t, melt_kw, hold_kw, fixed_kwh_per_heat, tariff_slots, grid_ef_kgco2e_per_kwh, grid_ef_source, dial_rs_per_late_min |
| `heat` | heat_id, start_ts, melt_end_ts, tap_ts, tonnes_tapped, melt_kwh, hold_kwh, aux_kw_removed, kwh_per_t, rs_per_t, kgco2e_per_t, prev_hash, hash |
| `batch_record` | batch_id, heat_ids, product_code, kwh_total, kgco2e_total, anchor_head_hash (if anchored) |
| `anchor_log_line` | time_utc, head_hash, chain_length, label (one line in `anchors/anchors.log`; the proof is `anchors/proofs/<head_hash>.txt.ots`) |

## Key results (synthetic, 90 calendar days = 78 working days, seed 1)

| Metric | Operator habit | Planned |
|---|---|---|
| Specific energy, kWh/t | 589.8 | 575.7 |
| Holding, hours per day | 4.0 | 1.2 |
| Late pours, minutes per day | 36.2 | 9.3 |
| Grid emissions, kgCO2e/t (0.710 tCO2/MWh, CEA FY 2024-25, provisional) | 418.8 | 408.7 |

Energy saving: 14.2 kWh/t (2.4%); 15.0 +/- 0.6 over 7 seeds; 15.5 with grade rules (4 seeds). Receipt accuracy on simulated curves: mean energy error 1.7%, 95th percentile 5.2%, worst heat 13.6% (100 kW holding); the 50 kW case is 16.6% worst.

**Where scheduling does not pay:** at 50 kW holding the planner saves energy only when per-heat overhead is below roughly 50 kWh; the sensitivity grid goes to -6.5 kWh/t. See section 7 of the problem statement.

**With contracted solar** (grid kgCO2e/t, baseline schedule / solar-aware planner): 150 kW 382.0 / 381.6; 300 kW 360.0 / 359.1; 600 kW 320.9 / 315.3. The cut comes from the solar supply, not from scheduling.

## 500 kg, real-timing scenario (synthetic; holding power unmeasured)

Timing taken only from summary figures of a plant-reported, unaudited log: start-to-tap 85-110 min (mean 94), about 205 kW average during a heat, 15-45 min from tap to next start, 12 heats a day, 465-515 kg charges, about 320 kWh per heat. No log rows are in this repository. Every number in this section is **synthetic; holding power unmeasured**.

The definitions were committed before the first run and have not been changed since. They are in the header of `heatledger_500kg_real.py`. In short: pours are due every 110-130 min; the whole start-to-tap counts as melting; the operator starts the next heat when the drawn 15-45 min gap has passed; the planner starts just in time and does not shift for tariff. Because the log cannot say whether the gap is habit or needed work, or what a planner could know about a heat's duration, all four combinations are shown.

### Plant-reported context (plant-reported, anonymised, unaudited)

The plant describes the gap between heats as mostly work: slag removal, temperature check, sampling and charging. It pours when metal and ladle are ready, and the moulding line sets the pace on busy days. It puts panel power while holding at roughly 30-80 kW.

The "gap is needed work" rows below match this description. Their results are quoted exactly as produced (mean saving in kWh/t, then [lowest seed, highest seed]; synthetic; holding power unmeasured). They are the same for a maximum holding time of 30, 60 and 120 min. The 100 kW column is for reference only. This grid has no 30 or 80 kW column, and nothing here is interpolated.

| Gap is needed work; ... | hold 20 kW | hold 50 kW | hold 100 kW (reference) |
|---|---|---|---|
| planner knows each duration (best case) | +0.54 [+0.37, +0.64]; holding 0.16 to 0.00 h/day; late pours 10.66 to 10.66/day; **receipt-only** | +1.35 [+0.94, +1.59]; holding 0.16 to 0.00 h/day; late pours 10.66 to 10.66/day; **receipt-only** | +2.70 [+1.87, +3.18]; holding 0.16 to 0.00 h/day; late pours 10.66 to 10.66/day; **receipt-only** |
| planner assumes 110 min | +0.01 [+0.00, +0.01]; holding 0.16 to 0.16 h/day; late pours 10.66 to 10.66/day; **receipt-only** | +0.01 [+0.00, +0.02]; holding 0.16 to 0.16 h/day; late pours 10.66 to 10.66/day; **receipt-only** | +0.03 [+0.00, +0.04]; holding 0.16 to 0.16 h/day; late pours 10.66 to 10.66/day; **receipt-only** |

**For a plant like this the tool recommends receipt-only mode.** Nothing in the 20 kW and 50 kW columns pays. Two caveats: the model still has fixed pour times, whereas the plant says it pours when metal and ladle are ready, and 30-80 kW comes from panel readings, not a logged measurement.

**Results, worst news first** (synthetic; holding power unmeasured)

- 6 of 48 cells pay. All of them are at 150 kW and need a planner that knows each heat's duration in advance, which no real planner does.
- A planner that assumes the longest duration (110 min) either uses **more** energy than the operator (down to -48.3 kWh/t, when the gap is habit) or changes almost nothing (when the gap is needed work).
- Under the operator rule 10.66 of 12 pours a day are late (434 late minutes a day). Mean heat plus mean gap is 124 min against 120 min between orders, so these timings do not keep up. This is a weakness of the order assumption or of the operator rule, and it was left as defined.
- Where late pours fall (10.66 to 1.37 a day), it is only because the gap was assumed to be habit that a planner can cut to 15 min. That is the assumption, not a result.
- The maximum holding time (30, 60, 120 min) changes nothing: holding never gets that long here.
- The operator holds only 0.16 h a day, so there is little holding to remove.

Cells: mean saving in kWh/t [lowest seed, highest seed]; holding h/day operator to planner; late pours/day operator to planner. 7 seeds, 78 working days. **receipt-only** marks cells where scheduling does not pay.

### Gap is habit (planner may restart 15 min after tap); planner knows each duration (best case)

synthetic; holding power unmeasured

| Maximum holding | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 30 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 1.37 |
| 60 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 1.37 |
| 120 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 1.37 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 1.37 |

### Gap is habit (planner may restart 15 min after tap); planner assumes 110 min

synthetic; holding power unmeasured

| Maximum holding | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 30 min | -6.44 [-6.68, -6.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -16.10 [-16.69, -15.39]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -32.19 [-33.39, -30.78]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -48.29 [-50.08, -46.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** |
| 60 min | -6.44 [-6.68, -6.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -16.10 [-16.69, -15.39]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -32.19 [-33.39, -30.78]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -48.29 [-50.08, -46.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** |
| 120 min | -6.44 [-6.68, -6.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -16.10 [-16.69, -15.39]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -32.19 [-33.39, -30.78]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** | -48.29 [-50.08, -46.16]; 0.16 to 2.05 h; late 10.66 to 1.37 **receipt-only** |

### Gap is needed work (planner waits it too); planner knows each duration (best case)

synthetic; holding power unmeasured

| Maximum holding | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 30 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 10.66 |
| 60 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 10.66 |
| 120 min | +0.54 [+0.37, +0.64]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +1.35 [+0.94, +1.59]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +2.70 [+1.87, +3.18]; 0.16 to 0.00 h; late 10.66 to 10.66 **receipt-only** | +4.05 [+2.81, +4.77]; 0.16 to 0.00 h; late 10.66 to 10.66 |

### Gap is needed work (planner waits it too); planner assumes 110 min

synthetic; holding power unmeasured

| Maximum holding | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 30 min | +0.01 [+0.00, +0.01]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.01 [+0.00, +0.02]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.03 [+0.00, +0.04]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.04 [+0.01, +0.07]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** |
| 60 min | +0.01 [+0.00, +0.01]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.01 [+0.00, +0.02]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.03 [+0.00, +0.04]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.04 [+0.01, +0.07]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** |
| 120 min | +0.01 [+0.00, +0.01]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.01 [+0.00, +0.02]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.03 [+0.00, +0.04]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** | +0.04 [+0.01, +0.07]; 0.16 to 0.16 h; late 10.66 to 10.66 **receipt-only** |

Reproduce with `python heatledger_500kg_real.py`. Studio: Break-even, "500 kg, real-timing".

**Limit of the parity test.** Python and JavaScript are compared against fixtures written by the Python scripts (`studio/fixtures*.json`), and CI runs only the Node tests. After any change to the Python, rerun the script by hand and commit the new fixtures; CI will not notice otherwise. This applies to both 500 kg scenarios and the 3 t reference.

## 500 kg, rated-power melts: first version (synthetic; holding power unmeasured)

> **This version does not match the real log.** It assumed about 29-minute melts (540 kWh/t at the 550 kW rating). The log shows 85-110 minute heats at about 205 kW. Use the real-timing scenario above; this section is kept for the record. Every number in it is synthetic; holding power unmeasured.

> **Synthetic. Holding power and per-heat overhead are not measured for this furnace**, so both are swept and neither is picked. Capacity (0.5 t), rating (550 kW), 12-14 heats a day, 465-515 kg charges and 600-700 kWh/t are plant-reported and unaudited.

**Read these first** (synthetic; holding power unmeasured).

- With the main assumptions the planner pays in all 16 combinations, but that rests on two other things nobody has measured: the operator has metal ready 10-50 minutes early, and pours are at least 45 minutes apart.
- If the operator already has metal ready only 0-10 minutes early, the planner does not pay at 20 kW holding (+0.7 kWh/t).
- If pours can be 40 minutes apart (less than the longest melt plus tapping), the planner pours later than the operator, and every holding value is receipt-only. With a 5-minute planner step this reaches 1.61 late pours a day.
- Per-heat overhead makes almost no difference to the saving. Each charge is a full heat, so the planner cannot merge or split heats and saves only holding time. Overhead changes the total kWh/t only.
- Only 5 of the 16 combinations give a modelled whole-heat figure inside the reported 600-700 kWh/t.

### Constants

| Constant | Value | How it was chosen |
|---|---|---|
| Capacity; largest charge | 0.5 t; 0.515 t | plant-reported; charges above capacity as reported |
| Melting power | 550 kW | plant-reported rating; melting at the rating is an assumption |
| Heats per day; charge | 12-14; 465-515 kg, uniform | plant-reported ranges; the uniform spread is assumed |
| Melt energy | 540 kWh/t | assumed so a whole heat lands near 650 kWh/t mid-sweep: 650 less 20 (mean unobservable noise, 0-40) less about 82 (40 kWh overhead on 0.49 t) less a few kWh/t of holding. One value for all combinations |
| Holding power; overhead | 20, 50, 100, 150 kW; 0, 40, 90, 120 kWh | swept, not measured |
| Pour times | 07:00-19:00, at least 45 min apart | assumed; 45 is the first multiple of 5 above the longest melt (30.3 min) plus 10 min tapping |
| Operator habit | metal ready 10-50 min before the pour | assumed |
| Planner start step | 1 min | same time resolution as the operator (the 3 t reference uses 10) |
| Tariff, tap time, late penalty, shiftable window, emission factor | as the 3 t reference | assumed |

"Scheduling pays" means: mean saving above 3 kWh/t, no seed negative, and no more pours late (by over half a minute) than the operator.

![500 kg break-even grid, synthetic](results/500kg_breakeven.png)

### Break-even grid: 7 seeds, 78 working days each

Synthetic; holding power unmeasured. Cells show mean saving in kWh/t [lowest seed, highest seed], then whole-heat kWh/t under the operator habit.

| Overhead per heat | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0 kWh | +6.5 [+6.3, +6.9]; 569 (outside band) | +19.1 [+18.5, +19.6]; 581 (outside band) | +39.7 [+38.3, +40.6]; 602 | +59.6 [+57.5, +60.8]; 623 |
| 40 kWh | +5.9 [+5.7, +6.2]; 650 | +19.0 [+18.4, +19.6]; 663 | +38.6 [+37.2, +39.6]; 683 | +59.6 [+57.5, +60.8]; 704 (outside band) |
| 90 kWh | +5.2 [+4.7, +5.7]; 752 (outside band) | +19.0 [+18.4, +19.6]; 765 (outside band) | +38.5 [+37.2, +39.6]; 786 (outside band) | +59.6 [+57.5, +60.8]; 806 (outside band) |
| 120 kWh | +4.8 [+4.3, +5.2]; 814 (outside band) | +19.0 [+18.4, +19.6]; 826 (outside band) | +38.5 [+37.2, +39.6]; 847 (outside band) | +59.6 [+57.5, +60.8]; 867 (outside band) |

Holding hours per day (operator, then planner) and late pours per day (synthetic; holding power unmeasured):

| Overhead per heat | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0 kWh | 2.64 to 0.56 h; late 0.00 to 0.00 | 2.64 to 0.21 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 40 kWh | 2.64 to 0.75 h; late 0.00 to 0.00 | 2.64 to 0.21 h; late 0.00 to 0.00 | 2.64 to 0.17 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 90 kWh | 2.64 to 0.97 h; late 0.00 to 0.00 | 2.64 to 0.22 h; late 0.00 to 0.00 | 2.64 to 0.18 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 120 kWh | 2.64 to 1.10 h; late 0.00 to 0.00 | 2.64 to 0.22 h; late 0.00 to 0.00 | 2.64 to 0.18 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |

### Where it does not pay

![500 kg conditions, synthetic](results/500kg_conditions.png)

Operator habit, overhead 40 kWh (synthetic; holding power unmeasured):

| Metal ready before pour | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0-10 min | +0.7 **receipt-only** | +5.9 | +12.5 | +20.5 |
| 5-25 min | +3.5 | +13.0 | +26.7 | +41.7 |
| 10-50 min | +5.9 | +19.0 | +38.6 | +59.6 |
| 20-70 min | +7.9 | +23.9 | +48.4 | +74.2 |

Pour schedule and planner step, overhead 40 kWh, habit 10-50 min (synthetic; holding power unmeasured). The 40 min / 5 min row is the **first setup tried**: it came out receipt-only because the planner poured late, and the main case was changed to 45 min / 1 min after that was seen.

| Closest pour gap / planner step | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 45 min / 1 min | +5.9; late 0.00/day | +19.0; late 0.00/day | +38.6; late 0.00/day | +59.6; late 0.00/day |
| 45 min / 5 min | +5.2; late 0.00/day | +17.1; late 0.00/day | +35.3; late 0.00/day | +54.8; late 0.00/day |
| 40 min / 1 min | +4.3; late 0.25/day **receipt-only** | +15.0; late 0.25/day **receipt-only** | +30.8; late 0.25/day **receipt-only** | +47.4; late 0.25/day **receipt-only** |
| 40 min / 5 min (first setup tried) | +3.8; late 1.61/day **receipt-only** | +13.7; late 1.61/day **receipt-only** | +28.3; late 1.61/day **receipt-only** | +43.5; late 1.61/day **receipt-only** |

**What to do:** use receipt-only mode until holding power, overhead, how early metal is really ready and how close pours fall have been measured. The grid says what would follow from each value; it does not say which value this furnace has.

Reproduce with `python heatledger_500kg.py` (several minutes). The studio shows the same numbers under Break-even, "500 kg, rated-power melts".

## Run it

```
pip install numpy matplotlib pillow imageio-ffmpeg
python tools/test_anchor.py  # anchor script and append-only log
python heatledger_sim.py     # several minutes; rewrites heatledger_results.json and charts/
python make_replay.py        # renders the replay clip from live_heat_H01.json
```

## Tamper evidence

**Hash chain.** Each receipt's SHA-256 hash covers its payload, which includes the previous receipt's hash. Editing a receipt breaks the chain. Someone who edits one and recomputes every later hash gets a chain that is consistent but ends in a different head hash, so it fails against a head hash recorded earlier.

**External anchoring** records that head hash outside the plant.

1. Wherever the Studio issues receipts, an **Anchor** panel shows the head hash, copies it, and downloads an anchor record (head hash, chain length, issue time from the browser's clock, heat count, emission-factor label). These buttons publish nothing.
2. The repository maintainer runs the `anchor` workflow (GitHub, Actions, "Run workflow") with the head hash, the chain length and an optional label. It runs `tools/anchor.py`, which appends one line (UTC time, head hash, chain length, label) to `anchors/anchors.log` and commits it. The label is public: no foundry or person names. The chain length is public too, and shows how many heats the chain holds.
3. The script also asks the public OpenTimestamps calendars to timestamp `anchors/proofs/<head hash>.txt`, a file holding the 64 characters of the hash. The proof starts as pending; a weekly run upgrades it once a Bitcoin block includes it. If the calendars cannot be reached, the log line is kept and the run warns that no proof was made. Running it again retries and adds a second log line.
4. A buyer pastes the head hash into `studio/verify.html`, which fetches the log from GitHub and shows "Found in anchor log at <time>" or "Not found". If the log cannot be read it says so instead.

**An anchor proves the chain head existed by that time and has not been rewritten since, not that the data are true.** It applies to a chain only if that chain verifies against the same hash.

**What is not covered**

- Anchoring is manual and needs write access to this repository. A foundry cannot anchor by itself, and nothing anchors each shift automatically.
- The time between issuing and anchoring is unprotected: receipts can be changed and reissued before the head is anchored.
- The log is "append-only" by convention and by a test (`python tools/test_anchor.py`) that fails if any commit changed an earlier line. Whoever controls the repository can rewrite its history and defeat that test.
- The time in the log is written by the workflow and the verifier page does not check the OpenTimestamps proof. Only a completed proof, checked with `ots verify` (needs a Bitcoin node), gives a time that does not depend on this repository. A proof shows the hash existed; it cannot show that a log line was not removed.
- The heat-log mode shows an Anchor panel but exports no chain JSON, so a buyer cannot run the chain check in the verifier for those receipts.
- A GitHub copy of the log can lag by a few minutes.

## What a heat log should record

Record these three separately for every heat. Without them, holding cannot be told apart from melting. The pilot report prints the same note.

- **Power-on time**: the clock time power is first applied to this heat's charge.
- **Tap time**: the clock time metal starts to leave the furnace.
- **Holding minutes**: the minutes power stayed on to keep metal hot after it had reached tapping temperature and before tap (0 if none).

## Data checks

HeatLedger Studio, Your data tab, meter-series mode. When the loaded heat log has `meter_before` and `meter_after` (panel-meter kWh), nine read-only checks run on the series before receipts are issued. Each result is PASS, WARN or FAIL, and the overall verdict is the worst one. Nothing edits the data.

| Check | WARN | FAIL |
|---|---|---|
| 1. Series kWh vs panel difference, per heat, after the shift fit (below) | a heat over 6%, or under 25% of heats over 12%; common shift beyond 3 min ("clock offset") | 25% or more of heats over 12%; median ratio before any shift above 1.1, or after the common shift outside 0.9-1.1 ("systematic scale or wiring-point difference") |
| 2. Window total, plus panel total: analyzer kWh from first start to last tap vs last after minus first before | panel total off by over 6%; series more than 6% below the panel sum | panel total off by over 10%; inter-heat power above rated kW or the series peak |
| 3. L1+L2+L3 vs total, within 1% | any reading | over 5% of readings |
| 4. kVA >= kW, PF 0 to 1, kVA x PF vs kW within 3% | any reading | over 5% of readings |
| 5. Peak <= rated x 1.05; voltage within 10% of nominal | any voltage reading outside | peak above limit, or over 5% of voltage readings |
| 6. Phase balance | a share outside 28-38% for 15 minutes or more, or a split that barely moves (std under 0.3 points) | none |
| 7. 1-minute spacing, no future dates, heats inside the series (after the shift of check 1) | gaps, duplicates, other steps, holes inside a heat | future timestamps, heat outside the series |
| 8. Panel chain continuous, kWh = after - before, charge vs capacity | gap over 1 kWh, mismatch, charge over 105% | chain runs backwards, difference of 0 or less, charge over 120% |
| 9. Minutes under 5% of rated vs gaps between heats | power never drops in the gaps | none |

**Common shift in check 1.** One shift d (whole minutes, start and tap together) is taken for the whole run from power on/off edges. For each heat, "on" means above 30% of that heat's own median kW over the logged window; the first and last such minute are compared with the logged start and tap, searching up to 10 minutes either side but not past the middle of the gap to the next logged heat. d is the median of those offsets, clamped to -5..+5 (positive means the analyzer is later than the log). Because it does not use energy, it does not depend on the analyzer's scale. Each heat may then differ from d by at most 2 minutes. The 1.1 upper limit is applied to the median ratio before any shift, and the 0.9-1.1 range again after the common shift. A heat over 12% shows FAIL; the run fails on heats only when 25% or more of compared heats do.

**Panel total in check 2.** When the panel chain is unbroken (each before equals the previous after within 1 kWh), analyzer kWh from the first logged start to the last tap, with no shift, is compared with last after minus first before. Otherwise it is reported as not run and only the window total applies.

Check 7 judges coverage on the shifted window. Checks 2, 8 and 9 use the logged times, so a heat at the very edge of a series can still be left out of check 2 with a WARN.

A check that cannot run (missing column or input) reports WARN. A FAIL verdict disables "Issue receipts" until you tick "I understand, proceed"; the receipts then carry `"status":"UNVERIFIED"` inside the hashed payload, and the verifier shows it. "Download checks report" saves a plain-text copy. A PASS means the two sources agree with each other, not that either meter is calibrated. The thresholds are working choices, not a standard.

## Limits of the checks

The checks flag inconsistency between a meter series and a heat log. **They do not prove that the data is genuine.**

- They cannot detect a consistently wrong CT ratio that the panel meter shares: if both sources are wrong by the same factor, they agree and the checks pass.
- Back-to-back heats show no power on/off edges, so no common shift can be taken (it is left at 0, with a warning).
- A heat-log offset larger than half the gap between heats loses the edges.
- Long holding below 30% of a heat's median kW skews the switch-off edge.
- Random per-heat timing errors up to 4 minutes are often not flagged.
- On very short runs a clock offset moves enough energy across the two ends to affect the panel total.
- The thresholds are working choices tried on synthetic data only, not a standard.

## Uncertainty

Every receipt in the "Your data" tab, and the pilot report, shows kWh ± x, kWh/t ± y and kgCO2e/t ± z. You enter the four inputs. The pre-filled values (1.0%, 1.0%, 2 minutes, 5 kg) are typical starting points, not facts about your plant: take them from your instrument datasheets and your own weighing and logging practice.

| Term | In plain words | Applies to |
|---|---|---|
| Meter accuracy class (%) | How far the energy meter or analyzer may be off | kWh |
| CT or probe accuracy (%) | How far the current transformers or clamp probes may be off | kWh |
| Logging and boundary error (minutes) | How unsure you are about when the heat started and ended. Converted to energy as minutes x the average of the kW at the start and at the end of the heat | kWh |
| Charge-weight error (kg) | How far the recorded metal weight may be off | kWh/t and kgCO2e/t |

The terms are combined in quadrature (square root of the sum of squares), which assumes they are independent. kgCO2e/t carries the same relative uncertainty as kWh/t. A heat log has no power readings, so the heat's average kW (kWh / duration) stands in for the kW at its ends.

**Limits.** The ± figure does not cover systematic error, such as a wrong CT ratio, a probe fitted backwards or on the wrong phase, a wrong meter multiplier, or a scale that always reads high. It does not include any uncertainty in the emission factor. The values are used as entered: no coverage factor or confidence level is claimed, and this is not an accredited uncertainty budget.

**Emission factor.** Choose 0.710 tCO2/MWh (CEA FY2024-25 v21 grid factor, provisional) or a custom factor, which needs a source label from you. The factor, its label and the four inputs are written inside each receipt's hashed payload, so changing any of them changes the hash; the verifier shows them. Tab 1's synthetic demo receipts keep the original payload, to stay identical to the Python reference.

## Product footprint export

Receipts give per-heat electricity energy and electricity-based carbon for buyer Scope 3 / product-footprint requests. EU CBAM counts direct emissions only for iron and steel goods, so grid electricity is not part of the CBAM figure.

"Product footprint export" (Your data tab and pilot report) writes CSV and JSON, one entry per heat: heat id and number, date, grade, charge weight, kWh, kWh/t, emission factor and its label, kgCO2e/t, the uncertainty terms, the UNVERIFIED flag, receipt hash and chain head hash, method (meter series or heat log) and the data-check verdict ("NOT RUN" for heat logs and for series without panel readings). Both start with "Electricity-based footprint (grid). Not a CBAM declaration."

Date and grade, when present, are inside each receipt's hashed payload, and the verifier shows them. The date comes from a dated meter series, or from "Date of the first day" in Receipt settings (a heat log keeps clock times only). The grade of a meter-series receipt comes from the matched heat-log row. Chains made without these fields verify as before.

## Hardware node (planned; simulated meter only)

Planned metering node: firmware written, not built; gateway script and simulated meter (software only). No furnace data.

`hardware_kit/` holds a small planned metering node: ESP32 firmware for a PZEM-004T meter, a Python gateway that polls it over Modbus TCP and writes a 1-minute series CSV for the Studio, a simulated Modbus meter, and docs (bill of materials, wiring, safety, an accuracy test protocol). It was copied in as provided. The only edits since are a one-line note in `hardware_kit/README.md` and in `docs/ACCURACY_TEST_PROTOCOL.md` about the per-minute counter column, and the usage line of `modbus_sim.py` (`--speed` corrected to `--cycle`).

- Firmware: written, not built or tested. No hardware has been built.
- The firmware source is written. Nothing in this repository says it has been compiled or run on hardware.
- **The gateway is tested against a simulated meter only.** No real meter has been read by it. `.github/workflows/gateway.yml` starts `modbus_sim.py` with a 60-second cycle, runs the gateway for 3 minutes, and fails if the CSV has fewer than 3 full-minute rows, a Total_kW outside 0-2 kW, or energy from the rows (Total_kW x 1/60 h, rows 2 onward) that differs from the counter difference (last row minus first) by more than 3 percent (`tools/check_gateway_csv.py`). The 60-second cycle only tests the plumbing. The per-minute `Counter_vs_mean_pct` column is not checked: it is noisy at low load.
- `studio/test_gateway.js` (run in CI) loads the gateway CSVs through `parseSeries` and checks: no errors or warnings, unit kW, 1-minute step, every row read, and the rows' energy within 3 percent of the counter's difference. The kit's 12-row sample and the Studio's 20-row sample both pass.
- **No furnace data comes from this node.** It is for a small test load only, never for a furnace feeder (see `hardware_kit/docs/SAFETY.md`). No hardware or accuracy result is claimed. The accuracy test in `hardware_kit/docs/ACCURACY_TEST_PROTOCOL.md` has not been run.
- **Sample files are SIMULATED:** `hardware_kit/test/gateway_sim_sample.csv` and `studio/samples/SIMULATED_gateway_20min.csv` (made with `modbus_sim.py --cycle 360` and a 20-minute gateway run, rebuilt into `studio/gateway_sample.js` by `tools/make_gateway_sample.py`). In the Studio, Your data, meter series mode, "Load gateway sample (simulated meter)" loads the 20-minute one, labelled "simulated meter, not real data".

**Found while testing**

- The Studio detects **one heat** in the 20-minute sample (a single run of 20 minutes), not several. The simulator's cycle is 4 minutes of melt, then 2 minutes of hold and idle, and the detector only starts a new heat after a pause of more than 6 minutes. The sample shows three simulated melt, hold and idle cycles. It does not match any real heats.
- The energy counter has 1 Wh resolution, so the per-minute `Counter_vs_mean_pct` column jumps when a minute's count rounds up or down (the kit's own sample has rows at 3.1 and 4.1). The cumulative comparison is the one to use. Over short windows at varying load it can still be off: in the 20-minute sample, 4 of the 18 three-row windows differ by more than 3 percent (worst 12 percent), which is why the CI run uses the constant-load 60-second cycle.
- In `hardware_kit/docs/wiring_overview.png` the caption text runs over the ESP32 box (not changed).
- `--minutes N` counts completed rows, so the run takes N to N+1 minutes.

## Plant A data

`data/plant-a/` holds data from one induction foundry whose identity is withheld: two heat logs (**plant-supplied, not independently audited**, 29 + 99 heats) and a 46.9-hour **plant-supplied analyzer export (not independently audited)**. The raw files are unchanged, with checksums. The analyzer values are scaled x0.6667 per the plant's note, not independently checked; the Studio applies that to a copy and says so wherever scaled values appear. See `data/plant-a/README.md` for known limitations, and `docs/plant-a-pilot-report.html` for a one-page summary computed from the files. In the Studio: Your data, "Load Plant A data". The plant also showed its records to us on a video call; details are withheld at the plant's request.

## Field evidence (foundry-reported, anonymised, unaudited)

A 500 kg induction foundry reports 12-14 heats a day and 600-700 kWh/t. An earlier, separate shift log from the same foundry (October 2024) is never pooled with the 128 heats in `data/plant-a/`. Notes from five buyer and compliance conversations all wanted heat- or batch-level energy and carbon data; four named a modest premium in mixed units. The raw notes are withheld to protect the foundry's anonymity, and the log does not validate the simulator.

## User tests

Six usability sessions with known contacts, 21-24 Dec 2026 (3 in person, 3 remote), each with verbal consent, names withheld. Participants: one person from the foundry that supplied the plant data (foundry staff, 14 years), one foundry shift operator from another plant (4 years), one energy or sustainability consultant (6 years), one procurement contact (9 years), one engineer (11 years), one student (1 year). Six tasks were set. Done unaided: tasks 1, 2, 3 and 6, 6 of 6; task 4, 5 of 6; task 5, 4 of 6. Times were stopwatch estimates, roughly 20 to 75 seconds per task. SUS: median 80, mean 80.0, range 60-95 (n = 6; known contacts; not a benchmark). Findings: all six noticed the plant-data label; no one gave an unconditional yes to trusting a receipt, since each answer depended on meter verification, a supervisor sign-off or an audit; the break-even wording and labels were too technical; the difference between a tamper-evident chain and a meter audit was unclear to one tester; 5 of 6 would share a heat log. Requested and not built: native analyzer file import, a buyer verification PDF and JSON export, an operator mobile view, multi-heat comparison export. These sessions test usability, not accuracy or savings. Changes made after testing: a plain-language break-even result and chart labels; a more visible plant-data banner; a note that the receipt chain does not prove the meter reading was correct; a plain line under the per-heat reconciliation warning. Details in docs/user-tests.md. Original session notes and consent records are kept privately and available on request.

## Hardware (public list prices, excluding taxes, not quotes)

Three-phase Modbus meters about INR 2,025-7,000; split-core CTs INR 800-3,200 each; basic 4G Modbus gateways INR 4,000-7,850. Enclosure, cabling and installation are unquoted. CT ratio must be checked against the furnace feeder current.

## What this means for the product

Receipts are the core output. Scheduling is enabled only when the break-even check, using measured holding power and measured per-heat overhead, says it pays. Until both are measured, the tool stays in receipt-only mode.

## Limits

Results are synthetic. Quality is covered for grade mixing and holding time only. CBAM scope for specific castings is unconfirmed. The receipt is data for a verifier, not a verified report.

Anchoring shows that a chain head existed by a certain time and that a chain matching it has not been rewritten since. It does not show that the readings are true. It is run by hand by the repository maintainer; see "Tamper evidence" for what it does not cover.

The plant described its holding power from panel readings it has seen, not from a logged measurement. Start and tap definitions are as the plant stated them.
