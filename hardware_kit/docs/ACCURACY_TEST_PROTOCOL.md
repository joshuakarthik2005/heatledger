# Accuracy test protocol (planned, not yet done): node vs a reference plug-in meter

Purpose: measure how closely HeatLedger's per-"heat" kWh (from the node's 1-minute series) matches an independent reference meter on a small load. Once it has been run, it would yield a real figure to replace the synthetic "1.7% mean receipt error". It says nothing about furnaces.

## Equipment
- Planned node (ESP32 + PZEM-004T), gateway running on a laptop (`heatledger_gateway.py`).
- Reference: the plug-in socket meter, in series with the load, between wall socket and load. The PZEM CT clamps the same live wire. Both measure the same load.
- Test load under 3.7 kW (kettle, heater, or an induction hob on a low setting). Note its rated power.

## Procedure (repeat for 12 runs, varying power level and duration)
1. Reset the reference meter's kWh to zero (note its reading if it cannot reset). Start the gateway so a full minute passes before the run starts. Write down the reference meter's make and model.
2. Switch the load on at a recorded clock time, run for the planned duration (5, 10, 20 or 30 minutes), switch off at a recorded clock time. Use 3 levels (low, medium, full) and 4 durations; mix them over the 12 runs.
3. After switch-off, wait 2 minutes, then read the reference kWh (to its displayed resolution, usually 0.001 kWh) and record the gateway's energy counter reading too.
4. Copy the run row into `results_template.csv`: run id, start and end times, load, reference kWh, counter kWh.
5. After all runs, import the gateway CSV into HeatLedger Studio (Your data, meter series), create the heat log with start and tap times from your rows, and note HeatLedger's kWh per run.
6. Fill the error columns (formulas below) and the summary.

## Calculations (per run)
- Counter_vs_mean_pct in the gateway CSV is per minute and noisy at low load (the counter has 1 Wh resolution); the cumulative comparison, the sum of Total_kW x 1/60 h against the counter difference over the whole run, is the one to use.
- error_vs_reference_pct = (HeatLedger kWh - reference kWh) / reference kWh x 100
- counter_vs_reference_pct = (node counter delta - reference kWh) / reference kWh x 100
- Report the mean absolute error, the 95th percentile (or the worst run with n = 12), and the worst run. State n and the load range.

## What may be claimed
- Allowed only after this test has been run: "Tested on a small load against a consumer plug-in meter (model X): mean absolute difference Y% over 12 runs, worst Z%."
- Not allowed: any claim about furnace accuracy, a calibrated reference, or a certified meter. The reference has no stated accuracy; the difference between two meters is not an error against truth.
- Discard no run except for a documented fault (for example, the clamp slipped). List any discarded run and the reason.
- Keep the raw gateway CSV and the filled template with the results, and publish both in the repo under `hardware_kit/test/`.
