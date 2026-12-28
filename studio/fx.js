/* Presentation only. Motion is off under reduced motion, in a test browser (webdriver) and with ?motion=0; ?motion=1 forces it on. */
(function () {
  "use strict";
  var d = document, de = d.documentElement, q = location.search, mm = window.matchMedia ? matchMedia.bind(window) : null, tip, px = 0, py = 0, pend = 0;
  var off = !!(mm && mm("(prefers-reduced-motion: reduce)").matches) || (navigator.webdriver === true && !/[?&]motion=1\b/.test(q)) || /[?&]motion=0\b/.test(q);
  if (off) de.classList.add("nomotion");
  var light = !off && mm && mm("(hover: hover) and (pointer: fine)").matches; if (light) de.classList.add("fx-light");
  function pointer(e) {
    px = e.clientX; py = e.clientY;
    if (tip.classList.contains("on")) tip.style.transform = "translate(" + Math.max(4, Math.min(px + 12, innerWidth - tip.offsetWidth - 6)) + "px," + Math.max(4, py - 38) + "px)";
    if (!light || e.pointerType === "touch" || pend) return;
    pend = requestAnimationFrame(function () { pend = 0; var t = d.elementFromPoint(px, py), c = t && t.closest && t.closest(".card"); if (!c) return; var r = c.getBoundingClientRect(); c.style.setProperty("--mx", (px - r.left | 0) + "px"); c.style.setProperty("--my", (py - r.top | 0) + "px"); });
  }
  function ready() {
    tip = d.createElement("div"); tip.id = "tip"; tip.setAttribute("role", "tooltip"); d.body.appendChild(tip);
    d.addEventListener("pointermove", pointer, { passive: true });
    d.addEventListener("pointerover", function (e) { var s = e.target.closest && e.target.closest("[data-tip]"); tip.classList.toggle("on", !!s); if (s) { tip.textContent = s.getAttribute("data-tip"); pointer(e); } });
    var n = d.getElementById("tabs"), i = d.createElement("i");
    if (n) { // sliding tab pill
      i.className = "tind"; n.insertBefore(i, n.firstChild);
      var place = function () { var b = n.querySelector(".on"); if (!b) return; de.classList.add("hasind"); i.style.height = b.offsetHeight + "px"; i.style.transform = "translate(" + b.offsetLeft + "px," + b.offsetTop + "px) scale(" + b.offsetWidth / 100 + ",1)"; if (n.scrollWidth > n.clientWidth) n.scrollTo({ left: b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2, behavior: off ? "auto" : "smooth" }); };
      n.addEventListener("click", function () { requestAnimationFrame(place); }); addEventListener("resize", place); place(); if (d.fonts && d.fonts.ready) d.fonts.ready.then(place);
    }
    if (!off) new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(scan); }); }).observe(d.body, { childList: true, subtree: true });
  }
  // count-up: once per block, 600 ms, then the exact rendered text is written back
  var NUM = /\d+(?:\.\d+)?/g, done = {};
  function count(b) {
    if (b.getAttribute("data-fx") || !b.offsetParent) return;
    var fin = b.textContent, h = b.closest("[id]"), k = h ? h.id : ""; if (!/\d/.test(fin) || (k && done[k])) return;
    done[k] = 1; b.setAttribute("data-fx", "1");
    var t0 = performance.now(), last = fin;
    (function step(t) {
      if (!b.isConnected || b.textContent !== last) return;
      var p = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - p, 3);
      if (p >= 1) { b.textContent = fin; return; }
      last = fin.replace(NUM, function (m) { return (parseFloat(m) * e).toFixed((m.split(".")[1] || "").length); }); b.textContent = last; requestAnimationFrame(step);
    })(t0);
  }
  function scan(n) {
    if (n.nodeType !== 1) return;
    if (n.matches(".tile b")) count(n); else n.querySelectorAll(".tile b").forEach(count);
    n.querySelectorAll(".chartcard svg polyline").forEach(function (x) { x.classList.add("fx-wipe"); });
    n.querySelectorAll(".chartcard svg circle,.chartcard svg rect").forEach(function (x) { if (!x.classList.contains("wf-bar")) x.classList.add("fx-pop"); });
    n.querySelectorAll("#gantt svg rect").forEach(function (x) { if (x.getAttribute("height") === "34") x.classList.add("fx-growx"); });
  }
  // phone: label each cell of a wide table with its column header so rows can stack (CSS does the layout)
  var cp = 0;
  function cards() { cp = 0; d.querySelectorAll(".tw table").forEach(function (t) { var h = t.rows[0]; if (!h || h.cells.length < 4 || h.querySelector("td") || t.closest("#dashTable") || t.querySelector(".cell,tr+tr th")) return; var l = [].map.call(h.cells, function (c) { return (c.firstChild || c).textContent.trim(); }); [].forEach.call(t.rows, function (r, i) { if (i) [].forEach.call(r.cells, function (c, j) { c.setAttribute("data-l", l[j] || ""); }); }); t.setAttribute("data-card", ""); }); }
  function watch() { cards(); new MutationObserver(function () { if (!cp) cp = requestAnimationFrame(cards); }).observe(d.body, { childList: true, subtree: true }); }
  if (d.body) { ready(); watch(); } else d.addEventListener("DOMContentLoaded", function () { ready(); watch(); });
})();
