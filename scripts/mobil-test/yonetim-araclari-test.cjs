// Yönetim araçları arayüz testi: Özet, Uyuşmazlıklar, Kullanıcılar (+ çekmece, askı sayfası), askı bandı. Supabase sahte.
// Kullanım:  python3 -m http.server 5421 &   BASE=http://localhost:5421 SHOT_DIR=/tmp/shots-yonetim NODE_PATH=$(npm root -g) node scripts/mobil-test/yonetim-araclari-test.cjs [genişlik...]
const mobile = require("./harness.cjs"), desktop = require("./harness-masaustu.cjs");
const REF = "hxikkkdimeykmwzhrvjt";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const chart = Array.from({ length: 14 }, (_, i) => ({ d: `2026-12-${String(3 + i).padStart(2, "0")}`, n: [0, 1, 0, 2, 3, 1, 0, 4, 2, 5, 3, 7, 4, 6][i] }));
const SUMMARY = { today: { new_users: 5, new_sellers: 2, new_products: 9, orders: 6, revenue: 2340.5 }, week: { new_users: 31, new_sellers: 11, new_products: 58, orders: 27, revenue: 11890 },
  pending_moderation: 4, open_disputes: 2, payment_failures_24h: 1, client_errors_24h: 3, suspended_users: 1, sellers_total: 40, sellers_payout_ready: 29, chart };
const OVERVIEW = { users: 412, products_live: 190, gmv: 48210, pending_payout: 3120 };
const D = (id, extra) => ({ id, disputed_at: "2026-12-15T10:00:00Z", dispute_reason: "Ürün hasarlı geldi", dispute_note: "Paketi açtığımda kavanoz kırıktı, fotoğraf sohbette. Lütfen iade edin, çok üzgünüm.", conversation_id: "c" + id,
  amount: 170, discount: 30, payment_status: "odendi", payout_status: "bekliyor", shipping_status: "kargoda", status: "anlasildi", product_title: "Ev yapımı çilek reçeli 370 g (3'lü kavanoz seti, hediye paketli)", buyer_name: "Fatma Alıcı", seller_name: "Ayşe Yılmaz", ...extra });
const OPEN = [D("o1"), D("o2", { payout_status: "isleniyor", dispute_note: null, discount: 0, amount: 95 })];
const CLOSED = [D("o3", { dispute_status: "kapandi", resolution: "dispute_refund", resolution_note: "Satıcı kusurlu, iade edildi.", resolved_at: "2026-12-14T12:00:00Z", payout_status: "iade", payment_status: "iade" }),
  D("o4", { dispute_status: "kapandi", resolution: "dispute_release", resolved_at: "2026-12-13T12:00:00Z", payout_status: "onaylandi" })];
const U = (id, name, extra) => ({ id, full_name: name, email: `${name.split(" ")[0].toLowerCase()}@ornek-uzun-alan-adi-test.com`, created_at: "2026-11-20T10:00:00Z", payout_ready: true, suspended_at: null, suspended_reason: null, is_admin: false,
  product_count: 7, bought_count: 2, sold_count: 5, report_count: 0, is_seller: true, ...extra });
const USERS = [U("u2", "Ayşe Yılmaz"), U("u3", "Fatma Alıcı", { is_seller: false, product_count: 0, sold_count: 0, bought_count: 3, payout_ready: false }),
  U("u4", "Zeynep Demir", { suspended_at: "2026-12-14T10:00:00Z", suspended_reason: "Sahte ürün şikâyetleri", report_count: 4, payout_ready: false }), U("u5", "Yönetici Hesabı", { is_admin: true })];
const DETAIL = { ...USERS[2], audit: [{ created_at: "2026-12-14T10:00:00Z", action: "user_suspend", note: "Sahte ürün şikâyetleri" }],
  orders: [{ id: "x1", created_at: "2026-12-10T10:00:00Z", status: "anlasildi", payment_status: "odendi", dispute_status: "acik", conversation_id: "c9", role: "satıcı", amount: 170, product_title: "Ev yapımı çilek reçeli" }],
  products: [{ id: "p1", title: "Dantel çanta", price: 450, status: "reddedildi", created_at: "2026-12-01T10:00:00Z" }],
  reports: [{ id: "r1", created_at: "2026-12-09T10:00:00Z", reason: "Sahte ürün", note: "Fotoğraflar başka siteden alınmış.", reporter_name: "Hatice Çelik" }] };

