// Femoria servis çalışanı. Yalnızca aynı siteden gelen GET istekleri; Supabase, ödeme ve harita (başka alan adları) hiç önbelleğe alınmaz.
// Strateji:
//   • Kod ve sayfa (index.html, js/*.js, css/*.css): AĞ ÖNCE (4 sn'de yanıt gelmezse son kopya). Dosya adları sürüm eki taşımadığı için
//     "önbellek önce" kullanılmaz: eski bir js modülüyle yeni bir modül karışırsa içe aktarma adları uyuşmaz ve site açılmaz.
//   • assets/ (logo, simge, illüstrasyon): ÖNBELLEK ÖNCE + arka planda yenile (stale-while-revalidate); değişse bile bir sonraki açılışta güncellenir.
//   • Sunucunun ürettiği adresler (/api, /p/, /m/, /sitemap.xml, /robots.txt) hiç önbelleğe girmez: paylaşım önizlemesi hep taze olsun.
// Sürüm yenileme: CACHE adı değişince eski önbellek activate'te silinir; skipWaiting + clients.claim yeni çalışanı hemen devreye alır.
const CACHE = "femoria-v3";
const NET_TIMEOUT_MS = 4000;
const OFFLINE = ["offline.html", "css/static-page.css", "js/offline.js"]; // çevrimdışı yedek sayfası ve varlıkları

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(OFFLINE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const SERVER_PATHS = /^\/(api\/|p\/|m\/|sitemap\.xml$|robots\.txt$)/;
const storable = (res) => res.ok && !/no-store|private/i.test(res.headers.get("Cache-Control") || ""); // yalnız başarılı, "no-store/private" olmayan yanıtlar

async function networkFirst(req) {
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), NET_TIMEOUT_MS));
  const net = fetch(req).then(async (res) => { if (storable(res)) { const c = await caches.open(CACHE); c.put(req, res.clone()); } return res; });
  try {
    return await Promise.race([net, timeout]);
  } catch (err) {
    const hit = await caches.match(req);
    if (hit) { net.catch(() => {}); return hit; } // zaman aşımında son kopya; ağ isteği arka planda önbelleği yine tazeler
    if (req.mode === "navigate") {
      const home = await caches.match("./") || await caches.match("index.html"); if (home) return home;
      const off = await caches.match("offline.html"); // hiç kopya yoksa (ilk ziyaret çevrimdışı) sade çevrimdışı sayfası
      if (off) { net.catch(() => {}); return off; }
    }
    return net; // kopya yoksa ağın sonucunu (ya da hatasını) bekle
  }
}

async function staleWhileRevalidate(req) {
  const hit = await caches.match(req);
  const refresh = fetch(req).then(async (res) => { if (storable(res)) { const c = await caches.open(CACHE); c.put(req, res.clone()); } return res; });
  if (hit) { refresh.catch(() => {}); return hit; }
  return refresh;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (SERVER_PATHS.test(url.pathname)) return;
  // E-posta onay / şifre yenileme dönüşündeki tek kullanımlık kodlu adresler ve hata adresleri önbelleğe girmez
  const sensitive = /[?&](code|token|access_token|refresh_token|error|error_description)=/i.test(url.search);
  if (sensitive) return;
  e.respondWith(/\/assets\//.test(url.pathname) && req.mode !== "navigate" ? staleWhileRevalidate(req) : networkFirst(req));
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
