// Ürün moderasyonu arayüz testi: sat başarı ekranı (yayında / incelemede / reddedildi), satıcı rozetleri,
// ürün sayfası bilgi bandı ve yönetici "Ürün incelemesi" sekmesi. Supabase sahte (hiçbir canlı çağrı yok).
// Kullanım:  python3 -m http.server 5411 &   BASE=http://localhost:5411 SHOT_DIR=/tmp/shots-t12 node scripts/mobil-test/moderasyon-test.cjs [genişlik...]
// (önce /tmp/t.jpg gerekir)
const fs = require("fs");
const mobile = require("./harness.cjs"), desktop = require("./harness-masaustu.cjs");

const REF = "hxikkkdimeykmwzhrvjt";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const own = (id, title, status, extra = {}) => ({ id, title, description: `${title} açıklaması`, price: 150, category: "recel", delivery: "kargo", photos: ["p1.jpg"], status,
  seller_id: "u1", neighborhood: "Merkez", district: "Ortahisar", city: "Trabzon", approx_lat: 41, approx_lng: 39.7, published_at: "2026-12-03T10:00:00Z", created_at: "2026-12-03T10:00:00Z", stock: 3, ...extra });
const MINE = [
  own("m0", "Ev yapımı çilek reçeli", "satista"),
  own("m1", "El örgüsü bebek patiği", "incelemede"),
  own("m2", "Dantel çanta (iletişim bilgisi var)", "reddedildi"),
  own("m3", "Doğal zeytinyağlı sabun", "satildi", { stock: 0 }),
];
const NOTES = { m2: { id: "m2", moderation_status: "reddedildi", moderation_reason: "İlanda telefon, IBAN, sosyal medya ya da başka site yönlendirmesi olmamalı; görüşmeler Femoria sohbetinden yürür." } };
const QUEUE = [
  { id: "q1", title: "Şifalı bitki çayı karışımı", description: "Tüm hastalıklara iyi gelir, kanseri önler. El yapımı, ev ortamında kurutulmuş otlardan.", category: "kurutmalik", price: 180, photos: ["p2.jpg", "p3.jpg"],
    seller_id: "s1", seller_name: "Ayşe Yılmaz", moderation_status: "elle_inceleme", attempts: 0, submitted_at: "2026-12-14T09:50:00Z", manual: true,
    ai_reasons: ["Sağlık iddiası olabilir", "Ürün sınırda: emin olunamadı"], ai_decision: "emin_degil", ai_flagged: ["ilac_saglik_iddiasi"], ai_suggested_category: null, ai_error: null },
  { id: "q2", title: "Mutfak bıçağı seti (el dövmesi)", description: "Çelikten el dövmesi 3'lü set.", category: "diger", price: 900, photos: ["p4.jpg"],
    seller_id: "s2", seller_name: "Fatma Kaya", moderation_status: "elle_inceleme", attempts: 3, submitted_at: "2026-12-14T09:40:00Z", manual: true,
    ai_reasons: [], ai_decision: null, ai_flagged: [], ai_suggested_category: null, ai_error: "timeout" },
  { id: "q3", title: "Lavanta kokulu mum", description: "Soya mumundan.", category: "mum", price: 95, photos: ["p5.jpg"],
    seller_id: "s3", seller_name: "Zeynep Demir", moderation_status: "beklemede", attempts: 0, submitted_at: "2026-12-14T10:01:00Z", manual: false,
    ai_reasons: null, ai_decision: null, ai_flagged: null, ai_suggested_category: null, ai_error: null },
];
const RECENT = { approved: 31, rejected: 4, manual: 2, items: [
  { log_id: 9, created_at: "2026-12-14T10:00:00Z", decision: "ret", reason: "Fotoğraflarda ürününüz net görünmüyor. Ürünün kendisini gösteren fotoğraflar ekleyebilirsiniz.", ai_reasons: ["Selfie"], id: "r1", title: "Tığ işi amigurumi", photos: ["p6.jpg"], status: "reddedildi", moderated_by: "ai", seller_name: "Hatice Çelik" },
  { log_id: 8, created_at: "2026-12-14T09:58:00Z", decision: "onay", reason: null, ai_reasons: ["El işi ürün"], id: "r2", title: "Örgü bere ve atkı takımı", photos: ["p1.jpg"], status: "satista", moderated_by: "ai", seller_name: "Ayşe Yılmaz" },
  { log_id: 7, created_at: "2026-12-14T09:55:00Z", decision: "elle", reason: null, ai_reasons: ["Emin değil"], id: "r3", title: "Bitkisel krem", photos: ["p2.jpg"], status: "incelemede", moderated_by: null, seller_name: "Zeynep Demir" },
] };

