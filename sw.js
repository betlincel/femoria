// Femoria servis çalışanı: önce ağ, ağ yoksa son kopya. Yalnızca aynı siteden gelen GET istekleri.
// Supabase, ödeme ve harita istekleri (başka alan adları) hiç önbelleğe alınmaz.
const CACHE = "femoria-v3";
const OFFLINE = ["offline.html", "css/static-page.css", "js/offline.js"]; // çevrimdışı yedek sayfası ve varlıkları

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(OFFLINE)).catch(() => {}).then(() => self.skipWaiting()));
});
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
      if (req.mode === "navigate") {
        const home = await caches.match("./") || await caches.match("index.html");
        if (home) return home;
        const off = await caches.match("offline.html"); // hiç kopya yoksa (ilk ziyaret çevrimdışı) sade çevrimdışı sayfası
        if (off) return off;
      }
      throw err;
    }
  })());
});

// ---------- Web push ----------
// Sunucu (supabase/functions/_shared/push.ts) şifreli bir JSON yollar: { title, body, link, tag, kind }.
// Mesaj bildirimlerinde metin yoktur (kilit ekranı gizliliği). Bildirim her zaman gösterilir (userVisibleOnly kuralı).
const GENERIC = { title: "Femoria", body: "Yeni bir bildiriminiz var.", link: null, tag: "femoria", kind: "" };

// Yalnız site içi yol ("/sohbet/ID"): "//", şema ve satır sonu reddedilir; açık yönlendirme olmaz
const safePath = (l) => (typeof l === "string" && l.length <= 200 && /^\/[\w\-/?=&%.]*$/.test(l) && !l.startsWith("//") ? l : null);

self.addEventListener("push", (e) => {
  let d = GENERIC;
  try { const j = e.data ? e.data.json() : null; if (j && typeof j === "object") d = { ...GENERIC, ...j }; } catch { /* bozuk yük: genel bildirim */ }
  const tag = typeof d.tag === "string" && d.tag ? d.tag.slice(0, 60) : "femoria";
  e.waitUntil(self.registration.showNotification(String(d.title || GENERIC.title).slice(0, 100), {
    body: String(d.body || "").slice(0, 160),
    icon: "assets/icon-192.png",
    badge: "assets/icon-192.png",
    tag,                    // aynı etiketli bildirimler tek satırda birleşir
    renotify: true,         // yenisi gelince yine haber ver
    lang: "tr",
    data: { link: safePath(d.link) },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const link = safePath(e.notification.data && e.notification.data.link) || "/bildirimler";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const mine = wins.find((c) => { try { return new URL(c.url).origin === self.location.origin; } catch { return false; } });
    if (mine) {
      try { await mine.focus(); } catch { /* odak verilemedi */ }
      mine.postMessage({ type: "femoria:go", link }); // sayfa kendi yönlendiricisiyle açar (yeniden yükleme yok)
      return;
    }
    await self.clients.openWindow(new URL("./#" + link, self.registration.scope).href);
  })());
});
