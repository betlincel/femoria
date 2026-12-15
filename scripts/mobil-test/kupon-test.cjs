// Kupon akışı: sepet (kupon kutusu, indirim satırı), ödeme (istemci YALNIZ kod gönderir), Kuponlarım ekranı, ürün sayfası rozeti.
// Kullanım: python3 -m http.server 5421 &   BASE=http://localhost:5421 SHOT_DIR=/tmp/shots-kupon NODE_PATH=$(npm root -g) node scripts/mobil-test/kupon-test.cjs [genişlik]
// Supabase tamamen sahte (harness): validate_coupon / coupons / odeme yanıtları bu dosyada taklit edilir.
const W = +process.argv[2] || 390;
const { open, products } = require(W >= 700 ? "./harness-masaustu.cjs" : "./harness.cjs");

(async () => {
  const t = await open({ width: W, height: W >= 700 ? 900 : 844, loggedIn: true });
  const { page } = t; const log = (...a) => console.log(`[${W}]`, ...a);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const ctx = page.context();
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  const rpcCalls = [], fnCalls = [];
  let coupons = [
    { id: "k1", seller_id: "u1", code: "YENI10", type: "yuzde", value: 10, min_basket: null, max_uses: 50, used_count: 3, per_user_limit: 1, first_order_only: true, auto_apply: true, starts_at: "2026-12-01T00:00:00Z", expires_at: "2027-01-14T20:59:59Z", active: true, created_at: "2026-12-01T00:00:00Z" },
    { id: "k2", seller_id: "u1", code: "BAHAR50", type: "tutar", value: 50, min_basket: 300, max_uses: 10, used_count: 10, per_user_limit: 1, first_order_only: false, auto_apply: false, starts_at: "2026-11-01T00:00:00Z", expires_at: null, active: true, created_at: "2026-11-01T00:00:00Z" },
    { id: "k3", seller_id: "u1", code: "ESKI20", type: "yuzde", value: 20, min_basket: null, max_uses: null, used_count: 7, per_user_limit: 1, first_order_only: false, auto_apply: false, starts_at: "2026-10-01T00:00:00Z", expires_at: "2026-11-01T00:00:00Z", active: false, created_at: "2026-10-01T00:00:00Z" },
  ];
  // getProductsByIds: id=in.(p1,p2) süzgecini taklit et
  await ctx.route(/supabase\.co\/rest\/v1\/(products|product_listing)\?/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const u = new URL(r.url()); const id = u.searchParams.get("id") || "";
    const single = /pgrst\.object/.test(r.headers().accept || "");
    let rows = products;
    const m = id.match(/^in\.\((.*)\)$/); if (m) rows = products.filter((p) => m[1].split(",").includes(p.id)); else if (id.startsWith("eq.")) rows = products.filter((p) => p.id === id.slice(3));
    return json(route, single ? rows[0] ?? null : rows);
  });
  await ctx.route(/supabase\.co\/rest\/v1\/public_profiles\?/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const id = new URL(r.url()).searchParams.get("id") || ""; const ids = (id.match(/^in\.\((.*)\)$/)?.[1] || "").split(",");
    return json(route, ids.filter(Boolean).map((i) => ({ id: i, full_name: i === "s1" ? "Ayşe Yılmaz" : "Fatma Kaya", payout_ready: true })));
  });
  await ctx.route(/supabase\.co\/rest\/v1\/rpc\/validate_coupon/, (route) => {
    const body = JSON.parse(route.request().postData() || "{}"); rpcCalls.push(body);
    const code = String(body.p_code || "").toUpperCase();
    if (code === "HOSGELDIN10") return json(route, { valid: true, discount: 12, message: "Kupon uygulandı", auto: false });
    if (code === "ESKI") return json(route, { valid: false, discount: 0, message: "Süresi dolmuş", auto: false });
    if (code === "") return json(route, { valid: false, discount: 0, message: null, auto: false });
    return json(route, { valid: false, discount: 0, message: "Bu kod geçersiz", auto: false });
  });
  await ctx.route(/supabase\.co\/rest\/v1\/rpc\/first_order_offer/, (route) => json(route, { type: "yuzde", value: 10, min_basket: null }));
  await ctx.route(/supabase\.co\/rest\/v1\/coupons/, (route) => {
    const r = route.request(); if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (r.method() === "POST") { const b = JSON.parse(r.postData()); rpcCalls.push({ insert: b }); const row = { id: "k9", used_count: 0, active: true, starts_at: new Date().toISOString(), created_at: new Date().toISOString(), per_user_limit: 1, ...b }; coupons = [row, ...coupons]; return json(route, row, 201); }
    return json(route, coupons);
  });
  await ctx.route(/supabase\.co\/functions\/v1\/odeme/, (route) => { fnCalls.push(JSON.parse(route.request().postData() || "{}")); return json(route, { error: "Süresi dolmuş" }, 409); });

  // Sepet: iki ürün (120 + 250 TL), ikisi de satıcıların kartla ödeme açık
  await page.addInitScript(() => { try { localStorage.setItem("femoria:cart", JSON.stringify([
    { id: "p1", title: "Ev yapımı çilek reçeli 370 g", price: 120, photo: "p1.jpg", category: "recel", seller_id: "s1", delivery: "kargo", stock: 8, qty: 1 },
    { id: "p2", title: "El örgüsü bebek patik seti", price: 250, photo: "p2.jpg", category: "orgu-bebek", seller_id: "s2", delivery: "kargo", stock: 8, qty: 1 }])); } catch {} });

  await t.go("/sepet", 1400);
  const txt = async () => (await page.textContent("main, #app")).replace(/\s+/g, " ");
  log("sepet kutu:", await page.locator("[data-coupon]").count(), "| toplam (370 bekleniyor):", /370/.test(await txt()));
  await t.shot("sepet-kupon-kapali", { full: false });
  await page.click("text=Kupon kodum var"); await page.waitForTimeout(200);
  await page.fill("#kupon-kodu", "yanlis"); await page.click("button:has-text('Uygula')"); await page.waitForTimeout(500);
  log("hata mesajı:", (await txt()).includes("Bu kod geçersiz"));
  await t.shot("sepet-kupon-hata", { full: false });
  await page.fill("#kupon-kodu", "eski"); await page.click("button:has-text('Uygula')"); await page.waitForTimeout(500);
  log("süresi dolmuş:", (await txt()).includes("Süresi dolmuş"));
  await page.fill("#kupon-kodu", "hosgeldin10"); await page.click("button:has-text('Uygula')"); await page.waitForTimeout(600);
  const tt = await txt();
  log("indirim satırı:", await page.locator("[data-discount]").count(), "| −12 var:", /−12/.test(tt), "| yeni toplam 358:", /358/.test(tt));
  log("validate gövdesi (yalnız kod+ürün/adet, tutar yok):", JSON.stringify(rpcCalls.filter((c) => c.p_code).slice(-1)[0]));
  await t.shot("sepet-kupon-uygulandi", { full: W < 700 });
  log("taşma", await t.overflow());

  // Ödeme adımı: adres → ödeme → tıkla; sunucuya yalnız KOD gitmeli
  await t.go("/odeme", 1500);
  await page.fill("#ad-name", "Deneme"); await page.fill("#ad-surname", "Kullanıcı"); await page.fill("#ad-phone", "05321234567");
  await page.selectOption("#ad-il", { index: 1 }).catch(() => {}); await page.waitForTimeout(200); await page.selectOption("#ad-ilce", { index: 1 }).catch(() => {});
  await page.fill("#ad-line", "Atatürk Mah. Gül Sok. No 5 Daire 3");
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Devam/.test(x.textContent) && x.offsetParent); b?.click(); });
  await page.waitForTimeout(600);
  log("ödeme: kupon kutusu", await page.locator("[data-coupon]").count(), "| −12 satırı", await page.locator("[data-discount]").count());
  await t.shot("odeme-kupon", { full: false });
  await page.check("#legal-ok"); await page.evaluate(() => document.getElementById("odeme-form").requestSubmit()); await page.waitForTimeout(800);
  log("odeme çağrısı:", JSON.stringify(fnCalls[0] && { mode: fnCalls[0].mode, coupon_code: fnCalls[0].coupon_code, items: fnCalls[0].items?.length, keys: Object.keys(fnCalls[0]) }));
  log("sunucu hatası gösterildi:", (await txt()).includes("Süresi dolmuş"));

  // Kuponlarım
  await t.go("/kuponlarim", 1200);
  await t.shot("kuponlarim", { full: true });
  log("kuponlarim taşma", await t.overflow(), "| kart sayısı", await page.locator("[data-coupon-id]").count());
  await page.click("[data-template='yeni-musteri']"); await page.waitForTimeout(200);
  log("şablon kod/otomatik:", await page.inputValue("#k-kod"), await page.isChecked("#k-oto"));
  await page.click("button:has-text('Kuponu oluştur')"); await page.waitForTimeout(800);
  log("oluşturma isteği:", JSON.stringify(rpcCalls.find((c) => c.insert)?.insert));
  await page.fill("#k-kod", "x"); await page.click("button:has-text('Kuponu oluştur')"); await page.waitForTimeout(300);
  log("form hatası:", await page.locator("[role=alert]").first().textContent().catch(() => null));
  await t.shot("kuponlarim-hata", { full: false });

  // Ürün sayfası rozeti
  await t.go("/urun/p1", 1400);
  log("rozet:", (await page.locator("[data-first-order]").textContent().catch(() => "")).trim());
  await t.shot("urun-rozet", { full: false });
  log("hatalar", t.errors.slice(0, 5));
  await t.close();
})().catch((e) => { console.error(e); process.exit(1); });
