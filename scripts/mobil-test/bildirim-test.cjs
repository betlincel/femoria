// Bildirim merkezi + ayarlar bildirim bölümü: node scripts/mobil-test/bildirim-test.cjs [genişlik]
//   BASE=http://localhost:5381 SHOT_DIR=/tmp/shots-t9 node scripts/mobil-test/bildirim-test.cjs 390
const { open } = require(+process.argv[2] >= 1000 ? "./harness-masaustu.cjs" : "./harness.cjs");
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const NOTIFS = [
  { id: "n1", kind: "yeni_siparis", subject: "Yeni sipariş: Ev yapımı çilek reçeli 370 g", body: "Fatma K. ürününüzü sipariş etti. Ödeme alındıktan sonra kargoya verin.", link: "/siparislerim?sekme=satislarim", created_at: ago(4), read_at: null },
  { id: "n2", kind: "mesaj", subject: "Bahar Kaya size yeni bir mesaj gönderdi", body: "\"Lavanta kokulu mum\" hakkında yeni bir mesajınız var. Okumak için Femoria'ya girip sohbeti açın.", link: "/sohbet/c1", created_at: ago(35), read_at: null },
  { id: "n3", kind: "fiyat_dustu", subject: "Favorinizdeki ürünün fiyatı düştü: Makrome duvar süsü", body: "Favorinizdeki \"Makrome duvar süsü\" ürününün fiyatı 410 TL'den 350 TL'ye düştü.", link: "/urun/p6", created_at: ago(180), read_at: null },
  { id: "n4", kind: "kargoda", subject: "Siparişiniz kargoda: El örgüsü bebek patik seti", body: "Yurtiçi Kargo ile yola çıktı. Takip numarası: 123456789012", link: "/siparislerim", created_at: ago(60 * 26), read_at: ago(60 * 20) },
  { id: "n5", kind: "iptal", subject: "Sipariş iptal edildi: Doğal zeytinyağlı sabun (4'lü)", body: "Satıcı siparişi kargoya vermediği için siparişiniz iptal edildi ve ödemeniz iade edilecek. Bu uzun bir metindir; iki satıra sığmayan kısmı kırpılmalı ve taşma olmamalıdır.", link: "/siparislerim", created_at: ago(60 * 24 * 3), read_at: ago(60 * 24 * 3) },
  { id: "n6", kind: "hos_geldin", subject: "Femoria'ya hoş geldiniz", body: "Merhaba Deneme, aramıza katıldığınız için çok sevindik.", link: "/urunler", created_at: ago(60 * 24 * 9), read_at: ago(60 * 24 * 9) },
];
(async () => {
  const w = +process.argv[2] || 390;
  const empty = process.argv[3] === "bos";
  const t = await open({ width: w, loggedIn: true });
  const { page } = t;
  const calls = [];
  await page.route(/\/rest\/v1\/notifications/, (route) => {
    const req = route.request();
    const h = { "access-control-allow-origin": "*", "access-control-expose-headers": "*", "content-type": "application/json" };
    if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { ...h, "content-range": `*/${empty ? 0 : 3}` }, body: "" });
    return route.fulfill({ status: 200, headers: h, body: JSON.stringify(empty ? [] : NOTIFS) });
  });
  await page.route(/\/rest\/v1\/rpc\/mark_notifications_read/, (route) => { calls.push(route.request().postData()); return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "1" }); });
  await page.route(/\/rest\/v1\/profiles/, (route) => {
    const req = route.request();
    const h = { "access-control-allow-origin": "*", "content-type": "application/json" };
    const prof = { id: "u1", full_name: "Deneme Kullanıcı", email_verified: true, created_at: "2026-01-01T00:00:00Z", kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", notifications_enabled: true, notification_prefs: { fiyat: false } };
    if (req.method() === "PATCH") { calls.push("PATCH " + req.postData()); return route.fulfill({ status: 200, headers: h, body: JSON.stringify({ ...prof, ...JSON.parse(req.postData() || "{}") }) }); }
    return route.fulfill({ status: 200, headers: h, body: JSON.stringify(/pgrst\.object/.test(req.headers().accept || "") ? prof : [prof]) });
  });
  await t.go("/bildirimler", 1400);
  await t.shot(empty ? "bildirim-bos" : "bildirimler", { full: false });
  console.log(w, "bildirimler taşma", await t.overflow());
  if (!empty) {
    const btns = await page.$$eval("main button, #app button, ul button", (els) => els.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
    console.log("min düğme yüksekliği", Math.min(...btns));
    await page.click("text=Hepsini okundu yap"); await page.waitForTimeout(400);
    await t.shot("bildirimler-okundu", { full: false });
    console.log("rpc", calls);
  }
  await t.go("/ayarlar?bolum=bildirim", 1400);
  await t.shot("ayarlar-bildirim", { full: false });
  console.log("ayarlar taşma", await t.overflow());
  if (!empty) {
    await page.click("text=Favorilerimde fiyat düşüşü"); await page.waitForTimeout(500);
    console.log("pref çağrıları", calls.filter((c) => c.startsWith("PATCH")));
    await page.click("text=E-posta bildirimleri >> nth=0").catch(() => {});
  }
  await t.go("/profil", 1200);
  await t.shot("profil", { full: false });
  console.log("profil taşma", await t.overflow());
  await t.go("/bildirimler?tercih=kapandi&k=fiyat", 1200);
  await t.shot("bildirim-tercih-notu", { full: false });
  console.log("hatalar", t.errors.slice(0, 4));
  await t.close();
})();
