// Keeps the Operator view working offline once it has been loaded once, and picks up new deploys.
// Network first (revalidating, so the browser's HTTP cache cannot serve an old copy), with a 2-second limit;
// the cache answers when the network is offline, fails or is slow. The cache name is stamped by
// studio/stamp_sw.js from the files below, so it changes whenever they (or this logic) change.
const CACHE = "hl-operator-e0c947d77f40", FILES = ["operator.html", "operator.js", "engine.js"], NET_LIMIT_MS = 2000;
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !FILES.some(f => u.pathname.endsWith("/" + f))) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = new Request(u.origin + u.pathname); // one entry per file, whatever the query string
    const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); cache.put(key, r.clone()); return r; });
    e.waitUntil(net.catch(() => { }));
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error("slow")), NET_LIMIT_MS))]); }
    catch (err) { const hit = await cache.match(key); return hit || net; }
  })());
});
