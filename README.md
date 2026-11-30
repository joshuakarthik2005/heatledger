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
| 1. Series kWh vs panel difference, per heat, at the best-fit shift (below) | over 6%; median shift beyond 3 min ("clock offset between heat log and analyzer"); median ratio with no shift above 1.1 | over 12%, or median ratio after the shift outside 0.9-1.1 ("scale or clock problem") |
| 2. Whole-run kWh minus sum of panel differences, as average kW between heats | series more than 6% below the panel sum | above rated kW or the series peak |
| 3. L1+L2+L3 vs total, within 1% | any reading | over 5% of readings |
| 4. kVA >= kW, PF 0 to 1, kVA x PF vs kW within 3% | any reading | over 5% of readings |
| 5. Peak <= rated x 1.05; voltage within 10% of nominal | any voltage reading outside | peak above limit, or over 5% of voltage readings |
| 6. Phase balance | a share outside 28-38% for 15 minutes or more, or a split that barely moves (std under 0.3 points) | none |
| 7. 1-minute spacing, no future dates, heats inside the series | gaps, duplicates, other steps, holes inside a heat | future timestamps, heat outside the series |
| 8. Panel chain continuous, kWh = after - before, charge vs capacity | gap over 1 kWh, mismatch, charge over 105% | chain runs backwards, difference of 0 or less, charge over 120% |
| 9. Minutes under 5% of rated vs gaps between heats | power never drops in the gaps | none |

**Boundary tolerance in check 1.** Heat-log times are rounded and clocks drift, so each heat is integrated over [start+d, tap+d) for every whole d from -5 to +5 minutes, and judged on the d with the smallest difference. The table shows d (positive means the analyzer is later than the log). The cost of this tolerance: when idle minutes surround a heat, a large shift can drop up to 5 minutes of melting out of the window and hide an analyzer that reads high. On 40-minute synthetic heats, readings up to about 1.2x still pass every heat. A timing error cannot make the unshifted window read high, so a median unshifted ratio above 1.1 is reported as WARN. A WARN does not block receipts.

A check that cannot run (missing column or input) reports WARN. A FAIL verdict disables "Issue receipts" until you tick "I understand, proceed"; the receipts then carry `"status":"UNVERIFIED"` inside the hashed payload, and the verifier shows it. "Download checks report" saves a plain-text copy. A PASS means the two sources agree with each other, not that either meter is calibrated. The thresholds are working choices, not a standard.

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

## Field evidence (foundry-reported, anonymised, unaudited)

One plant, 14 heats. A 500 kg induction foundry reports 12-14 heats a day and 600-700 kWh/t; its shift log of 14 consecutive heats averages 663 kWh/t (range 610-782). Notes from five buyer and compliance conversations all wanted heat- or batch-level energy and carbon data; four named a modest premium in mixed units. The raw notes are withheld to protect the foundry's anonymity, and the log does not validate the simulator.

## Hardware (public list prices, excluding taxes, not quotes)

Three-phase Modbus meters about INR 2,025-7,000; split-core CTs INR 800-3,200 each; basic 4G Modbus gateways INR 4,000-7,850. Enclosure, cabling and installation are unquoted. CT ratio must be checked against the furnace feeder current.

## Limits

Results are synthetic. Quality is covered for grade mixing and holding time only. CBAM scope for specific castings is unconfirmed. The receipt is data for a verifier, not a verified report.
