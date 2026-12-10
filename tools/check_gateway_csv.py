#!/usr/bin/env python3
"""Checks the CSV written by hardware_kit/gateway/heatledger_gateway.py (used by .github/workflows/gateway.yml).

    python tools/check_gateway_csv.py gateway_out.csv

Fails (exit 1) when
  - there are fewer than 3 full-minute rows (Samples at least 48, the gateway's own 80 % rule at 1 poll a second),
  - any Total_kW is outside 0 to 2 kW,
  - the energy of the rows does not agree with the energy counter to within +/-3 percent, over the whole file.

The energy check is cumulative. Each row is the mean kW of one minute and its counter is read at the end of that
minute, so the counter difference (last row minus first row) covers every row except the first. It is compared with
the sum of Total_kW x 1/60 h over those rows. The first row's own minute is not in the counter difference, so counting
it would add about 1/(rows - 1) of the total.

Counter_vs_mean_pct is not checked. It is per minute and the counter has 1 Wh resolution, so it is noisy at low load
(a 1 Wh step is about 4 % of a minute at 1.5 kW). The cumulative comparison is the one to use.
Standard library only.
"""
import csv
import sys

MIN_ROWS = 3
MIN_SAMPLES = 48
KW_RANGE = (0.0, 2.0)
ENERGY_LIMIT_PCT = 3.0


def check(path):
    with open(path, newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    problems = []
    full = [r for r in rows if r.get("Samples", "").strip().isdigit() and int(r["Samples"]) >= MIN_SAMPLES]
    if len(full) < MIN_ROWS:
        problems.append("%d full-minute row(s), need at least %d" % (len(full), MIN_ROWS))
    for r in rows:
        stamp = r.get("Timestamp", "?")
        try:
            kw = float(r["Total_kW"])
            if not KW_RANGE[0] <= kw <= KW_RANGE[1]:
                problems.append("%s: Total_kW %s is outside %g-%g kW" % (stamp, kw, *KW_RANGE))
        except (KeyError, ValueError):
            problems.append("%s: Total_kW missing or not a number" % stamp)
    try:
        kwh = sum(float(r["Total_kW"]) for r in rows[1:]) / 60.0
        counter = float(rows[-1]["Energy_counter_kWh"]) - float(rows[0]["Energy_counter_kWh"])
        if counter <= 0:
            problems.append("the energy counter did not increase (%g kWh)" % counter)
        else:
            diff = 100.0 * (kwh - counter) / counter
            print("rows 2..%d: %.4f kWh from Total_kW; counter difference %.4f kWh; %+.2f%%" % (len(rows), kwh, counter, diff))
            if abs(diff) > ENERGY_LIMIT_PCT:
                problems.append("energy from the rows is %.4f kWh, the counter difference is %.4f kWh (%+.2f%%, limit +/-%g%%)" % (kwh, counter, diff, ENERGY_LIMIT_PCT))
    except (KeyError, ValueError, IndexError):
        problems.append("Total_kW or Energy_counter_kWh missing or not a number")
    return rows, problems


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows, problems = check(sys.argv[1])
    print("%d row(s) read from %s" % (len(rows), sys.argv[1]))
    for p in problems:
        print("FAIL:", p)
    print("gateway CSV check:", "FAILED" if problems else "passed")
    sys.exit(1 if problems else 0)