async function run(width, round) {
  const t = await (width >= 1000 ? desktop : mobile).open({ width, height: width >= 1000 ? 900 : 844, loggedIn: true, deviceScaleFactor: 1 });
  const { page } = t;
  const ctx = page.context();
  let review = { status: "satista", moderation_status: "onaylandi" };
  const reviewCalls = [];
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  // Sonradan eklenen yol önce eşleşir (Playwright): harness'in genel kuralını geçersiz kılar
  await ctx.route(new RegExp(`${REF}\\.supabase\\.co`), (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (p.startsWith("/functions/v1/urun-denetim")) { reviewCalls.push(1); return json(route, review); }
    if (p.startsWith("/storage/v1/object/product-photos")) return json(route, { Key: "x" });
    if (p.startsWith("/rest/v1/rpc/is_admin")) return json(route, true);
    if (p.startsWith("/rest/v1/rpc/admin_moderation_queue")) return json(route, QUEUE);
    if (p.startsWith("/rest/v1/rpc/admin_moderation_recent")) return json(route, RECENT);
    if (p.startsWith("/rest/v1/profiles")) return json(route, { id: "u1", full_name: "Deneme Kullanıcı", city: "Trabzon", district: "Ortahisar", neighborhood: "Merkez", payout_ready: true, email_verified: true, kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", created_at: "2026-01-01T00:00:00Z" });
    if (p === "/rest/v1/products") {
      if (req.method() === "POST") return json(route, { ...MINE[1], id: "new1", title: "Yeni ürün" });
      const sel = url.searchParams.get("select") || "";
      const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
      const inIds = (url.searchParams.get("id") || "").startsWith("in.");
      const single = /pgrst\.object/.test(req.headers().accept || "");
      if (sel === "id,moderation_status,moderation_reason" && inIds) return json(route, Object.values(NOTES));
      if (url.searchParams.get("seller_id") === "eq.u1") return json(route, MINE);
      if (id && MINE.some((m) => m.id === id)) { const r = MINE.find((m) => m.id === id); return json(route, single ? r : [r]); }
    }
    return route.fallback();
  });
  const shot = (n) => t.shot(`${round}-${n}`, { full: true });
  const noOverflow = async (label) => { const o = await t.overflow(); console.log(`  [${width}] ${label}: yatay taşma ${o}`); if (o > 0) process.exitCode = 1; };

  // ---- Sat: üç sonuç ----
  const draft = async () => {
    const dataUrl = "data:image/jpeg;base64," + fs.readFileSync("/tmp/t.jpg").toString("base64");
    await page.goto(`${process.env.BASE}/#/giris`); // aynı kaynakta localStorage yazmak için
    await page.evaluate((d) => localStorage.setItem("femoria:draft", JSON.stringify(d)), {
      photos: [dataUrl], ai: [], transcript: "", title: "Ev yapımı vişne reçeli 400 g", description: "Taze vişneden, katkısız.", category: "recel",
      price: 120, stock: 1, delivery: "kargo", suggestion: null, location: { lat: 41, lng: 39.7, city: "Trabzon", district: "Ortahisar", neighborhood: "Merkez" },
      startedAt: Date.now() - 60000, updatedAt: Date.now(), wizStep: 4 });
  };
  for (const [name, rv] of [["yayinda", { status: "satista", moderation_status: "onaylandi" }], ["incelemede", { status: "incelemede", moderation_status: "beklemede", pending: true }],
    ["reddedildi", { status: "reddedildi", moderation_status: "reddedildi", reason: "Fotoğraflarda ürününüz net görünmüyor. Ürünün kendisini gösteren fotoğraflar ekleyebilirsiniz." }]]) {
    review = rv; await draft(); await t.go("/sat", 1200);
    await page.click("footer button[type=submit]"); await page.waitForTimeout(1800);
    await shot(`sat-${name}`); await noOverflow(`sat ${name}`);
    const band = await page.locator("[data-moderation]").count();
    console.log(`  [${width}] sat ${name}: moderation bloğu ${band}, metin: ${(await page.locator("h1").first().innerText()).slice(0, 60)}`);
    await page.evaluate(() => localStorage.removeItem("femoria:draft"));
  }
  console.log(`  [${width}] urun-denetim çağrısı: ${reviewCalls.length}`);

  // ---- Satıcının ürün listesi (profil) ----
  await t.go("/satici?sekme=alinmayan", 1500); await shot("profil-rozetler"); await noOverflow("profil");
  console.log(`  [${width}] rozetler:`, await page.locator("[data-status]").evaluateAll((els) => els.map((e) => e.textContent)));
  console.log(`  [${width}] ret nedeni gösterildi:`, (await page.locator("[data-mod-reason]").first().innerText()).slice(0, 50));

  // ---- Ürün sayfası: bilgi bandı ----
  for (const id of ["m1", "m2"]) { await t.go(`/urun/${id}`, 1500); await shot(`urun-${id}`); await noOverflow(`urun ${id}`);
    console.log(`  [${width}] urun ${id} bant:`, await page.locator("[data-moderation-band]").getAttribute("data-moderation-band")); }

  // ---- Yönetici ----
  await t.go("/yonetim?sekme=inceleme", 1500); await shot("yonetim-inceleme"); await noOverflow("yönetim inceleme");
  console.log(`  [${width}] kuyruk kartı: ${await page.locator("[data-queue-item]").count()}, log kartı: ${await page.locator("[data-log-item]").count()}`);
  console.log(`  [${width}] hatalar:`, t.errors.slice(0, 3));
  await t.close();
}

(async () => {
  const widths = process.argv.slice(2).map(Number).filter(Boolean);
  for (const w of (widths.length ? widths : [360, 390, 430, 1280])) { console.log(`== ${w}`); await run(w, process.env.ROUND || "r1"); }
})();
