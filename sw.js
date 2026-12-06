// Femoria servis çalışanı: önce ağ, ağ yoksa son kopya. Yalnızca aynı siteden gelen GET istekleri.
// Supabase, ödeme ve harita istekleri (başka alan adları) hiç önbelleğe alınmaz.
const CACHE = "femoria-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // E-posta onay / şifre yenileme dönüşündeki tek kullanımlık kodlu adresler ve hata adresleri önbelleğe girmez
  const sensitive = /[?&](code|token|access_token|refresh_token|error|error_description)=/i.test(url.search);
  if (sensitive) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      // Yalnız başarılı, "no-store/private" işaretlenmemiş yanıtlar saklanır
      if (res.ok && !/no-store|private/i.test(res.headers.get("Cache-Control") || "")) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await caches.match("./") || await caches.match("index.html"); if (home) return home; }
      throw err;
    }
  })());
});
