"""HeatLedger edge gateway: polls a Modbus TCP meter node, writes a 1-minute series CSV for HeatLedger Studio.
Samples every --poll seconds, averages active power over each clock minute, and cross-checks against the
meter's own energy counter. A failed or stale read is a gap, never a zero.
Usage: python heatledger_gateway.py --host 192.168.1.50 --out series.csv
"""
import argparse, csv, datetime as dt, os, sys, time
from pymodbus.client import ModbusTcpClient

def r32(r, i): return (r[i] << 16) | r[i + 1]

def read_node(c, unit):
    rr = c.read_input_registers(0, count=12, device_id=unit)
    if rr.isError(): raise IOError(str(rr))
    r = rr.registers
    return dict(v=r[0] / 10, i=r32(r, 1) / 1000, p=r32(r, 3) / 10, e=r32(r, 5), f=r[7] / 10, pf=r[8] / 100, status=r[9], up=r32(r, 10))

HEAD = ["Timestamp", "Total_kW", "Voltage_V", "Current_A", "PF", "Freq_Hz", "Samples", "Energy_counter_kWh", "Counter_vs_mean_pct"]

def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1"); ap.add_argument("--port", type=int, default=502); ap.add_argument("--unit", type=int, default=1)
    ap.add_argument("--poll", type=float, default=1.0); ap.add_argument("--out", default="series.csv")
    ap.add_argument("--minutes", type=int, default=0, help="stop after N minutes (0 = run until stopped)")
    a = ap.parse_args(argv)
    c = ModbusTcpClient(a.host, port=a.port); new = not os.path.exists(a.out) or os.path.getsize(a.out) == 0
    f = open(a.out, "a", newline=""); w = csv.writer(f)
    if new: w.writerow(HEAD); f.flush()
    now = dt.datetime.now
    cur = None; acc = []; gaps = 0; written = 0; dropped = 0
    while True:
        try:
            if not c.connected: c.connect()
            s = read_node(c, a.unit)
            if s["status"] != 0: raise IOError("node reports stale PZEM data")
        except Exception as e:
            s = None; gaps += 1
        t = now(); minute = t.replace(second=0, microsecond=0)
        if cur is None: cur = minute
        if minute != cur:
            full = len(acc) >= 0.8 * 60 / a.poll  # a partial minute (start-up, or many failed reads) is dropped, not written as a low reading
            if acc and full:
                n = len(acc); p = sum(x["p"] for x in acc) / n; e0, e1 = acc[0]["e"], acc[-1]["e"]
                span = acc[-1]["t"] - acc[0]["t"]; dwh = e1 - e0; exp_wh = p * span / 3600.0
                chk = "" if dwh < 10 else round(100 * (exp_wh - dwh) / dwh, 1)  # counter resolution is 1 Wh, so only compare once it moved by 10 Wh or more
                w.writerow([cur.strftime("%Y-%m-%d %H:%M:%S"), round(p / 1000, 4), round(sum(x["v"] for x in acc) / n, 1), round(sum(x["i"] for x in acc) / n, 3),
                            round(sum(x["pf"] for x in acc) / n, 2), round(sum(x["f"] for x in acc) / n, 1), n, round(e1 / 1000, 3), chk]); f.flush(); written += 1
            elif acc: dropped += 1
            cur = minute; acc = []
            if a.minutes and written >= a.minutes: break
        if s: s["t"] = time.time(); acc.append(s)
        time.sleep(a.poll)
    f.close(); print(f"wrote {written} minute rows to {a.out}; {dropped} partial minutes dropped; {gaps} failed polls", file=sys.stderr)

if __name__ == "__main__":
    main()
