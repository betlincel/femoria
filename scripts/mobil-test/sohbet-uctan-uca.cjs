// Sohbet uçtan uca: node scripts/mobil-test/sohbet-uctan-uca.cjs [genişlik]
const { open } = require("./harness.cjs");
const { audit } = require("./denetim.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true });
  const { page } = t; const log = (...a) => console.log(`[${w}]`, ...a);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const ctx = page.context();
  await ctx.grantPermissions(["microphone"]);
  await ctx.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
    window.MediaRecorder = class { constructor() { this.state = "inactive"; } start() { this.state = "recording"; } stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob([new Uint8Array(4000)], { type: "audio/webm" }) }); this.onstop?.(); } };
  });
  let empty = false; let withOrder = true; const posts = [];
  const base = [
    { id: "m1", conversation_id: "c1", sender_id: "s1", body: "Merhaba, ürün hâlâ mevcut :)", kind: "metin", created_at: "2026-12-04T10:00:00Z" },
    { id: "m4", conversation_id: "c1", sender_id: "u1", body: "Sipariş kartı", kind: "siparis", order_id: "o9", created_at: "2026-12-05T09:10:00Z" },
  ];
  const order = { id: "o9", conversation_id: "c1", status: "teklif", buyer_agreed: false, seller_agreed: false, quantity: 2, unit_price: 120, delivery: "elden", promised_date: "2026-12-07", payment_status: null };
  await ctx.route(/supabase\.co\/(rest\/v1\/(messages|orders|conversations)|storage\/v1\/object\/voice)/, (route) => {
    const r = route.request(); const u = new URL(r.url()); const single = /pgrst\.object/.test(r.headers().accept || "");
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.includes("/storage/")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: "{}" });
    if (r.method() === "POST") {
      const b = JSON.parse(r.postData() || "{}"); posts.push(u.pathname.split("/").pop() + " " + JSON.stringify(b).slice(0, 120));
      const row = u.pathname.endsWith("orders") ? { ...order, id: "o10" } : { id: "mx" + posts.length, sender_id: "u1", created_at: new Date().toISOString(), ...b };
      return route.fulfill({ status: 201, contentType: "application/json", headers: cors, body: JSON.stringify(single ? row : [row]) });
    }
    if (r.method() !== "GET") return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith("conversations")) { const c = { id: "c1", product_id: "p1", buyer_id: "u1", seller_id: "s1", last_message_at: "2026-12-04T10:00:00Z", products: { id: "p1", title: "Ev yapımı çilek reçeli 370 g", price: 120, delivery: "ikisi", category: "recel", photos: ["p1.jpg", "p3.jpg"] } }; return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(single ? c : [c]) }); }
    const rows = u.pathname.endsWith("messages") ? (empty ? [] : base) : (withOrder && !empty ? [order] : []);
    route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(single ? rows[0] ?? null : rows) });
  });
  await t.go("/sohbet/c1", 1200);
  await t.shot("sc-1", { full: false });
  log("ürün çubuğu görseli", await page.$$eval("a[href^='#/urun'] img", (e) => e.map((x) => `${x.naturalWidth}x${x.naturalHeight} ${x.src.slice(-30)}`)));
  log("denetim", await audit(page));
  // mesaj gönder
  await page.fill("textarea", "Merhaba, kargoya verir misiniz?"); await page.click("button[aria-label='Gönder']"); await page.waitForTimeout(600);
  log("gönderilen balon", await page.$$eval("[aria-live=polite] p", (e) => e.map((x) => x.textContent).slice(-1)), "textarea boş", (await page.inputValue("textarea")) === "");
  await page.click("button:has-text('Hâlâ var mı?')"); await page.waitForTimeout(600);
  // uzun mesaj
  await page.fill("textarea", "uzun ".repeat(60) + "Lütfenuzunbirsözcük".repeat(8)); await page.click("button[aria-label='Gönder']"); await page.waitForTimeout(600);
  await t.shot("sc-uzun", { full: false });
  // telefon kalkanı
  await page.fill("textarea", "Numaram 0532 123 45 67"); await page.click("button[aria-label='Gönder']"); await page.waitForTimeout(500);
  log("kalkan", (await page.textContent("#sheet-root")).slice(0, 60)); await t.shot("sc-kalkan", { full: false });
  await page.click("#sheet-root button:has-text('Vazgeç')"); await page.waitForTimeout(300);
  // klavye simülasyonu
  await page.setViewportSize({ width: w, height: 420 }); await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const c = document.querySelector("textarea").getBoundingClientRect(); return { bottom: Math.round(c.bottom), vh: innerHeight, pageH: Math.round(document.querySelector("div.fixed.h-dvh").getBoundingClientRect().height) }; });
  log("klavye (420px)", r); await t.shot("sc-klavye", { full: false });
  await page.setViewportSize({ width: w, height: 844 });
  // sipariş kartı oluştur
  await page.click("button:has-text('Sipariş kartı')"); await page.waitForTimeout(500); await t.shot("sc-siparis-sheet", { full: false });
  log("sipariş sheet input boyutları", await page.$$eval("#sheet-root input", (e) => e.map((x) => getComputedStyle(x).fontSize)));
  await page.click("#sheet-root button:has-text('Kartı gönder')"); await page.waitForTimeout(800);
  // Anlaştık
  await page.click("button:has-text('Anlaştık')").catch(() => log("Anlaştık yok")); await page.waitForTimeout(500);
  // sesli mesaj
  await page.click("button[aria-label='Sesli mesaj kaydet']").catch(() => {}); await page.waitForTimeout(600);
  await page.click("button[aria-label='Sesli mesaj kaydet']").catch(() => {}); await page.waitForTimeout(800);
  await t.shot("sc-ses", { full: false });
  // menü
  await page.click("button[aria-label^='Güvenlik']"); await page.waitForTimeout(500); await t.shot("sc-menu", { full: false });
  log("menü", (await page.textContent("#sheet-root")).slice(0, 50)); await page.keyboard.press("Escape");
  log("yazılanlar", posts);
  log("denetim son", await audit(page), "taşma", await t.overflow(), t.errors.slice(0, 3));
  // boş sohbet
  empty = true; await page.reload(); await page.waitForTimeout(1200); await t.shot("sc-bos", { full: false });
  await t.close();
})();
