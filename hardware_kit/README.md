# HeatLedger hardware kit (planned metering node)

Status, stated plainly:
- `gateway/`: Python reader and a simulated Modbus meter. TESTED against the simulated meter only (12-minute run, 12 rows, 0 failed polls, imported by the Studio's `parseSeries` with no errors, 0.207 kWh matches the sum of rows). Not tested against real hardware.
- `firmware/heatledger_node/`: ESP32 source (PZEM-004T v3 to Modbus TCP). WRITTEN but NOT compiled and NOT run on hardware: the build could not be fetched in the authoring environment. First compile and test run (planned) is the next step; fix whatever it reveals and update this line.
- `docs/`: bill of materials with sourced prices, wiring overview, safety notes, accuracy test protocol.
- `test/results_template.csv`: fill during the accuracy test (planned, not yet done). `gateway_sim_sample.csv`: simulator output (SIMULATED, not a measurement).

This kit is for a small test load only. It is not a furnace meter and produces no furnace data.

Quick start (simulator, no hardware):
    pip install -r gateway/requirements.txt
    python gateway/modbus_sim.py --port 5020 --cycle 360 &
    python gateway/heatledger_gateway.py --port 5020 --out series.csv --minutes 12

Counter_vs_mean_pct in the gateway CSV is per minute and noisy at low load (the counter has 1 Wh resolution); the cumulative comparison, the sum of Total_kW x 1/60 h against the counter difference over the whole run, is the one to use.

Known limits: the energy counter has 1 Wh resolution, so the per-minute counter cross-check is only reported once the counter moved by 10 Wh and swings a few percent on short windows.
