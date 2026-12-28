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
            cut = pg.evaluate("""() => Array.from(document.querySelectorAll(".tw")).filter(e => e.getBoundingClientRect().width > 0 && e.scrollWidth - e.clientWidth > 1).map(e => e.id || e.className)""")
            ok(not cut, "%d px: Your data tables show every column, no sideways scroll (%s)" % (width, cut))
            if width == 1280:
                hh = pg.evaluate("""() => { const rows = Array.from(document.querySelectorAll("#outCard #tbl tr")).slice(1), ln = c => { const g = document.createRange(); g.selectNodeContents(c); return new Set(Array.from(g.getClientRects()).map(x => Math.round(x.bottom))).size; };
                    return { ws: [rows[0].cells[0], rows[0].cells[rows[0].cells.length - 1]].map(c => getComputedStyle(c).whiteSpace), hash: rows.every(r => ln(r.cells[r.cells.length - 1]) === 1), heat: rows.filter(r => !r.cells[0].querySelector(".pill")).every(r => ln(r.cells[0]) === 1) } }""")
                ok(hh["ws"] == ["nowrap", "nowrap"] and hh["hash"] and hh["heat"], "1280 px: heat ids and hashes stay on one line in the per-heat results")
            pg.click('#modes button[data-m="mSer"]')
            cut = pg.evaluate("""() => Array.from(document.querySelectorAll(".tw")).filter(e => e.getBoundingClientRect().width > 0 && e.scrollWidth - e.clientWidth > 1).map(e => e.id || e.className)""")
            ok(not cut, "%d px: meter-series tables show every column (%s)" % (width, cut))
            pg.click('#modes button[data-m="mLog"]')
            pg.click('#tabs button[data-t="t5"]')
            def clean():
                return not re.search(CLAIM, " ".join([pg.inner_text("#dashInfo"), pg.inner_text("#dashCharts"), pg.inner_text("#dashTable"), pg.eval_on_selector("#dashProv", "e => e.selectedOptions[0].text")]), re.I) and LINE in pg.inner_text("#dashTable") and pg.is_disabled("#dashProv")
            ok(pg.input_value("#dashSrc") == "plant" and pg.input_value("#dashProv") == "plant-supplied-log" and pg.locator("#dashCharts svg").count() == 3 and clean(), "%d px: dashboard shows both logs, plant-supplied, with the line, label fixed" % width)
            # waterfall: only with Plant A analyzer data loaded; bars equal the engine numbers; text table; label and title
            wf = pg.evaluate("""async () => { const P = window.HLPlant, E = window.HeatLedgerEngine, t = {};
                for (const k of ["heat1", "heat2", "series"]) t[k] = await (await fetch(P.BASE + P.FILES[k])).text();
                const w = P.analyse(E, t).checks.window; const bars = Array.from(document.querySelectorAll("#dashWaterfall rect.wf-bar")).map(r => +r.dataset.kwh);
                return { w: [w.analyzer, w.panel, w.remainder], bars, title: document.querySelector("#dashWaterfall h3").innerText, aria: document.querySelector("#dashWaterfall svg").getAttribute("aria-label"), table: document.querySelectorAll("#dashWaterfall table tr").length, cap: document.querySelector("#dashWaterfall p.note").innerText, texts: Array.from(document.querySelectorAll("#dashWaterfall svg text")).map(x => x.textContent) }; }""")
            ok(wf["bars"] == wf["w"] and "Where the analyzer kWh sit" in wf["title"] and wf["aria"].startswith("Where the analyzer kWh sit") and wf["table"] == 4 and wf["cap"] == "plant-supplied analyzer export (not independently audited)" and all(("%.1f kWh" % v) in wf["texts"] for v in wf["w"]), "%d px: waterfall bars equal the engine numbers, each labelled, with a text table" % width)
            g = pg.evaluate("""() => { const r = e => e.getBoundingClientRect(), b = Array.from(document.querySelectorAll("#dashWaterfall rect.wf-bar")).map(r);
                return { b2top: b[1].top, b3bottom: b[2].bottom, b3h: b[2].height, conn: document.querySelectorAll("#dashWaterfall .wf-conn").length, labels: Array.from(document.querySelectorAll("#dashWaterfall svg text")).map(x => x.textContent).filter(x => !/kWh$/.test(x)) }; }""")
            ok(abs(g["b3bottom"] - g["b2top"]) < 1.5 and g["b3h"] > 0 and g["conn"] == 2 and g["labels"] == ["Analyzer", "total", "Logged heats", "(panel-meter", "sum)", "Between heats", "(analyzer", "minus panel)"], "%d px: bar 3 floats from the top of bar 2, connectors, new labels" % width)
            tb = pg.evaluate("""() => { const r = e => e.getBoundingClientRect(), t = document.querySelector("#dashTable table"), hs = Array.from(t.querySelectorAll("tr:first-child th")), rows = Array.from(t.querySelectorAll("tr")).slice(1);
                const ov = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
                const cols = rows.map(tr => Array.from(tr.children).map(r)), align = rows.every((tr, k) => [0, 1, 2, 3, 4].filter(i => i < 4 || innerWidth > 600).every(i => { const h = r(hs[i]), c = cols[k][i]; return Math.abs((h.left + h.right) / 2 - (c.left + c.right) / 2) < 0.6 * Math.max(h.width, c.width) + 1 && h.left < c.right && c.left < h.right; }));
                const noOverlap = cols.every(c => c.every((a, i) => c.every((b, j) => i >= j || !ov(a, b))));
                const two = cols.every(c => c[4].top >= c[0].bottom - 1 && c[0].top === c[3].top || innerWidth > 600);
                return { n: rows.length, align, noOverlap, two, wide: innerWidth > 600, fits: t.scrollWidth <= t.clientWidth + 1 }; }""")
            ok(tb["n"] > 0 and tb["align"] and tb["noOverlap"] and tb["fits"] and (tb["two"] or tb["wide"]), "%d px: Last receipts columns line up under their headers, no overlap%s" % (width, "" if tb["wide"] else ", two lines per row"))
            tp = pg.evaluate("""() => ({ bars: Array.from(document.querySelectorAll("#dashWaterfall rect.wf-bar")).map(r => [r.dataset.tip, r.dataset.kwh]), pts: Array.from(document.querySelectorAll(".chartcard circle[data-tip]")).length, ind: (() => { const n = document.getElementById("tabs"), i = n.querySelector(".tind"), b = n.querySelector(".on"); return !!i && i.style.transform.indexOf("translate(" + b.offsetLeft + "px") === 0; })() })""")
            ok(len(tp["bars"]) == 3 and all(t.endswith(": %.1f kWh" % float(k)) for t, k in tp["bars"]) and tp["pts"] > 0 and tp["ind"], "%d px: tooltips carry the exact values (%s); the tab pill sits under the active tab" % (width, [t for t, k in tp["bars"]]))
            if width == 360:
                small = pg.evaluate("""() => Array.from(document.querySelectorAll("a,button,input:not([type=checkbox]),select,textarea,summary")).filter(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 0 && r.height < 43.5 && !e.closest("[hidden],.sr") && getComputedStyle(e).visibility !== "hidden"; }).map(e => e.tagName + (e.id ? "#" + e.id : ""))""")
                ok(not small, "360 px: every visible tap target is at least 44 px tall on the dashboard (%s)" % small[:5])
            pg.select_option("#dashSrc", "demo")
            ok(pg.locator("#dashWaterfall").count() == 0, "%d px: no waterfall on the synthetic demo" % width)
            pg.select_option("#dashSrc", "plant")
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
        # motion: under test the page is final at once; with ?motion=1 the key numbers count up and end on the same text; reduced motion is final at once
        def tiles(pg):
            pg.click('#tabs button[data-t="t4"]'); pg.click("#loadPlant"); pg.wait_for_selector("#plantOut table", timeout=60000)
            pg.click('#modes button[data-m="mLog"]'); return pg.eval_on_selector_all("#sumTiles .tile b", "e => e.map(x => x.textContent)")
        pg = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); pg.goto(a.base + "index.html")
        final = tiles(pg); ok(pg.evaluate("() => document.documentElement.classList.contains('nomotion')") and len(final) == 4 and not pg.locator("[data-fx]").count(), "motion off under test: numbers final, DOM untouched")
        pg = br.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce").new_page(); pg.goto(a.base + "index.html?motion=1")
        ok(tiles(pg) == final and not pg.locator("[data-fx]").count(), "reduced motion: numbers final at once")
        pg = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); pg.goto(a.base + "index.html?motion=1")
        pg.click('#tabs button[data-t="t4"]'); pg.click("#loadPlant"); pg.wait_for_selector("#plantOut table", timeout=60000); pg.click('#modes button[data-m="mLog"]')
        pg.wait_for_timeout(150); mid = pg.eval_on_selector_all("#sumTiles .tile b", "e => e.map(x => x.textContent)")
        pg.wait_for_timeout(900); end = pg.eval_on_selector_all("#sumTiles .tile b", "e => e.map(x => x.textContent)")
        ok(end == final and mid != final, "motion on: numbers count up (%s at 150 ms) and end on the exact final text (%s)" % (mid, end))
        br.close()
    print("console errors:", errors or "none")
    if errors:
        bad.append("console errors")
    print("RESULT:", "ALL OK" if not bad else "%d failed" % len(bad)); sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
