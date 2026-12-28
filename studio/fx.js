/* Motion for the Studio. Presentation only: it never computes a number, it only replays the text the page already holds.
   Off (the page is left exactly as rendered) when the user prefers reduced motion, when the page is driven by a test
   browser (navigator.webdriver), or with ?motion=0. ?motion=1 turns it on again for a test browser (used for recordings). */
(function () {
  "use strict";
  var de = document.documentElement, q = location.search, mm = window.matchMedia ? window.matchMedia.bind(window) : null;
  var reduced = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var test = navigator.webdriver === true && !/[?&]motion=1\b/.test(q);
  if (reduced || test || /[?&]motion=0\b/.test(q)) { de.classList.add("nomotion"); return; }

  // cursor light: CSS variables on the card under the pointer, at most once per frame; not on touch
  if (mm && mm("(hover: hover) and (pointer: fine)").matches) {
    var pend = null, px = 0, py = 0;
    de.classList.add("fx-light");
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      px = e.clientX; py = e.clientY; if (pend) return;
      pend = requestAnimationFrame(function () {
        pend = null; var t = document.elementFromPoint(px, py), c = t && t.closest && t.closest(".card");
        if (!c) return; var r = c.getBoundingClientRect(); c.style.setProperty("--mx", (px - r.left).toFixed(0) + "px"); c.style.setProperty("--my", (py - r.top).toFixed(0) + "px");
      });
    }, { passive: true });
  }

  // key numbers: count up over 600 ms, then write back the exact text that was rendered
  var NUM = /\d+(?:\.\d+)?/g, recent = {};
  function count(b) {
    if (b.getAttribute("data-fx") || !b.offsetParent) return;
    var fin = b.textContent; if (!/\d/.test(fin)) return;
    var host = b.closest("[id]"), key = host ? host.id : "", now = performance.now();
    if (key) { if (recent[key] && now - recent[key] < 1500) return; recent[key] = now; } // sliders re-render often: do not replay each time
    b.setAttribute("data-fx", "1");
    var t0 = now, last = fin;
    (function step(t) {
      if (!b.isConnected || b.textContent !== last) return; // replaced by the page meanwhile: leave its text alone
      var k = Math.min(1, (t - t0) / 600);
      if (k >= 1) { b.textContent = fin; return; }
      var e = 1 - Math.pow(1 - k, 3);
      last = fin.replace(NUM, function (m) { var d = (m.split(".")[1] || "").length; return (parseFloat(m) * e).toFixed(d); });
      b.textContent = last; requestAnimationFrame(step);
    })(t0);
  }

  // lines and bars draw in
  function decorate(root) {
    root.querySelectorAll(".chartcard svg polyline").forEach(function (n) { n.classList.add("fx-wipe"); });
    root.querySelectorAll(".chartcard svg circle,.chartcard svg rect").forEach(function (n) { if (!n.classList.contains("wf-bar")) n.classList.add("fx-pop"); });
    root.querySelectorAll("#gantt svg rect").forEach(function (n) { if (n.getAttribute("height") === "34") n.classList.add("fx-growx"); });
  }
  function scan(n) {
    if (n.nodeType !== 1) return;
    if (n.matches(".tile b")) count(n); else n.querySelectorAll(".tile b").forEach(count);
    decorate(n);
  }
  function start() {
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(scan); }); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
