# HeatLedger node: Modbus TCP register map (input registers, function 04)

Unit id 1, port 502. All values big-endian. 32-bit values are two registers, high word first.

| Address | Size | Quantity | Scale | Unit |
|---|---|---|---|---|
| 0 | 16-bit | Voltage | 0.1 | V |
| 1-2 | 32-bit | Current | 0.001 | A |
| 3-4 | 32-bit | Active power | 0.1 | W |
| 5-6 | 32-bit | Energy counter (since PZEM reset) | 1 | Wh |
| 7 | 16-bit | Frequency | 0.1 | Hz |
| 8 | 16-bit | Power factor | 0.01 | - |
| 9 | 16-bit | Status: 0 = ok, 1 = PZEM read failed (values stale) | 1 | - |
| 10-11 | 32-bit | Uptime | 1 | s |

These match the PZEM-004T v3 resolution (power 0.1 W, energy 1 Wh, current 1 mA, voltage 0.1 V). A reading of status 1 is never turned into zero power by the gateway: the sample is skipped and counted as a gap.
