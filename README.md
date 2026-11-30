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
| `heatledger_500kg.py`, `results/` | 500 kg foundry scenario (synthetic): sweep, break-even grid and results |
| `design/` | Architecture, data schema, manager dashboard, operator screen, receipt and live heat view, and verifier screenshots (synthetic chains) |

## Architecture

```mermaid
flowchart LR
  subgraph Plant[At the plant]
    M[Three-phase meter] --> G[Edge gateway] --> D[Heat detector]
  end
  subgraph Cloud[In the cloud]
    L[Ledger: hash-chained receipts]
    PL[Planner: heat sizes, start times, dial]
    A[Anchor: head hash posted outside the foundry]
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
| `batch_record` | batch_id, heat_ids, product_code, kwh_total, kgco2e_total, anchor_id |
| `anchor` | anchor_id, posted_ts, head_hash, heat_count, channel |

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

## 500 kg foundry scenario (SYNTHETIC)

> **Synthetic. Holding power and per-heat overhead are not measured for this furnace**, so both are swept and neither is picked. Capacity (0.5 t), rating (550 kW), 12-14 heats a day, 465-515 kg charges and 600-700 kWh/t are plant-reported and unaudited.

**Read these first.**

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

Cells show mean saving in kWh/t [lowest seed, highest seed], then whole-heat kWh/t under the operator habit.

| Overhead per heat | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0 kWh | +6.5 [+6.3, +6.9]; 569 (outside band) | +19.1 [+18.5, +19.6]; 581 (outside band) | +39.7 [+38.3, +40.6]; 602 | +59.6 [+57.5, +60.8]; 623 |
| 40 kWh | +5.9 [+5.7, +6.2]; 650 | +19.0 [+18.4, +19.6]; 663 | +38.6 [+37.2, +39.6]; 683 | +59.6 [+57.5, +60.8]; 704 (outside band) |
| 90 kWh | +5.2 [+4.7, +5.7]; 752 (outside band) | +19.0 [+18.4, +19.6]; 765 (outside band) | +38.5 [+37.2, +39.6]; 786 (outside band) | +59.6 [+57.5, +60.8]; 806 (outside band) |
| 120 kWh | +4.8 [+4.3, +5.2]; 814 (outside band) | +19.0 [+18.4, +19.6]; 826 (outside band) | +38.5 [+37.2, +39.6]; 847 (outside band) | +59.6 [+57.5, +60.8]; 867 (outside band) |

Holding hours per day (operator, then planner) and late pours per day:

| Overhead per heat | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0 kWh | 2.64 to 0.56 h; late 0.00 to 0.00 | 2.64 to 0.21 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 40 kWh | 2.64 to 0.75 h; late 0.00 to 0.00 | 2.64 to 0.21 h; late 0.00 to 0.00 | 2.64 to 0.17 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 90 kWh | 2.64 to 0.97 h; late 0.00 to 0.00 | 2.64 to 0.22 h; late 0.00 to 0.00 | 2.64 to 0.18 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |
| 120 kWh | 2.64 to 1.10 h; late 0.00 to 0.00 | 2.64 to 0.22 h; late 0.00 to 0.00 | 2.64 to 0.18 h; late 0.00 to 0.00 | 2.64 to 0.10 h; late 0.00 to 0.00 |

### Where it does not pay

![500 kg conditions, synthetic](results/500kg_conditions.png)

Operator habit (overhead 40 kWh):

| Metal ready before pour | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 0-10 min | +0.7 **receipt-only** | +5.9 | +12.5 | +20.5 |
| 5-25 min | +3.5 | +13.0 | +26.7 | +41.7 |
| 10-50 min | +5.9 | +19.0 | +38.6 | +59.6 |
| 20-70 min | +7.9 | +23.9 | +48.4 | +74.2 |

Pour schedule and planner step (overhead 40 kWh, habit 10-50 min):

| Closest pour gap / planner step | hold 20 kW | hold 50 kW | hold 100 kW | hold 150 kW |
|---|---|---|---|---|
| 45 min / 1 min | +5.9; late 0.00/day | +19.0; late 0.00/day | +38.6; late 0.00/day | +59.6; late 0.00/day |
| 45 min / 5 min | +5.2; late 0.00/day | +17.1; late 0.00/day | +35.3; late 0.00/day | +54.8; late 0.00/day |
| 40 min / 1 min | +4.3; late 0.25/day **receipt-only** | +15.0; late 0.25/day **receipt-only** | +30.8; late 0.25/day **receipt-only** | +47.4; late 0.25/day **receipt-only** |
| 40 min / 5 min | +3.8; late 1.61/day **receipt-only** | +13.7; late 1.61/day **receipt-only** | +28.3; late 1.61/day **receipt-only** | +43.5; late 1.61/day **receipt-only** |

**What to do:** use receipt-only mode until holding power, overhead, how early metal is really ready and how close pours fall have been measured. The grid says what would follow from each value; it does not say which value this furnace has.

Reproduce with `python heatledger_500kg.py` (several minutes). The studio shows the same numbers under Break-even, "500 kg foundry".

## Run it

```
pip install numpy matplotlib pillow imageio-ffmpeg
python heatledger_sim.py     # several minutes; rewrites heatledger_results.json and charts/
python make_replay.py        # renders the replay clip from live_heat_H01.json
```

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

## Field evidence (foundry-reported, anonymised, unaudited)

One plant, 14 heats. A 500 kg induction foundry reports 12-14 heats a day and 600-700 kWh/t; its shift log of 14 consecutive heats averages 663 kWh/t (range 610-782). Notes from five buyer and compliance conversations all wanted heat- or batch-level energy and carbon data; four named a modest premium in mixed units. The raw notes are withheld to protect the foundry's anonymity, and the log does not validate the simulator.

## Hardware (public list prices, excluding taxes, not quotes)

Three-phase Modbus meters about INR 2,025-7,000; split-core CTs INR 800-3,200 each; basic 4G Modbus gateways INR 4,000-7,850. Enclosure, cabling and installation are unquoted. CT ratio must be checked against the furnace feeder current.

## Limits

Results are synthetic. Quality is covered for grade mixing and holding time only. CBAM scope for specific castings is unconfirmed. The receipt is data for a verifier, not a verified report.
