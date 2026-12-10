#!/usr/bin/env python3
"""Browser test and screenshots for studio/operator.html at 360x740 (Playwright with Chrome; a development tool, not run in CI).

    python tools/test_operator_ui.py              # starts a local server, tests, writes design/11..14_operator_*.png
    python tools/test_operator_ui.py --base https://joshuakarthik2005.github.io/heatledger/studio/ --no-shots

Checks: no horizontal scroll, large tap targets, text contrast, the Start / Tapped flow records a heat in the phone's
storage, the page works offline after one load, no console errors. All data is the synthetic demo day.
"""
import argparse, functools, http.server, os, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "design")
W, H = 360, 740


def lum(rgb):
    c = [x / 255 for x in rgb]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def update_flow_test(ok):
    """A phone that already has the page cached, then a deploy: the new build must show without waiting out the HTTP cache.
    The server sends GitHub Pages' Cache-Control: max-age=600. Uses a temporary copy of studio/."""
    import shutil, subprocess, tempfile
    from playwright.sync_api import sync_playwright
    tmp = tempfile.mkdtemp(); d = os.path.join(tmp, "studio")
    shutil.copytree(os.path.join(ROOT, "studio"), d, ignore=shutil.ignore_patterns("samples", "operator_screens"))

    class Pages(http.server.SimpleHTTPRequestHandler):
        def end_headers(self):
            self.send_header("Cache-Control", "max-age=600"); super().end_headers()
        def log_message(self, *args): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Pages, directory=d))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/operator.html?speed=0" % srv.server_address[1]
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome"); ctx = br.new_context(viewport={"width": W, "height": H}); pg = ctx.new_page()
        pg.goto(url); pg.wait_for_function("navigator.serviceWorker.ready.then(r => !!r.active)"); pg.reload(); pg.wait_for_function("!!navigator.serviceWorker.controller")
        before = pg.evaluate("caches.keys()")
        with open(os.path.join(d, "operator.js"), "a") as f: f.write("\nwindow.__build = 'v2';\n")  # a deploy: changed file, restamped sw.js
        subprocess.run(["node", os.path.join(d, "stamp_sw.js")], check=True, capture_output=True)
        seen = None
        for n in (1, 2):
            pg.close(); pg = ctx.new_page(); pg.goto(url)
            for _ in range(20):
                try:
                    seen = pg.evaluate("window.__build || null")
                    if seen == "v2": break
                except Exception: pass
                pg.wait_for_timeout(300)
            if seen == "v2": break
        ok(seen == "v2", "after a deploy the new build shows within %d load(s) although the server allows caching for 10 minutes" % n)
        def keys():
            try: return pg.evaluate("caches.keys()")
            except Exception: return None  # the page is reloading because the new service worker took over
        after = keys()
        for _ in range(20):  # the new service worker activates a moment after the page shows the new build
            if after and after != before: break
            pg.wait_for_timeout(300); after = keys()
        ok(after is not None and after != before, "the cache name changed with the deploy: %s -> %s" % (before, after))
        pg.wait_for_load_state("load"); pg.wait_for_timeout(800)
        ctx.set_offline(True); pg.goto(url)
        ok(pg.inner_text("#go") in ("Start", "Tapped") and pg.evaluate("window.__build") == "v2", "offline reload still works, on the new build")
        br.close()
    srv.shutdown()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="")
    ap.add_argument("--no-shots", action="store_true")
    a = ap.parse_args()
    server = None
    if not a.base:
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, "studio"))
        handler.log_message = lambda *args, **kw: None
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        a.base = "http://127.0.0.1:%d/" % server.server_address[1]
    from playwright.sync_api import sync_playwright
    bad, errors = [], []

    def ok(c, m):
        print(("pass " if c else "FAIL ") + m)
        if not c:
            bad.append(m)

    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        ctx = br.new_context(viewport={"width": W, "height": H}, is_mobile=True, has_touch=True, service_workers="allow")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and "favicon" not in (m.location.get("url") or "") and errors.append(m.text))
        url = a.base + "operator.html?speed=0"
        pg.goto(url)
        pg.evaluate("localStorage.clear()"); pg.reload()
        noscroll = lambda: pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth")
        shot = lambda name: None if a.no_shots else pg.screenshot(path=os.path.join(OUT, name))

        # waiting
        ok(pg.inner_text("#go") == "Start" and pg.inner_text("#big") == "15", "next heat: Start button, countdown 15 min")
        ok("SYNTHETIC" in pg.inner_text("#syn"), "labelled synthetic")
        ok("viewport-fit=cover" in pg.evaluate("document.querySelector('meta[name=viewport]').content"), "viewport-fit=cover is set")
        ok(float(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.app')).paddingBottom)")) >= 80, "bottom padding is at least 80 px (safe-area inset is added on top on iPhone)")
        ok(pg.is_hidden("#early"), "no early-start line before Start")
        ok(noscroll(), "no horizontal scroll at %dx%d (waiting)" % (W, H))
        box = pg.locator("#go").bounding_box()
        ok(box["height"] >= 72 and box["width"] >= 300, "Start button is %dx%d px" % (box["width"], box["height"]))
        rb = pg.locator("#reset").bounding_box(); ok(rb["height"] >= 48, "secondary button is %d px tall" % rb["height"])
        col = pg.evaluate(r"""() => { const c = e => getComputedStyle(document.querySelector(e)); const rgb = s => s.match(/\d+/g).slice(0, 3).map(Number);
          return { bigFg: rgb(c('#big').color), cardBg: rgb(c('.card').backgroundColor), goFg: rgb(c('#go').color), goBg: rgb(c('#go').backgroundColor), stFg: rgb(c('#status').color), stBg: rgb(c('#status').backgroundColor), unit: rgb(c('#unit').color) }; }""")
        pairs = {"big number": (col["bigFg"], col["cardBg"]), "button": (col["goFg"], col["goBg"]), "status": (col["stFg"], col["stBg"]), "unit text": (col["unit"], col["cardBg"])}
        for k, (f, b) in pairs.items():
            ok(contrast(f, b) >= 7, "contrast %s %.1f:1 (need 7:1)" % (k, contrast(f, b)))
        shot("11_operator_waiting.png")

        # Start -> melting
        pg.click("#go"); ok(pg.inner_text("#go") == "Tapped", "after Start the button says Tapped")
        pg.evaluate("window.__operator.setNow(window.__operator.plan()[0].start - 5); window.__operatorRender()")
        ok(noscroll(), "no horizontal scroll (melting)")
        ok(pg.is_visible("#early") and pg.inner_text("#early") == "Started early; the wait comes from the pour schedule.", "Start 15 min early shows the early-start line")
        ok(pg.evaluate("() => { window.scrollTo(0, document.documentElement.scrollHeight); const r = ['#reset', '#offline', '.foot a'].map(s => document.querySelector(s).getBoundingClientRect().bottom); return r.every(b => b <= window.innerHeight - 80); }"), "scrolled to the bottom, Restart, Offline line and Studio link sit at least 80 px above the screen edge")
        pg.evaluate("window.scrollTo(0, 0)")
        ok("min until the metal is ready" in pg.inner_text("#unit"), "melting countdown: %s %s" % (pg.inner_text("#big"), pg.inner_text("#unit")))
        shot("12_operator_melting.png")

        # Tapped -> a heat is recorded
        pg.evaluate("window.__operator.setNow(window.__operator.plan()[0].first_due); window.__operatorRender()")
        pg.click("#go")
        rec = pg.evaluate("JSON.parse(localStorage.getItem('hl_operator_v1')).records")
        ok(len(rec) == 1 and rec[0]["heat"] == "H01" and rec[0]["synthetic"] is True and rec[0]["tapped"] == "08:50", "Tapped recorded H01 in storage: %s" % rec[0])
        ok("Recorded H01" in pg.inner_text("#note") and pg.inner_text("#go") == "Start" and "Heat 2 of" in pg.inner_text("#heat"), "page shows the saved heat and moves to heat 2")
        ok("1 heat saved" in pg.inner_text("#saved"), "saved counter: %s" % pg.inner_text("#saved"))
        ok(noscroll(), "no horizontal scroll (after tap)")
        shot("13_operator_recorded.png")

        # offline
        pg.goto(url); pg.wait_for_function("navigator.serviceWorker.ready.then(r => !!r.active)")
        pg.reload(); pg.wait_for_function("!!navigator.serviceWorker.controller")
        ctx.set_offline(True)
        pg.goto(url); ok(pg.inner_text("#heat").startswith("Heat 2 of"), "offline reload works and keeps the saved heat")
        pg.click("#go"); ok(pg.inner_text("#go") == "Tapped", "offline: Start works")
        pg.wait_for_timeout(300); shot("14_operator_offline.png")
        ctx.set_offline(False)
        br.close()
    update_flow_test(ok)
    print("console errors:", errors or "none")
    if errors:
        bad.append("console errors")
    print("RESULT:", "ALL OK" if not bad else "%d failed" % len(bad))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