async function run(width) {
  const t = await (width >= 1000 ? desktop : mobile).open({ width, height: width >= 1000 ? 900 : 844, loggedIn: true, deviceScaleFactor: 1 });
  const { page } = t; const ctx = page.context();
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  const calls = []; let suspendedProfile = false;
  await ctx.route(new RegExp(`${REF}\\.supabase\\.co`), (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (p.startsWith("/functions/v1/odeme")) { calls.push(["odeme", req.postData()]); return json(route, { error: "Ödeme işlemi yapılamadı: iyzico sandbox" }, 502); }
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop(); if (req.method() === "POST") calls.push([fn, req.postData()]);
      const out = { is_admin: true, admin_daily_summary: SUMMARY, admin_overview: OVERVIEW, admin_users: USERS, admin_user_detail: { ...DETAIL, ...USERS.find((u) => u.id === JSON.parse(req.postData() || "{}").p_user) },
        admin_dispute_list: (JSON.parse(req.postData() || "{}").p_status === "acik") ? OPEN : CLOSED, admin_resolve_dispute: null }[fn];
      return json(route, out ?? []);
    }
    if (p.startsWith("/rest/v1/profiles") && suspendedProfile)
      return json(route, { id: "u1", full_name: "Deneme Kullanıcı", city: "Trabzon", district: "Ortahisar", neighborhood: "Merkez", payout_ready: true, email_verified: true, kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", created_at: "2026-01-01T00:00:00Z",
        suspended_at: "2026-12-14T10:00:00Z", suspended_reason: "Sahte ürün şikâyetleri" });
    return route.fallback();
  });
  const shot = (n) => t.shot(n, { full: true });
  const noOverflow = async (label) => { const o = await t.overflow(); console.log(`  [${width}] ${label}: yatay taşma ${o}`); if (o > 0) process.exitCode = 1; };

  await t.go("/yonetim", 1500); await shot("ozet"); await noOverflow("özet");
  console.log(`  [${width}] açılış sekmesi:`, await page.locator('[role=tab][aria-selected=true]').innerText(), "| grafik:", await page.locator('[data-chart] rect').count(), "çubuk");
  // sayıya tıklayınca sekme değişir
  await page.locator("button.stat", { hasText: "bekleyen uyuşmazlık" }).click(); await page.waitForTimeout(800);
  console.log(`  [${width}] tıklama sonrası sekme:`, await page.locator('[role=tab][aria-selected=true]').innerText());
  await shot("uyusmazliklar"); await noOverflow("uyuşmazlıklar");
  // iade hatası: manuel iade uyarısı görünür
  await page.locator("[data-dispute=o1] button", { hasText: "Alıcıya iade et" }).click(); await page.waitForTimeout(400); await shot("iade-onay");
  await page.locator(".sheet button", { hasText: "Evet, iade et" }).click(); await page.waitForTimeout(800);
  console.log(`  [${width}] iade hatası uyarısı:`, (await page.locator("[data-dispute=o1] .field-error").innerText()).slice(0, 110));
  console.log(`  [${width}] işlenen sipariş düğmeleri kapalı mı:`, await page.locator("[data-dispute=o2] button", { hasText: "Alıcıya iade et" }).isDisabled());
  await shot("iade-hata");
  await page.locator("[data-dispute=o1] button", { hasText: "Yalnız kapat" }).click(); await page.waitForTimeout(300);
  await page.locator(".sheet button", { hasText: "Evet, kapat" }).click(); await page.waitForTimeout(800);
  console.log(`  [${width}] RPC çağrıları:`, calls.filter(([f]) => /dispute|odeme/.test(f)).map(([f, b]) => `${f} ${b}`).join(" | "));

  await page.locator('[role=tab]', { hasText: "Kullanıcılar" }).click(); await page.waitForTimeout(900); await shot("kullanicilar"); await noOverflow("kullanıcılar");
  await page.locator("[data-user=u4]").click(); await page.waitForTimeout(700); await shot("kullanici-cekmece");
  await page.locator(".sheet button", { hasText: "Askıyı kaldır" }).click(); await page.waitForTimeout(500); await shot("askidan-cikar"); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.locator("[data-user=u2]").click(); await page.waitForTimeout(600);
  await page.locator(".sheet button", { hasText: "Askıya al" }).click(); await page.waitForTimeout(400);
  await page.locator(".sheet button[type=submit]").click(); await page.waitForTimeout(300);
  console.log(`  [${width}] nedensiz askı uyarısı:`, await page.locator(".sheet .field-error").innerText());
  await shot("askiya-al"); await noOverflow("askıya al sayfası");
  // sekme şeridi yatay kaydırılabilir mi
  const sc = await page.evaluate(() => { const el = document.querySelector('[role=tablist]'); return [el.scrollWidth, el.clientWidth, getComputedStyle(el).overflowX]; });
  console.log(`  [${width}] sekme şeridi: scrollWidth ${sc[0]} / clientWidth ${sc[1]} / ${sc[2]}`);

  // askı bandı (yönetici olmayan, askıdaki kullanıcı)
  suspendedProfile = true; await t.go("/giris", 300); await page.reload(); await page.waitForTimeout(1500);
  console.log(`  [${width}] askı bandı:`, (await page.locator("#suspend-banner").innerText().catch(() => "YOK")).slice(0, 120));
  await shot("aski-bandi"); await noOverflow("askı bandı");
  console.log(`  [${width}] hatalar:`, t.errors.slice(0, 3));
  await t.close();
}
(async () => { const ws = process.argv.slice(2).map(Number).filter(Boolean); for (const w of (ws.length ? ws : [390, 1280])) { console.log(`== ${w}`); await run(w); } })();
