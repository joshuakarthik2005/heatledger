#!/usr/bin/env python3
"""Rebuilds design/01_architecture.png, 02_data_schema.png and 05_heat_receipt.png from the HTML in this file,
and retakes the verifier screenshots 07-10 from a running copy of studio/verify.html.

    python tools/make_design.py diagrams
    python tools/make_design.py verifier [--base https://joshuakarthik2005.github.io/heatledger/studio/]

Needs Python Playwright with Chrome (a development tool only; the Studio itself has no dependencies).
All content is synthetic. Nothing here names a plant or a person.

Anchoring wording used in every image: the head hash is anchored on demand (public append-only log +
OpenTimestamps). Nothing about anchoring is scheduled or automated.
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "design")
DEFAULT_BASE = "https://joshuakarthik2005.github.io/heatledger/studio/"

CSS = """
*{box-sizing:border-box;margin:0}
body{background:#f1f3f2;color:#1b2421;font-family:Arial,"Liberation Sans",Helvetica,sans-serif;position:relative;overflow:hidden}
h1{position:absolute;left:64px;top:62px;font-size:30px;font-weight:700}
.sub{position:absolute;left:64px;color:#5b6663;font-size:14px}
.node{position:absolute;width:210px;height:90px;border:1px solid #cfd8d4;border-radius:8px;padding:14px 12px;text-align:center;font-size:12.5px;line-height:1.25;display:flex;flex-direction:column;justify-content:center;gap:3px}
.node b{font-size:14.5px}
.g{background:#e1eee5}.b{background:#e4eaf3}.o{background:#fbe8da;border-color:#e7c6ae}.w{background:#fff}
svg{position:absolute;left:0;top:0}
.lab{position:absolute;font-size:12.5px;color:#5b6663;background:#f1f3f2;padding:0 4px;transform:translate(-50%,-50%);white-space:nowrap}
.leg{position:absolute;left:64px;font-size:13.5px}
.leg div{display:flex;align-items:center;gap:10px;height:30px}
.leg i{width:16px;height:16px;border-radius:3px;border:1px solid #cfd8d4;display:inline-block}
"""


def arrow(d, dashed=False):
    return '<path d="%s" fill="none" stroke="#56635e" stroke-width="1.6" %s marker-end="url(#h)"/>' % (d, 'stroke-dasharray="6 5"' if dashed else "")


def node(x, y, cls, title, body, w=210):
    return '<div class="node %s" style="left:%dpx;top:%dpx;width:%dpx"><b>%s</b><span>%s</span></div>' % (cls, x, y, w, title, body)


def label(x, y, text):
    return '<div class="lab" style="left:%dpx;top:%dpx">%s</div>' % (x, y, text)


def architecture():
    W, H = 2174, 940
    n = [node(64, 330, "g", "Three-phase meter", "CT inputs, true RMS, RS485 Modbus"),
         node(370, 330, "g", "Edge gateway", "Reads the meter each second, buffers offline"),
         node(676, 330, "g", "Heat detector", "Finds melt, hold and tap; subtracts auxiliary load"),
         node(982, 330, "g", "Receipt builder", "kWh/t, ₹/t, kgCO₂e/t, hash-chained"),
         node(1288, 330, "b", "Ledger store", "Receipts, plans and the chain head hash"),
         node(1594, 330, "b", "Manager dashboard", "kWh/t, holding hours, late pours"),
         node(676, 540, "w", "Operator phone", "Enter tonnes tapped; see the next heat's plan"),
         node(982, 540, "b", "Melt planner", "Heat sizes and start times; energy-vs-on-time dial"),
         node(1288, 540, "b", "Calibration", "Holding kW and per-heat kWh from the first 30 heats"),
         node(1594, 540, "b", "Buyer record", "Per-batch emissions record; Tally export"),
         node(982, 750, "w", "Pour schedule", "Excel or Tally export, daily"),
         node(1288, 150, "o", "Anchor step (on demand)", "tools/anchor.py, run by the maintainer through a workflow"),
         node(1594, 150, "o", "Public anchor log", "anchors/anchors.log, append-only, plus an OpenTimestamps proof"),
         node(1900, 540, "w", "verify.html", "Checks the chain, then looks the head hash up in the anchor log")]
    e = [arrow("M274 375 H370"), arrow("M580 375 H676"), arrow("M886 375 H982"), arrow("M1192 375 H1288"), arrow("M1498 360 H1594"),
         arrow("M1498 390 H1546 V585 H1594"), arrow("M1393 420 V540"), arrow("M1288 585 H1192"), arrow("M982 585 H886"), arrow("M781 540 V420"),
         arrow("M1087 750 V630"), arrow("M1804 585 H1900"),
         arrow("M1393 330 V240", True), arrow("M1498 195 H1594", True), arrow("M2005 540 V195 H1804", True)]
    l = [label(322, 355, "readings"), label(628, 355, "readings"), label(934, 355, "heats"), label(1240, 355, "receipts"), label(1393, 285, "head hash, on demand"),
         label(1546, 178, "line + proof"), label(1393, 480, "first 30 heats"), label(1240, 565, "settings"), label(934, 565, "plan"), label(834, 480, "tonnes tapped"),
         label(1130, 690, "daily pours"), label(1852, 565, "chain JSON"), label(2005, 380, "looks up the head hash")]
    legend = ["Runs at the plant|#e1eee5", "Runs in the cloud|#e4eaf3", "Anchoring: on demand, outside the foundry's control|#fbe8da", "People and plant files|#fff"]
    leg = '<div class="leg" style="top:752px">' + "".join('<div><i style="background:%s"></i>%s</div>' % (c, t) for t, c in (s.split("|") for s in legend)) + "</div>"
    svg = '<svg width="%d" height="%d"><defs><marker id="h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#56635e"/></marker></defs>%s</svg>' % (W, H, "".join(e))
    sub = '<div class="sub" style="top:112px">Furnace meter to heat receipt to next-heat plan. Solid arrows carry data; dashed arrows are on-demand anchoring: the maintainer runs it when needed, and nothing is automated.</div>'
    return W, H, "<style>%s</style><body><h1>HeatLedger architecture</h1>%s%s%s%s%s%s</body>" % (CSS, sub, svg, "".join(n), "".join(l), leg, "")


SCHEMA_CSS = """
.t{position:absolute;width:310px;border:1px solid #cfd8d4;border-radius:8px;background:#fff;overflow:hidden;font-size:13px}
.t .hd{padding:10px 14px;height:52px}.t .hd code{font-family:Consolas,"Liberation Mono",monospace;font-weight:700;font-size:15px;display:block}.t .hd span{font-size:12px;color:#5b6663}
.t .r{display:flex;justify-content:space-between;height:26px;padding:0 14px;align-items:center;border-top:1px solid #e6ebe8}
.t .r code{font-family:Consolas,"Liberation Mono",monospace;font-size:13.5px}.t .r span{color:#5b6663;font-size:12px}
.t.g .hd{background:#e1eee5}.t.b .hd{background:#e4eaf3}.t.o .hd{background:#fbe8da}
.note{position:absolute;left:1066px;top:461px;width:310px;border:1px solid #cfd8d4;border-radius:8px;background:#fff;padding:14px;font-size:13.5px;line-height:1.45}
"""


def table(x, y, cls, name, sub, rows):
    return '<div class="t %s" style="left:%dpx;top:%dpx"><div class="hd"><code>%s</code><span>%s</span></div>%s</div>' % (
        cls, x, y, name, sub, "".join('<div class="r"><code>%s</code><span>%s</span></div>' % r for r in rows))


def schema():
    X = [64, 398, 732, 1066]
    t = [table(X[0], 148, "g", "meter_reading", "One row per second or minute", [("ts", "timestamp"), ("furnace_id", "text"), ("kw", "number"), ("kvar", "number"), ("pf", "number"), ("thd_pct", "number, optional"), ("seq", "integer, finds gaps")]),
         table(X[1], 148, "b", "pour", "From the daily Excel or Tally file", [("pour_id", "text"), ("due_ts", "timestamp"), ("tonnes", "number"), ("alloy", "text, optional"), ("source_ref", "row or voucher")]),
         table(X[2], 148, "b", "plan", "Planner output, one row per heat", [("plan_id", "text"), ("plan_date", "date"), ("heat_seq", "integer"), ("pour_ids", "list"), ("tonnes", "number"), ("start_ts", "timestamp"), ("ready_ts", "timestamp"), ("settings_version", "integer")]),
         table(X[3], 148, "b", "site_settings", "Per furnace; versioned", [("furnace_id", "text"), ("capacity_t", "number"), ("melt_kw", "calibrated"), ("hold_kw", "calibrated"), ("fixed_kwh_per_heat", "calibrated"), ("tariff_slots", "json"), ("grid_ef_kgco2e_per_kwh", "number"), ("grid_ef_source", "text and year"), ("dial_rs_per_late_min", "number")]),
         table(X[0], 461, "g", "heat", "One row per melt; the receipt", [("heat_id", "text"), ("furnace_id", "text"), ("start_ts", "timestamp"), ("melt_end_ts", "timestamp"), ("tap_ts", "timestamp"), ("tonnes_tapped", "entered by operator"), ("melt_kwh", "number"), ("hold_kwh", "number"), ("aux_kw_removed", "number"), ("kwh_per_t", "number"), ("rs_per_t", "number"), ("kgco2e_per_t", "number"), ("detector_version", "text"), ("settings_version", "integer"), ("prev_hash", "hex"), ("hash", "hex")]),
         table(X[1], 461, "b", "batch_record", "Buyer or verifier export", [("batch_id", "text"), ("heat_ids", "list"), ("product_code", "to be confirmed"), ("kwh_total", "number"), ("kgco2e_total", "number"), ("method_note", "text"), ("anchor_head_hash", "hex, if anchored")]),
         table(X[2], 461, "o", "anchor_log_line", "One line in anchors/anchors.log, added on demand", [("time_utc", "timestamp"), ("head_hash", "hex"), ("chain_length", "integer"), ("label", "text, public"), ("proof_ots", "OpenTimestamps file")])]
    note = ('<div class="note"><b style="font-size:15px">How the tables connect</b><br>meter_reading becomes heat after detection and cleaning.<br>pour becomes plan, using site_settings.<br>heat becomes batch_record.<br>'
            'The head hash of the heat chain is anchored on demand (public append-only log + OpenTimestamps).</div>')
    return 1440, 1000, '<style>%s%s</style><body><h1 style="top:62px;left:64px">HeatLedger data schema</h1><div class="sub" style="top:104px">Plant data in green, planning in blue, trust records in orange. A heat is built from meter readings; a batch record is built from heats.</div>%s%s</body>' % (CSS, SCHEMA_CSS, "".join(t), note)


def receipt():
    rows = [("Heat", "H01, Furnace 1"), ("Start", "08:00"), ("End", "08:25"), ("Tonnes tapped", "1.16 t"), ("Energy", "653.2 kWh"), ("Specific energy", "563.1 kWh per tonne"), ("Energy cost", "₹3,937 per tonne"),
            ("Emissions", "399.8 kgCO₂e per tonne"), ("Grid factor", "0.710 tCO₂/MWh, CEA FY2024-25 (provisional)"), ("Previous hash", '<span class="m">000000000000</span>'), ("This hash", '<span class="m">33f8424fce61</span>'),
            ("External anchor", "[ head hash anchored on demand:<br>public append-only log + OpenTimestamps ]")]
    body = "".join('<div class="row"><span>%s</span><span class="v">%s</span></div>' % r for r in rows)
    css = """body{background:#fff}.c{position:absolute;left:40px;top:40px;width:480px}h2{font-size:28px;font-weight:700}
    .pill{position:absolute;right:0;top:8px;border:1px solid #c8532a;color:#c8532a;border-radius:6px;padding:3px 8px;font-size:13px}
    .s{color:#5b6663;font-size:14px;margin:6px 0 20px}.row{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid #e6ebe8;font-size:14.5px;color:#4b5753}
    .v{color:#1b2421;text-align:right}.m{font-family:Consolas,"Liberation Mono",monospace;font-size:15px}.f{font-size:12.5px;color:#5b6663;line-height:1.5;margin-top:18px}"""
    html = ('<style>%s%s</style><body><div class="c"><h2>Heat receipt</h2><span class="pill">Synthetic sample</span><div class="s">Values come from the simulation, not from a real furnace.</div>%s'
            '<div class="f">Energy is measured at the furnace meter with auxiliary load removed. This is data for a verifier to review, not a verified report. The hash shows the log was not edited after the head hash was anchored; it does not prove the meter read correctly.</div></div></body>') % (CSS, css, body)
    return 560, 820, html


def diagrams():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        for name, fn in (("01_architecture.png", architecture), ("02_data_schema.png", schema), ("05_heat_receipt.png", receipt)):
            w, h, html = fn()
            pg = br.new_page(viewport={"width": w, "height": h})
            pg.set_content("<!doctype html><meta charset=utf-8>" + html)
            pg.screenshot(path=os.path.join(OUT, name))
            print("wrote", name, w, h)
        br.close()


# ---- verifier screenshots: all data below is synthetic ----
def synthetic_chain(page, status_on=None, edit=None):
    return page.evaluate("""([statusOn, edit]) => {
      const E = window.HeatLedgerEngine, label = "CEA FY2024-25 v21 grid factor (provisional)";
      const heats = [0, 1, 2, 3].map(i => ({ id: "H0" + (i + 1), start: 360 + i * 60, end: 400 + i * 60, tonnes: 0.48,
        kw: Array.from({ length: 40 }, (_, j) => +(450 + 6 * Math.sin(j / 4 + i)).toFixed(1)), ef: 0.71, ef_label: label,
        unc: { meter_pct: 1, ct_pct: 1, boundary_min: 2, weight_kg: 5 }, status: statusOn === i ? "UNVERIFIED" : undefined }));
      const ch = E.buildChain(heats), head = ch[3].hash;
      if (edit != null) { const d = JSON.parse(ch[edit].payload); d.kw = d.kw.map(x => Math.round(x * 0.9 * 10) / 10); ch[edit] = { payload: JSON.stringify(d), hash: ch[edit].hash }; }
      return { chain: E.exportChain(ch), head };
    }""", [status_on, edit])


def verifier(base):
    from playwright.sync_api import sync_playwright
    url = base + "verify.html"
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        ctx = br.new_context(viewport={"width": 1280, "height": 900}, color_scheme="dark")
        pg = ctx.new_page()

        def load(status_on=None, edit=None):
            pg.goto(url)
            c = synthetic_chain(pg, status_on, edit)
            pg.fill("#chainIn", c["chain"]); pg.fill("#anchorIn", c["head"]); pg.click("#vBtn")
            return c["head"]

        def lookup(head):
            pg.fill("#logIn", head); pg.click("#logBtn")
            pg.wait_for_function("!['', 'Checking…'].includes(document.querySelector('#logOut').innerText)")

        def shot(name):
            pg.screenshot(path=os.path.join(OUT, name), full_page=True); print("wrote", name)

        head = load(); lookup(head); print("live lookup says:", pg.inner_text("#logOut")); shot("07_verify_clean.png")
        load(status_on=2); shot("08_verify_unverified.png")
        load(edit=1); shot("09_verify_edited_payload.png")
        # The live log has no entries, so the "found" state is shown with an invented log served to the page.
        head = load()
        pg.route("https://raw.githubusercontent.com/**", lambda r: r.fulfill(status=200, headers={"access-control-allow-origin": "*"},
                 body="# invented log for this screenshot\n2026-01-02T03:04:05Z\t%s\t4\tsynthetic example\n" % head))
        lookup(head)
        pg.evaluate("""() => { const b = document.createElement('div'); b.textContent = 'SIMULATED: the live anchor log has no entries yet, so this screenshot serves an invented log line to the page.';
          b.style.cssText = 'margin:16px 24px;padding:10px 14px;border:2px dashed #d9822b;border-radius:8px;color:#f0b27a;font:600 14px sans-serif'; document.querySelector('main').prepend(b); }""")
        shot("10_verify_anchor_found_simulated.png")
        br.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=["diagrams", "verifier"])
    ap.add_argument("--base", default=DEFAULT_BASE)
    a = ap.parse_args()
    diagrams() if a.what == "diagrams" else verifier(a.base)
