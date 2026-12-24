#!/usr/bin/env python3
"""Browser test of "Load Plant A data" (Playwright with Chrome; manual, not run in CI).

    python tools/test_plant_ui.py                      # serves the repository root, as GitHub Pages does
    python tools/test_plant_ui.py --base https://joshuakarthik2005.github.io/heatledger/studio/
"""
import argparse, functools, http.server, os, re, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTE = "x0.6667 per the plant's note, not independently checked"
LINE = "Plant-supplied data. Not independently audited. See data/plant-a/README.md for known limitations."
CLAIM = r"(?<!un)verified|validated|\bmeasured\b|corroborat|consistency check|agrees"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--base", default=""); a = ap.parse_args()
    if not a.base:
        h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message = lambda *x, **k: None
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
        a.base = "http://127.0.0.1:%d/studio/" % srv.server_address[1]
    from playwright.sync_api import sync_playwright
    bad, errors = [], []

    def ok(c, m):
        print(("pass " if c else "FAIL ") + m)
        if not c:
            bad.append(m)

    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        for width in (1280, 360):
            pg = br.new_context(viewport={"width": width, "height": 900}).new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and "favicon" not in (m.location.get("url") or "") and errors.append(m.text))
            pg.goto(a.base + "index.html"); pg.click('#tabs button[data-t="t4"]'); pg.click("#loadPlant")
            pg.wait_for_selector("#plantOut table", timeout=60000)
            out = pg.inner_text("#plantOut")
            ok("128" in out and "41930" in out and NOTE in out and LINE in out and not re.search(CLAIM, out, re.I) and "+2.1%" not in out, "%d px: summary of both logs, with the note and the data-source line, no claims" % width)
            ok(pg.input_value("#scale") == "1/1.5" and pg.input_value("#scsv").split("\n")[1].startswith("27-11-2026 06:15:00,89.3,"), "%d px: factor set, loaded series text unchanged" % width)
            pg.click('#modes button[data-m="mSer"]')
            checks = pg.inner_text("#chkList")
            print("     checks:", pg.inner_text("#chkVerdict"), "|", [s.inner_text() for s in pg.query_selector_all("#chkList .pill")])
            ok(len(pg.query_selector_all("#chkList .pill")) == 9 and LINE in pg.inner_text("#chkCard") and LINE in pg.inner_text("#recCard"), "%d px: nine checks shown, the line on checks and receipts" % width)
            for card in ("#chkCard", "#detCard", "#recCard"):
                notes = pg.query_selector_all(card + " .scaleNote")
                ok(notes and all(n.is_visible() and n.inner_text() == NOTE for n in notes), "%d px: note on %s (%d)" % (width, card, len(notes)))
            ok(pg.locator("#sRec tr").count() == 30, "%d px: 29 receipts issued (%d rows)" % (width, pg.locator("#sRec tr").count() - 1))
            ok(NOTE in pg.inner_text("#anchorP3"), "%d px: note on the anchor panel" % width)
            pg.click('#modes button[data-m="mLog"]')
            ok(pg.locator("#tbl tr", has_text="time anomaly").count() == 1, "%d px: H-2411-115 marked in the 29-heat table" % width)
            ok(LINE in pg.inner_text("#outCard"), "%d px: the line on the heat-log receipts" % width)
            pg.click('#tabs button[data-t="t5"]')
            def clean():
                return not re.search(CLAIM, " ".join([pg.inner_text("#dashInfo"), pg.inner_text("#dashCharts"), pg.inner_text("#dashTable"), pg.eval_on_selector("#dashProv", "e => e.selectedOptions[0].text")]), re.I) and LINE in pg.inner_text("#dashTable") and pg.is_disabled("#dashProv")
            ok(pg.input_value("#dashSrc") == "plant" and pg.input_value("#dashProv") == "plant-supplied-log" and pg.locator("#dashCharts svg").count() == 2 and clean(), "%d px: dashboard shows both logs, plant-supplied, with the line, label fixed" % width)
            pg.select_option("#dashSrc", "series")
            ok(pg.input_value("#dashProv") == "plant-export" and pg.eval_on_selector("#dashProv", "e => e.selectedOptions[0].text") == "plant-supplied analyzer export (not independently audited)" and "plant-supplied analyzer export (not independently audited)" in pg.inner_text("#dashTable") and NOTE in pg.inner_text("#dashInfo") and NOTE in pg.inner_text("#dashTable") and clean(), "%d px: series is the plant-supplied export (unverified), never MEASURED, with the note and line" % width)
            ok(pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth"), "%d px: no horizontal scroll" % width)
            if width == 1280:
                pg.click('#tabs button[data-t="t4"]')
                with pg.context.expect_page() as rp:
                    pg.click("#repBtn") if pg.locator("#repBtn").count() else pg.click("#repCard button")
                rep = rp.value; rep.wait_for_load_state(); body = rep.inner_text("body")
                ok(body.count(NOTE) >= 3 and "Meter series vs heat log" not in body and LINE in body and not re.search("(?<!un)verified|validated|corroborat|consistency check|agrees|MEASURED", body), "Studio pilot report: note %d times, the line, no claim" % body.count(NOTE))
                rep.close()
        br.close()
    print("console errors:", errors or "none")
    if errors:
        bad.append("console errors")
    print("RESULT:", "ALL OK" if not bad else "%d failed" % len(bad)); sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
