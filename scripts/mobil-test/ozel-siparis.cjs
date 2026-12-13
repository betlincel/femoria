// Özel sipariş / teklif akışı: satıcı teklif formu, alıcı teklif kartı, durumlar, ödeme sayfası, telefon/IBAN uyarısı.
// Kullanım:  python3 -m http.server 5351 &   BASE=http://localhost:5351 SHOT_DIR=/tmp/shots-t6a NODE_PATH=$(npm root -g) node scripts/mobil-test/ozel-siparis.cjs [genişlik]
// Supabase tamamen sahte: teklif RPC'leri ve tabloları bu dosyada taklit edilir.
const W = +process.argv[2] || 390;
const { open } = require(W >= 700 ? "./harness-masaustu.cjs" : "./harness.cjs");
const { audit } = require("./denetim.cjs");

(async () => {
  const t = await open({ width: W, height: W >= 700 ? 900 : 844, loggedIn: true });
  const { page } = t; const log = (...a) => console.log(`[${W}]`, ...a);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const ctx = page.context();
  let role = "buyer"; // u1 alıcı ya da satıcı
  const calls = [];
  const mkOffer = (o = {}) => ({
    id: "00000000-0000-4000-8000-0000000000a1", conversation_id: "c1", product_id: "p1", seller_id: "s1", buyer_id: "u1", title: "Mavi tonlarda bebek battaniyesi, 80x100 cm",
    description: "Kenarları püsküllü, yıkanabilir akrilik ipten. Rengi fotoğraftaki gibi açık mavi olacak.", price: 450, shipping_mode: "alici", shipping_fee: 60,
    ready_days: 10, expires_at: "2026-12-20T10:00:00Z", status: "bekliyor", seconds_left: 5 * 86400 + 4 * 3600, order_id: null, created_at: "2026-12-13T10:00:00Z", ...o });
  let offers = [mkOffer()];
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });

  await ctx.route(/supabase\.co\/rest\/v1\/rpc\/(list_custom_offers|create_offer|withdraw_offer|reject_offer)/, (route) => {
    const r = route.request(); const fn = new URL(r.url()).pathname.split("/").pop();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const b = JSON.parse(r.postData() || "{}"); calls.push(`${fn} ${JSON.stringify(b).slice(0, 160)}`);
    if (fn === "list_custom_offers") return json(route, b.p_offer_id ? offers.filter((o) => o.id === b.p_offer_id) : offers);
    if (fn === "create_offer") { offers = [mkOffer({ id: "00000000-0000-4000-8000-0000000000a2", seller_id: "u1", buyer_id: "s2", title: b.p_title, description: b.p_description, price: b.p_price, shipping_mode: b.p_shipping_mode, shipping_fee: b.p_shipping_fee, ready_days: b.p_ready_days, seconds_left: b.p_valid_days * 86400 })]; msgs.push({ id: "m9", conversation_id: "c1", sender_id: null, kind: "sistem", body: "Özel sipariş teklifi", custom_offer_id: "00000000-0000-4000-8000-0000000000a2", created_at: new Date().toISOString() }); return json(route, "00000000-0000-4000-8000-0000000000a2"); }
    if (fn === "withdraw_offer") { offers = offers.map((o) => ({ ...o, status: "geri_cekildi" })); return json(route, "geri_cekildi"); }
    offers = offers.map((o) => ({ ...o, status: "reddedildi" })); return json(route, "reddedildi");
  });
  await ctx.route(/supabase\.co\/rest\/v1\/profiles/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const single = /pgrst\.object/.test(r.headers().accept || "");
    const p = { id: "u1", full_name: "Deneme Kullanıcı", city: "Trabzon", district: "Ortahisar", kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", email_verified: true, payout_ready: role === "seller", created_at: "2026-01-01T00:00:00Z" };
    return json(route, single ? p : [p]);
  });
  let msgs = [];
  const baseMsgs = () => [
    { id: "m1", conversation_id: "c1", sender_id: role === "buyer" ? "u1" : "s2", body: "Merhaba, aynı battaniyeyi mavi renkte ve biraz daha büyük yapar mısınız?", kind: "metin", created_at: "2026-12-13T09:00:00Z" },
    { id: "m2", conversation_id: "c1", sender_id: role === "buyer" ? "s1" : "u1", body: "Merhaba, tabii yaparım. Size bir teklif hazırlıyorum.", kind: "metin", created_at: "2026-12-13T09:30:00Z" },
    ...(offers.length ? [{ id: "m3", conversation_id: "c1", sender_id: null, kind: "sistem", body: "Özel sipariş teklifi", custom_offer_id: offers[0].id, created_at: "2026-12-13T10:00:00Z" }] : []),
  ];
  await ctx.route(/supabase\.co\/rest\/v1\/(messages|orders|conversations)/, (route) => {
    const r = route.request(); const u = new URL(r.url()); const single = /pgrst\.object/.test(r.headers().accept || "");
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (r.method() === "POST") { const b = JSON.parse(r.postData() || "{}"); const row = { id: "mx", sender_id: "u1", created_at: new Date().toISOString(), ...b }; return json(route, single ? row : [row], 201); }
    if (r.method() !== "GET") return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith("conversations")) {
      const c = { id: "c1", product_id: "p1", buyer_id: role === "buyer" ? "u1" : "s2", seller_id: role === "buyer" ? "s1" : "u1", last_message_at: "2026-12-13T10:00:00Z",
        products: { id: "p1", title: "El örgüsü bebek battaniyesi", price: 380, delivery: "ikisi", category: "orgu-bebek", photos: ["p1.jpg"] } };
      return json(route, single ? c : [c]);
    }
    const rows = u.pathname.endsWith("messages") ? (msgs.length ? msgs : baseMsgs()) : [];
    return json(route, single ? rows[0] ?? null : rows);
  });
  const visit = async (name, { sellerRole = false, offer } = {}) => {
    role = sellerRole ? "seller" : "buyer"; msgs = [];
    if (offer) offers = [mkOffer({ ...(sellerRole ? { seller_id: "u1", buyer_id: "s2" } : {}), ...offer })];
    await page.goto("about:blank"); await t.go("/sohbet/c1", 1300);
    await t.shot(name, { full: false });
  };

  // 1) Alıcı: bekleyen teklif kartı
  await visit("a-alici-bekliyor");
  log("kart", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(0, 330));
  log("denetim alıcı", await audit(page), "taşma", await t.overflow());
  // 2) Alıcı: durumlar
  for (const [k, st, sl] of [["suresi-doldu", "suresi_doldu", 0], ["geri-cekildi", "geri_cekildi", 100], ["satin-alindi", "satin_alindi", 100], ["reddedildi", "reddedildi", 100], ["kabul", "kabul", 100]]) {
    await visit(`b-alici-${k}`, { offer: { status: st, seconds_left: sl } });
    log(k, (await page.textContent("[data-offer] .mb-1")).replace(/\s+/g, " "), "| son satır:", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(-90), "taşma", await t.overflow());
  }
  // 3) Alıcı: ret
  await visit("c-alici-ret-onay", { offer: {} });
  await page.click("[data-offer] button:has-text('Reddet')"); await page.waitForTimeout(500); await t.shot("c-alici-ret-onay", { full: false });
  await page.click("#sheet-root button:has-text('Evet, kabul etme')"); await page.waitForTimeout(900);
  log("ret sonrası", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(-90));
  // 4) Alıcı: kabul et ve öde
  await visit("d-alici", { offer: {} });
  await page.click("[data-offer] button:has-text('Teklifi kabul et ve öde')"); await page.waitForTimeout(1500);
  log("ödeme adresi", await page.evaluate(() => location.hash));
  await t.shot("d-odeme-ust", { full: false });
  log("ödeme özeti", (await page.textContent("details")).replace(/\s+/g, " ").slice(0, 300));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(300); await t.shot("d-odeme-alt", { full: false });
  log("ödeme taşma", await t.overflow(), "denetim", (await audit(page)).slice(0, 4));
  // 5) Alıcı: süresi dolmuş teklifle ödeme sayfası
  offers = [mkOffer({ status: "suresi_doldu", seconds_left: 0 })];
  await page.goto("about:blank"); await t.go("/odeme?teklif=00000000-0000-4000-8000-0000000000a1", 1200); await t.shot("e-odeme-dolmus", { full: false });
  log("dolmuş", (await page.textContent("main, #app")).replace(/\s+/g, " ").slice(0, 160));

  // 6) Satıcı: kart + form
  await visit("f-satici-bekliyor", { sellerRole: true, offer: {} });
  log("satıcı kartı", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(-200));
  await page.click("[data-offer] button:has-text('Teklifi geri çek')"); await page.waitForTimeout(500);
  await page.click("#sheet-root button:has-text('Evet, geri çek')"); await page.waitForTimeout(900);
  await t.shot("f-satici-geri-cekildi", { full: false });
  log("geri çekme sonrası", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(-80));
  offers = []; msgs = [];
  await page.goto("about:blank"); await t.go("/sohbet/c1", 1300);
  await t.shot("g-satici-bos", { full: false });
  await page.click("button:visible:has-text('Teklif hazırla')"); await page.waitForTimeout(600);
  await t.shot("g-form-bos", { full: false });
  await page.fill("#of-title", "Mavi tonlarda bebek battaniyesi, 80x100 cm");
  await page.fill("#of-desc", "Kenarları püsküllü, yıkanabilir akrilik ipten.");
  await page.fill("#of-price", "450");
  await page.click("#sheet-root button:has-text('Alıcı öder')"); await page.fill("#of-fee", "60");
  await page.click("#sheet-root button:has-text('14 gün')");
  await page.waitForTimeout(400); await t.shot("g-form-dolu", { full: false });
  await page.evaluate(() => { const s = document.querySelector(".sheet"); s.scrollTop = s.scrollHeight; }); await page.waitForTimeout(300);
  await t.shot("g-form-alt", { full: false });
  log("form denetim", (await audit(page)).filter((x) => !/Ayşe|kapat/i.test(x)).slice(0, 6), "taşma", await t.overflow());
  log("earn", (await page.textContent("#sheet-root .bg-wine-soft")).replace(/\s+/g, " "));
  // hatalı gönderim: IBAN
  await page.fill("#of-desc", "IBAN TR12 0006 1000 0000 1234 5678 90");
  await page.click("#sheet-root button:has-text('Teklifi gönder')"); await page.waitForTimeout(400);
  log("iban toast", await page.textContent("#toast"), "| rpc çağrısı:", calls.filter((c) => c.startsWith("create_offer")).length);
  await page.fill("#of-desc", "Kenarları püsküllü.");
  await page.click("#sheet-root button:has-text('Teklifi gönder')"); await page.waitForTimeout(1500);
  log("gönderilen", calls.filter((c) => c.startsWith("create_offer")));
  await t.shot("h-satici-gonderildi", { full: false });
  log("yeni kart", (await page.textContent("[data-offer]")).replace(/\s+/g, " ").slice(0, 200));
  // 7) Satıcı: ödeme hesabı yok
  role = "buyer"; // profil payout_ready=false
  await page.goto("about:blank"); role = "seller";
  // 8) Telefon/IBAN uyarısı
  await visit("i-uyari", { sellerRole: true, offer: { status: "geri_cekildi" } });
  await page.fill("textarea", "IBAN numaram TR33 0006 1005 1978 6457 8413 26"); await page.waitForTimeout(300);
  await t.shot("i-uyari", { full: false });
  log("uyarı", (await page.textContent("[role=status]")).replace(/\s+/g, " "), "denetim", (await audit(page)).slice(0, 4));
  await visit("j-uyari-alici");
  await page.fill("textarea", "0532 123 45 67 numarasından yaz"); await page.waitForTimeout(300);
  await t.shot("j-uyari-alici", { full: false });
  log("uyarı alıcı", (await page.textContent("[role=status]")).replace(/\s+/g, " "));
  log("rpc çağrıları", calls);
  log("hatalar", t.errors.slice(0, 5));
  await t.close();
})();
