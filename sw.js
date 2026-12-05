// Femoria servis çalışanı: önce ağ, ağ yoksa son kopya. Yalnızca aynı siteden gelen GET istekleri.
// Supabase, ödeme ve harita istekleri (başka alan adları) hiç önbelleğe alınmaz.
const CACHE = "femoria-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await caches.match("./") || await caches.match("index.html"); if (home) return home; }
      throw err;
    }
  })());
});
