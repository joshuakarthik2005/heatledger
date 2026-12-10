"""Simulated HeatLedger node (Modbus TCP). SIMULATED METER: for testing the gateway only.
Not real measurements. Produces a repeating melt / hold / tap power pattern.
Usage: python modbus_sim.py [--port 5020] [--cycle 360]   --cycle sets the cycle length in seconds
"""
import argparse, asyncio, math, time

CYCLE_S = 360.0  # default cycle length in seconds (set with --cycle)

def power_w(t_s):
    """Repeating cycle: first 2/3 melt (about 1500 W, kettle-like), next 1/6 hold (200 W), last 1/6 idle (5 W)."""
    x = (t_s % CYCLE_S) / CYCLE_S
    if x < 2 / 3: return 1500 + 20 * math.sin(x * 40)
    if x < 5 / 6: return 200 + 5 * math.sin(x * 90)
    return 5.0

def regs(t_s, energy_wh):
    p = power_w(t_s); v = 230 + 2 * math.sin(t_s / 300); pf = 0.98 if p > 100 else 0.5
    i = p / (v * pf)
    w32 = lambda x: [(int(x) >> 16) & 0xFFFF, int(x) & 0xFFFF]
    return [int(v * 10)] + w32(i * 1000) + w32(p * 10) + w32(energy_wh) + [500, int(pf * 100), 0] + w32(t_s)

REGS = [0] * 20

async def handle(reader, writer):
    """Minimal Modbus TCP server: function 04 (read input registers) only."""
    try:
        while True:
            h = await reader.readexactly(7)  # MBAP: tid, pid, len, unit
            tid, pid, ln, unit = int.from_bytes(h[0:2], "big"), h[2:4], int.from_bytes(h[4:6], "big"), h[6]
            pdu = await reader.readexactly(ln - 1)
            fc = pdu[0]
            if fc == 4:
                addr, cnt = int.from_bytes(pdu[1:3], "big"), int.from_bytes(pdu[3:5], "big")
                if addr + cnt > len(REGS) or cnt < 1: resp = bytes([0x84, 0x02])
                else: resp = bytes([4, cnt * 2]) + b"".join(v.to_bytes(2, "big") for v in REGS[addr:addr + cnt])
            else: resp = bytes([fc | 0x80, 0x01])
            writer.write(tid.to_bytes(2, "big") + pid + (len(resp) + 1).to_bytes(2, "big") + bytes([unit]) + resp); await writer.drain()
    except (asyncio.IncompleteReadError, ConnectionResetError): pass
    finally: writer.close()

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=5020); ap.add_argument("--cycle", type=float, default=360.0)
    a = ap.parse_args(); global CYCLE_S; CYCLE_S = a.cycle
    async def tick():
        t0 = time.time(); e = 0.0; last = 0.0
        while True:
            t = time.time() - t0; e += power_w(t) * (t - last) / 3600.0; last = t
            REGS[:] = regs(t, e) + [0] * (20 - 12); await asyncio.sleep(0.05)
    asyncio.create_task(tick())
    srv = await asyncio.start_server(handle, "127.0.0.1", a.port)
    async with srv: await srv.serve_forever()

if __name__ == "__main__":
    asyncio.run(main())
