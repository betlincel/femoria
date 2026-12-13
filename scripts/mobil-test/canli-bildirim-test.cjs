// Canlı bildirim + push arayüzü testi (Realtime ve tarayıcı push API'si sahte):
//   BASE=http://localhost:5391 SHOT_DIR=/tmp/shots-t10 node scripts/mobil-test/canli-bildirim-test.cjs [genişlik] [ios]
const { open } = require(+process.argv[2] >= 1000 ? "./harness-masaustu.cjs" : "./harness.cjs");
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const KINDS = ["yeni_siparis", "mesaj", "fiyat_dustu", "kargoda", "iptal", "teklif", "mesaj", "hos_geldin"];
const ALL = Array.from({ length: 34 }, (_, i) => ({
  id: `n${i + 1}`, kind: KINDS[i % KINDS.length], subject: `Bildirim ${i + 1}: ${["Yeni sipariş", "Bahar Kaya size yeni bir mesaj gönderdi", "Favorinizdeki ürünün fiyatı düştü", "Siparişiniz kargoda", "Sipariş iptal edildi", "Yeni teklif", "Zeynep D. size yeni bir mesaj gönderdi", "Femoria'ya hoş geldiniz"][i % 8]}`,
  body: "Ayrıntı metni; iki satıra sığmayan uzun bir açıklama burada kırpılmalı ve taşma yapmamalıdır, ekran dar olsa bile.", link: i % 8 === 1 ? "/sohbet/c1" : "/siparislerim", created_at: ago(5 + i * 40), read_at: i < 3 ? null : ago(1),
}));
const FAKE_KEY = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
(async () => {
  const w = +process.argv[2] || 390;
  const ios = process.argv[3] === "ios";
  const t = await open({ width: w, loggedIn: true });
  const { page } = t;
  const log = [], reqs = [];
  const H = { "access-control-allow-origin": "*", "access-control-expose-headers": "*", "content-type": "application/json" };
  // push anahtarı tanımlı gibi
  await page.route(/\/js\/config\.js/, async (route) => {
    const r = await route.fetch(); let body = await r.text();
    body = body.replace('vapidPublicKey: ""', `vapidPublicKey: "${FAKE_KEY}"`);
    route.fulfill({ response: r, body });
  });
  await page.route(/\/rest\/v1\/notifications/, (route) => {
    const req = route.request(); const u = new URL(req.url());
    reqs.push(u.search);
    if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { ...H, "content-range": "*/3" }, body: "" });
    let rows = ALL;
    const k = u.searchParams.get("kind");
    if (k) { const set = k.replace(/^in\.\(|\)$/g, "").split(","); rows = rows.filter((n) => set.includes(n.kind)); }
    const before = u.searchParams.get("created_at"); if (before) { const b = before.replace(/^lt\./, ""); rows = rows.filter((n) => n.created_at < b); }
    return route.fulfill({ status: 200, headers: H, body: JSON.stringify(rows.slice(0, +u.searchParams.get("limit") || 30)) });
  });
  await page.route(/\/rest\/v1\/rpc\/mark_notifications_read/, (route) => route.fulfill({ status: 200, headers: H, body: "1" }));
  await page.route(/\/rest\/v1\/rpc\/register_push_subscription/, (route) => { log.push("RPC register " + route.request().postData().slice(0, 140)); route.fulfill({ status: 200, headers: H, body: '"id1"' }); });
  await page.route(/\/rest\/v1\/push_subscriptions/, (route) => { log.push("push_subscriptions " + route.request().method()); route.fulfill({ status: 204, headers: H, body: "" }); });
  await page.route(/\/rest\/v1\/profiles/, (route) => {
    const prof = { id: "u1", full_name: "Deneme Kullanıcı", email_verified: true, created_at: "2026-01-01T00:00:00Z", kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", notifications_enabled: true, notification_prefs: {} };
    route.fulfill({ status: 200, headers: H, body: JSON.stringify(/pgrst\.object/.test(route.request().headers().accept || "") ? prof : [prof]) });
  });
  // sahte Realtime (Phoenix protokolü)
  let sock = null, joins = 0;
  await page.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
    sock = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(raw);
      if (m.event === "phx_join") {
        joins++; if (/notif-/.test(m.topic)) ws._topic = m.topic;
        const ch = (m.payload.config.postgres_changes || []).map((c, i) => ({ id: 100 + i, ...c }));
        ws.send(JSON.stringify({ topic: m.topic, event: "phx_reply", payload: { status: "ok", response: { postgres_changes: ch } }, ref: m.ref, join_ref: m.join_ref }));
      } else if (m.event === "heartbeat") ws.send(JSON.stringify({ topic: "phoenix", event: "phx_reply", payload: { status: "ok", response: {} }, ref: m.ref }));
      else ws.send(JSON.stringify({ topic: m.topic, event: "phx_reply", payload: { status: "ok", response: {} }, ref: m.ref }));
    });
  });
  const push = (n) => sock && sock._topic && sock.send(JSON.stringify({ topic: "realtime:notif-u1-x".slice(0, 0) + (sock._topic || ""), event: "postgres_changes", payload: { ids: [100], data: { schema: "public", table: "notifications", commit_timestamp: new Date().toISOString(), type: "INSERT", record: n, columns: [], errors: null } }, ref: null }));
  // topic'i yakala
  await page.addInitScript(({ ios }) => {
    if (ios) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1" });
    // sahte push API: izin 'default' → requestPermission 'granted'
    let perm = "default";
    try { Object.defineProperty(Notification, "permission", { get: () => perm }); } catch {}
    Notification.requestPermission = async () => { perm = "granted"; window.__asked = (window.__asked || 0) + 1; return "granted"; };
    let sub = null;
    const key = new Uint8Array(65).fill(4);
    const mk = () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/fake123456789", options: { applicationServerKey: null }, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } }; }, unsubscribe: async () => { sub = null; return true; } });
    const reg = { active: {}, pushManager: { getSubscription: async () => sub, subscribe: async (o) => { window.__subOpts = Object.keys(o).join(); sub = mk(); sub.options.applicationServerKey = o.applicationServerKey.buffer; return sub; } } };
    Object.defineProperty(navigator, "serviceWorker", { value: { getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, register: async () => reg }, configurable: true });
    if (!window.PushManager) window.PushManager = function () {};
  }, { ios });

  const toastText = () => page.evaluate(() => { const e = document.getElementById("toast"); return e && !e.hidden ? e.innerText : null; });
  const badge = () => page.evaluate(() => [...document.querySelectorAll("[data-notif-badge]")].map((e) => (e.hidden ? "-" : e.textContent) + (e.offsetParent ? "" : "(gizli)")).concat(["nokta:" + (document.getElementById("notif-dot-account")?.hidden ? "yok" : "var")]));

  const clear = async () => { for (let i = 0; i < 6; i++) { if ((await toastText()) === null) { await page.waitForTimeout(250); if ((await toastText()) === null) return; } await page.click('#toast button[aria-label="Bildirimi kapat"]').catch(() => {}); await page.waitForTimeout(350); } };
  // 1) bildirim merkezi + çipler
  await t.go("/bildirimler", 1600);
  await t.shot("canli-merkez", { full: false });
  console.log(w, "merkez taşma", await t.overflow(), "rozet", await badge(), "joins", joins);
  for (const label of ["Mesajlar", "Fırsatlar", "Siparişler"]) {
    await page.click(`button:has-text("${label}")`); await page.waitForTimeout(500);
    console.log(label, "istek", reqs.at(-1), "satır", await page.$$eval("#app ul > li", (l) => l.length));
    await t.shot("canli-cip-" + label, { full: false });
  }
  await page.click('button:text-is("Hepsi")'); await page.waitForTimeout(500);
  console.log("Hepsi satır", await page.$$eval("#app ul > li", (l) => l.length), "Daha fazla var", await page.$('button:has-text("Daha fazla")') !== null);
  await page.click('button:has-text("Daha fazla")'); await page.waitForTimeout(500);
  console.log("Daha fazla sonrası satır", await page.$$eval("#app ul > li", (l) => l.length));
  await page.click('button:has-text("Mesajlar")'); await page.waitForTimeout(400);

  // 2) canlı bildirim: Mesajlar çipi açıkken mesaj gelir → listeye + toast + rozet
  const nn = (id, kind, subject, link) => ({ id, user_id: "u1", kind, subject, body: "x", link, created_at: new Date().toISOString(), read_at: null });
  const b0 = await badge();
  push(nn("live1", "mesaj", "Hatice Çelik size yeni bir mesaj gönderdi", "/sohbet/c9")); await page.waitForTimeout(1700);
  console.log("canlı: toast", await toastText(), "rozet önce/sonra", b0, await badge(), "ilk satır", await page.$eval("#app ul > li", (l) => l.innerText.split("\n")[0]));
  await t.shot("canli-toast", { full: false });
  // Siparişler çipinde mesaj gelirse listeye girmez
  await page.click('button:has-text("Siparişler")'); await page.waitForTimeout(400);
  const before = await page.$$eval("#app ul > li", (l) => l.length);
  push(nn("live2", "mesaj", "Başka mesaj", "/sohbet/c8")); await page.waitForTimeout(500);
  console.log("süzgeçli liste değişmedi:", before === await page.$$eval("#app ul > li", (l) => l.length));
  await clear();
  // 3) üç bildirim art arda → tek toast
  push(nn("live3", "yeni_siparis", "Yeni sipariş: Reçel", "/siparislerim"));
  push(nn("live4", "teklif", "Yeni teklif: Mum", "/siparislerim"));
  push(nn("live5", "mesaj", "Bir mesaj daha", "/sohbet/c7")); await page.waitForTimeout(1700);
  console.log("birleşik toast:", await toastText());
  await t.shot("canli-toast-birlesik", { full: false });
  // kapatma düğmesi
  await page.click('#toast button[aria-label="Bildirimi kapat"]'); await page.waitForTimeout(400);
  console.log("kapatıldı:", (await toastText()) === null);
  await clear();
  // 4) sohbet o kişiyle açıkken toast yok
  await page.evaluate(() => (location.hash = "#/sohbet/c1")); await page.waitForTimeout(1200);
  const rb = await badge();
  push(nn("live6", "mesaj", "Bahar Kaya size yeni bir mesaj gönderdi", "/sohbet/c1")); await page.waitForTimeout(1700);
  console.log("açık sohbette toast:", await toastText(), "rozet değişmedi:", JSON.stringify(rb) === JSON.stringify(await badge()));
  // 5) bağlantı kopması → sessiz yeniden bağlanma
  const j0 = joins; sock.close({ code: 1006 }); await page.waitForTimeout(9000);
  console.log("yeniden bağlandı:", joins > j0, "join sayısı", j0, "->", joins);

  // 6) ayarlar anahtarı
  await t.go("/ayarlar?bolum=bildirim", 1500);
  await page.evaluate(() => document.getElementById("telefon")?.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  await t.shot("ayarlar-push-kapali", { full: false });
  console.log("ayarlar taşma", await t.overflow(), "push bölümü var:", await page.$("#telefon-bildirim") !== null);
  if (!ios) {
    await page.click("#telefon-bildirim label"); await page.waitForTimeout(900);
    console.log("izin istendi:", await page.evaluate(() => window.__asked), "subscribe opts:", await page.evaluate(() => window.__subOpts), "log:", log.filter((l) => /RPC/.test(l)));
    await t.shot("ayarlar-push-acik", { full: false });
    await page.click("#telefon-bildirim label"); await page.waitForTimeout(700);
    console.log("kapatınca:", log.filter((l) => /push_subscriptions/.test(l)));
  }
  // 7) izin kartı: ilk canlı mesajdan 5 sn sonra bir kez çıkar; "Şimdi değil" sonrası bir daha çıkmaz
  await page.evaluate(() => { try { localStorage.removeItem("femoria:push_card"); } catch {} });
  await t.go("/urunler", 1500);
  push(nn("live7", "mesaj", "Yeni mesaj geldi", "/sohbet/c5"));
  await page.waitForTimeout(8500);
  console.log("kart görünür:", await page.$('section[aria-label="Bildirim izni"]') !== null, "taşma", await t.overflow());
  await t.shot("izin-karti", { full: false });
  if (!ios) {
    await page.click('button:has-text("Şimdi değil")'); await page.waitForTimeout(300);
    console.log("LS push_card:", await page.evaluate(() => localStorage.getItem("femoria:push_card")), "asked:", await page.evaluate(() => window.__asked));
    push(nn("live8", "mesaj", "Yine mesaj", "/sohbet/c6")); await page.waitForTimeout(8500);
    console.log("tekrar çıktı mı:", await page.$('section[aria-label="Bildirim izni"]') !== null);
  }
  console.log("hatalar", t.errors.slice(0, 5));
  await t.close();
})();
