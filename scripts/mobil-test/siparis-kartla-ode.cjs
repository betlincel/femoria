// Sohbet sipariş kartından kartla ödeme: alıcı "Kartla öde", satıcı bilgi satırı, uygun olmayan durumlar, ödeme sayfası.
// Kullanım:  python3 -m http.server 5371 &   BASE=http://localhost:5371 SHOT_DIR=/tmp/shots-t8 NODE_PATH=$(npm root -g) node scripts/mobil-test/siparis-kartla-ode.cjs [genişlik]
// Supabase tamamen sahte (harness): sipariş / profil yanıtları bu dosyada taklit edilir; canlı sunucuya bağlanılmaz.
const W = +process.argv[2] || 390;
const { open } = require(W >= 700 ? "./harness-masaustu.cjs" : "./harness.cjs");
const { audit } = require("./denetim.cjs");

(async () => {
  const t = await open({ width: W, height: W >= 700 ? 900 : 844, loggedIn: true });
  const { page } = t; const log = (...a) => console.log(`[${W}]`, ...a);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const ctx = page.context();
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  let role = "buyer", sellerReady = true, order = {};
  const mkOrder = (o = {}) => ({ id: "00000000-0000-4000-8000-0000000000b1", conversation_id: "c1", product_id: "p1", buyer_id: role === "buyer" ? "u1" : "s2", seller_id: role === "buyer" ? "s1" : "u1",
    quantity: 2, unit_price: 190, delivery: "kargo", promised_date: null, buyer_agreed: true, seller_agreed: true, status: "anlasildi", payment_status: "yok", payout_status: "yok", created_by: "u1", ...o,
    products: { id: "p1", title: "El örgüsü bebek battaniyesi", photos: ["p1.jpg"], category: "orgu-bebek", status: "satista", stock: 5 } });
  await ctx.route(/supabase\.co\/rest\/v1\/profiles/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const single = /pgrst\.object/.test(r.headers().accept || "");
    const p = { id: "u1", full_name: "Deneme Kullanıcı", city: "Trabzon", district: "Ortahisar", kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", email_verified: true, payout_ready: role === "seller" && sellerReady, created_at: "2026-01-01T00:00:00Z" };
    return json(route, single ? p : [p]);
  });
  await ctx.route(/supabase\.co\/rest\/v1\/public_profiles/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const single = /pgrst\.object/.test(r.headers().accept || "");
    const p = { id: role === "buyer" ? "s1" : "s2", full_name: role === "buyer" ? "Ayşe Yılmaz" : "Fatma Kaya", payout_ready: role === "buyer" ? sellerReady : false, email_verified: true, created_at: "2026-03-01T10:00:00Z" };
    return json(route, single ? p : [p]);
  });
  const msgs = () => [
    { id: "m1", conversation_id: "c1", sender_id: role === "buyer" ? "u1" : "s2", body: "Merhaba, iki adet alabilir miyim?", kind: "metin", created_at: "2026-12-13T09:00:00Z" },
    { id: "m2", conversation_id: "c1", sender_id: role === "buyer" ? "u1" : "s2", kind: "siparis", body: "Sipariş kartı", order_id: order.id, created_at: "2026-12-13T09:30:00Z" },
  ];
  await ctx.route(/supabase\.co\/rest\/v1\/(messages|orders|conversations)/, (route) => {
    const r = route.request(); const u = new URL(r.url()); const single = /pgrst\.object/.test(r.headers().accept || "");
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (r.method() !== "GET") return json(route, single ? {} : [], 201);
    if (u.pathname.endsWith("conversations")) {
      const c = { id: "c1", product_id: "p1", buyer_id: role === "buyer" ? "u1" : "s2", seller_id: role === "buyer" ? "s1" : "u1", last_message_at: "2026-12-13T10:00:00Z",
        products: { id: "p1", title: "El örgüsü bebek battaniyesi", price: 190, delivery: "ikisi", category: "orgu-bebek", photos: ["p1.jpg"] } };
      return json(route, single ? c : [c]);
    }
    const rows = u.pathname.endsWith("messages") ? msgs() : [order];
    return json(route, single ? rows[0] ?? null : rows);
  });
  const visit = async (name, { as = "buyer", ready = true, o = {} } = {}) => {
    role = as; sellerReady = ready; order = mkOrder(o);
    await page.goto("about:blank"); await t.go("/sohbet/c1", 1300);
    await t.shot(name, { full: false });
    const card = await page.textContent("main, #app").then((s) => s.replace(/\s+/g, " "));
    const has = (x) => card.includes(x);
    log(name, "| Kartla öde:", has("Kartla öde"), "| kart bilgisi:", has("Alıcı kartla ödeyebilir"), "| online ödendi:", has("Online ödendi"), "| taşma", await t.overflow());
  };
  await visit("a-alici-anlasildi");
  log("denetim", (await audit(page)).slice(0, 5));
  await visit("b-alici-teklif-satici-onayli", { o: { status: "teklif" } });
  await visit("c-alici-teklif-satici-onaysiz (buton yok)", { o: { status: "teklif", seller_agreed: false } });
  await visit("d-alici-satici-odeme-yok (buton yok)", { ready: false });
  await visit("e-alici-odendi", { o: { payment_status: "odendi", payout_status: "bekliyor" } });
  await visit("f-alici-iptal (buton yok)", { o: { status: "iptal" } });
  await visit("g-satici-anlasildi", { as: "seller" });
  log("denetim satıcı", (await audit(page)).slice(0, 5));
  await visit("h-satici-odeme-hesabi-yok (bilgi yok)", { as: "seller", ready: false });
  // Düğmeye dokun → ödeme sayfası
  await visit("i-alici-tikla");
  await page.click("a:has-text('Kartla öde')"); await page.waitForTimeout(1500);
  log("adres", await page.evaluate(() => location.hash));
  await t.shot("j-odeme-ust", { full: false });
  log("özet", (await page.textContent("details")).replace(/\s+/g, " ").slice(0, 260));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(300); await t.shot("j-odeme-alt", { full: false });
  log("ödeme taşma", await t.overflow(), "denetim", (await audit(page)).slice(0, 4));
  // Uygun olmayan sipariş: ödeme sayfası neden gösterir
  role = "buyer"; order = mkOrder({ payment_status: "odendi" });
  await page.goto("about:blank"); await t.go(`/odeme?siparis=${order.id}`, 1200); await t.shot("k-odeme-odenmis", { full: false });
  log("ödenmiş", (await page.textContent("main, #app")).replace(/\s+/g, " ").slice(0, 140));
  log("hatalar", t.errors.slice(0, 5));
  await t.close();
})();
