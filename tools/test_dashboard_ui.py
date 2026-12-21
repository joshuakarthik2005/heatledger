#!/usr/bin/env python3
"""Browser test and screenshots for the Studio's Dashboard tab (Playwright with Chrome; manual, not run in CI).

    python tools/test_dashboard_ui.py                  # local server; writes design/15_dashboard_1280.png, 16_dashboard_360.png, 17_dashboard_hidden_360.png, 18_dashboard_unset_360.png
    python tools/test_dashboard_ui.py --base https://joshuakarthik2005.github.io/heatledger/studio/ --no-shots

All data is synthetic: the engine's simulated days, the Studio's sample buttons, and an invented six-day heat log.
"""
import argparse, functools, http.server, os, re, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "design")


def invented_log(days=6):
    rows = ["heat,grade,weight_kg,start,tap,kwh,hold_min"]
    for d in range(days):
        for k in range(3):
            s = 6 + k * 5
            rows.append("%d,SYN-A,%d,%02d:00,%02d:00,%d,%d" % (d * 3 + k + 1, 1100 + 50 * k, s, s + 2, 650 + d * 3 + k, 10 + d))
    return "\n".join(rows)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--base", default=""); ap.add_argument("--no-shots", action="store_true"); a = ap.parse_args()
    if not a.base:
        h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, "studio")); h.log_message = lambda *x, **k: None
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
        a.base = "http://127.0.0.1:%d/" % srv.server_address[1]
    from playwright.sync_api import sync_playwright
    bad, errors = [], []

    def ok(c, m):
        print(("pass " if c else "FAIL ") + m)
        if not c: bad.append(m)

    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        for width, height, shot in ((1280, 900, "15_dashboard_1280.png"), (360, 740, "16_dashboard_360.png")):
            ctx = br.new_context(viewport={"width": width, "height": height}, is_mobile=width < 500, has_touch=width < 500); pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and "favicon" not in (m.location.get("url") or "") and errors.append(m.text))
            noscroll = lambda: pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth")
            pg.goto(a.base + "index.html"); pg.click('#tabs button[data-t="t5"]'); pg.wait_for_selector("#dashCharts svg")
            ok(pg.locator("#dashCharts svg").count() == 3, "%d px: three charts shown for the synthetic demo" % width)
            cards = pg.locator("#dashCharts .chartcard")
            ok(all("SYNTHETIC" in cards.nth(i).inner_text() and ">SYNTHETIC</text>" in cards.nth(i).inner_html() for i in range(3)), "%d px: each chart carries the SYNTHETIC label (heading and inside the chart)" % width)
            ok("not a measured saving" in pg.inner_text("#dashCharts") and "not a measured saving" in pg.inner_text("#dashSave"), "%d px: captions say plan is model output, not a measured saving" % width)
            ok(re.search(r"\d+\.\d% less kWh/t", pg.inner_text("#dashSave")) is not None, "%d px: engine's own saving figure shown with its label: %s" % (width, pg.inner_text("#dashSave")[:90]))
            ok(noscroll(), "%d px: no horizontal scroll" % width)
            ok(pg.evaluate("() => [...document.querySelectorAll('#dashCharts svg')].every(s => s.getAttribute('role') === 'img' && s.querySelector('title') && s.querySelector('desc'))"), "%d px: each chart has a text alternative" % width)
            ok(pg.evaluate("() => [...document.querySelectorAll('#dashCharts details table')].every(t => t.rows.length === 11)"), "%d px: each chart has a 10-day numbers table" % width)
            ok(pg.locator("#dashTable tr").count() == 11 and pg.locator("#dashTable td.srcl").first.inner_text() == "SYNTHETIC", "%d px: last 10 receipts, each with its source label" % width)
            ok(pg.evaluate("() => { const w = document.querySelector('#dashTable'); return w.scrollWidth <= w.clientWidth + 1; }"), "%d px: the receipts table fits without sideways scrolling" % width)
            pg.fill("#dashN", "3"); ok(pg.locator("#dashTable tr").count() == 4, "%d px: N=3 shows 3 receipts" % width); pg.fill("#dashN", "10")
            w = pg.evaluate("() => Math.min(...[...document.querySelectorAll('#dashCharts svg')].map(s => s.getBoundingClientRect().width))")
            ok(w >= 250, "%d px: charts are %d px wide" % (width, w))
            if width == 1280:
                # the Receipts tab's day 1 (seed 3): kWh/t from its table agrees with the dashboard's day-1 plan, within the receipts' own metering error
                pg.click('#tabs button[data-t="t1"]'); pg.wait_for_selector("#rec table")
                cells = pg.evaluate("() => [...document.querySelectorAll('#rec tr')].slice(1).map(r => [...r.cells].map(c => c.innerText))")
                kwh = sum(float(c[3]) for c in cells); t = sum(float(c[2]) for c in cells)
                pg.click('#tabs button[data-t="t5"]'); day1 = float(pg.evaluate("() => document.querySelectorAll('#dashCharts details table')[0].rows[1].cells[2].textContent"))
                ok(abs(kwh / t - day1) / day1 < 0.05, "Receipts tab day 1: %.1f kWh/t from its receipts vs %.1f in the dashboard (within 5%%; the receipts come from simulated readings, the dashboard from the engine's own numbers)" % (kwh / t, day1))
                pg.click('#tabs button[data-t="t5"]')
            if not a.no_shots: pg.screenshot(path=os.path.join(OUT, shot), full_page=True)

            # your own data with too few days: charts hidden, stated message
            pg.click('#tabs button[data-t="t4"]'); pg.click("#sample"); pg.wait_for_timeout(300)
            pg.click('#tabs button[data-t="t5"]'); pg.select_option("#dashSrc", "heat")
            msg = pg.inner_text("#dashMsg"); m = re.search(r"this dataset has (\d+)\.", msg)
            ok(pg.locator("#dashCharts svg").count() == 0 and m is not None and "Needs at least 5 days of data; this dataset has" in msg, "%d px: heat-log sample is too short, charts hidden: %s" % (width, msg.split("\n")[0]))
            ok(pg.input_value("#dashProv") == "synthetic" and "SYNTHETIC" in pg.inner_text("#dashInfo"), "%d px: the heat-log sample is labelled synthetic" % width)
            ok(noscroll(), "%d px: no horizontal scroll (hidden state)" % width)
            if width == 360 and not a.no_shots: pg.screenshot(path=os.path.join(OUT, "17_dashboard_hidden_360.png"), full_page=True)
            pg.select_option("#dashSrc", "series"); ok("this dataset has 0." in pg.inner_text("#dashMsg"), "%d px: meter series with nothing issued has 0 days" % width)
            pg.click('#tabs button[data-t="t4"]'); pg.click('#modes button[data-m="mSer"]'); pg.click("#sSample"); pg.click("#detect"); pg.wait_for_selector("#issue", state="visible"); pg.click("#matchBtn")
            if pg.is_visible("#ackRow"): pg.check("#ack")
            pg.click("#issue"); pg.wait_for_selector("#recCard", state="visible"); pg.click('#tabs button[data-t="t5"]'); pg.select_option("#dashSrc", "series")
            ok("Needs at least 5 days of data; this dataset has" in pg.inner_text("#dashMsg") or pg.locator("#dashCharts svg").count() >= 1, "%d px: meter-series sample: %s" % (width, pg.inner_text("#dashMsg").split("\n")[0] or "charts shown"))

            # an invented six-day heat log: charts appear; the label follows the source choice
            pg.click('#tabs button[data-t="t4"]'); pg.click('#modes button[data-m="mLog"]') if pg.locator('#modes button[data-m="mLog"]').count() else None
            pg.fill("#csv", invented_log(6)); pg.click("#calc"); pg.wait_for_timeout(300)
            pg.click('#tabs button[data-t="t5"]'); pg.select_option("#dashSrc", "heat")
            ok(pg.input_value("#dashProv") == "unset" and pg.locator("#dashCharts svg").count() == 2, "%d px: typed data starts as SOURCE NOT SET; kWh/t and holding charts shown, late pours explained" % width)
            ok(all("SOURCE NOT SET" in pg.locator("#dashCharts .chartcard").nth(i).inner_text() for i in range(3)) and "no pour times" in pg.inner_text("#dashCharts"), "%d px: SOURCE NOT SET on every chart heading; late pours says why it is missing" % width)
            ok(pg.evaluate("() => [...document.querySelectorAll('#dashCharts svg')].every(s => s.innerHTML.includes('>SOURCE NOT SET</text>') && !/SYNTHETIC|PLANT-REPORTED|MEASURED/.test(s.innerHTML))"), "%d px: SOURCE NOT SET is inside each SVG" % width)
            ok(pg.locator("#dashTable td.srcl").count() > 0 and all(pg.locator("#dashTable td.srcl").nth(i).inner_text() == "SOURCE NOT SET" for i in range(pg.locator("#dashTable td.srcl").count())), "%d px: every table row says SOURCE NOT SET" % width)
            if width == 360 and not a.no_shots: pg.screenshot(path=os.path.join(OUT, "18_dashboard_unset_360.png"), full_page=True)
            pg.select_option("#dashProv", "plant-reported")
            ok(all("PLANT-REPORTED (anonymised, unaudited)" in pg.locator("#dashCharts .chartcard").nth(i).inner_text() for i in range(3)) and pg.locator("#dashTable td.srcl").first.inner_text() == "PLANT-REPORTED (anonymised, unaudited)", "%d px: choosing plant-reported labels charts and table" % width)
            pg.select_option("#dashProv", "measured")
            ok(all("MEASURED (bench, small load)" in pg.locator("#dashCharts .chartcard").nth(i).inner_text() for i in range(3)) and "PLANT-REPORTED" not in pg.inner_text("#dashCharts") and pg.locator("#dashTable td.srcl").first.inner_text() == "MEASURED (bench, small load)", "%d px: choosing measured changes every label and the table" % width)
            pg.select_option("#dashProv", "measured-plant")
            ok(all("MEASURED (plant meter, unaudited)" in pg.locator("#dashCharts .chartcard").nth(i).inner_text() for i in range(3)) and pg.evaluate("() => [...document.querySelectorAll('#dashCharts svg')].every(s => s.innerHTML.includes('>MEASURED (plant meter, unaudited)</text>') && !s.innerHTML.includes('bench'))") and all(pg.locator("#dashTable td.srcl").nth(i).inner_text() == "MEASURED (plant meter, unaudited)" for i in range(pg.locator("#dashTable td.srcl").count())), "%d px: plant-meter label on every heading, SVG and table row, never bench" % width)
            ok(pg.locator("#dashProv option").count() == 7 and pg.inner_text("#dashProv").lower().count("measured (") == 2, "%d px: the dropdown has seven options, two of them MEASURED" % width)
            ok(noscroll(), "%d px: no horizontal scroll with own data" % width)
            ctx.close()
        br.close()
    print("console errors:", errors or "none")
    if errors: bad.append("console errors")
    print("RESULT:", "ALL OK" if not bad else "%d failed" % len(bad)); sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
