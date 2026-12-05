// Mobil arayüz test düzeneği: Supabase isteklerini sahte veriyle yanıtlar, telefon boyutunda Playwright sayfası açar.
// Kullanım:  const { open } = require("./harness"); const { page, go, shot, close } = await open({ width: 390, loggedIn: true });
//            await go("/urunler"); await shot("urunler");   // PNG: SHOT_DIR (varsayılan /tmp/mobil-shots)
// Önce statik sunucu: `python3 -m http.server 5199` (proje kökünde). BASE değiştirilebilir.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:5199";
const SHOT_DIR = process.env.SHOT_DIR || "/tmp/mobil-shots";
const REF = "hxikkkdimeykmwzhrvjt";

const SELLERS = [
  ["s1", "Ayşe Yılmaz", "Trabzon", "Ortahisar"], ["s2", "Fatma Kaya", "Trabzon", "Akçaabat"],
  ["s3", "Zeynep Demir", "Rize", "Merkez"], ["s4", "Hatice Çelik", "Giresun", "Bulancak"],
].map(([id, full_name, city, district]) => ({ id, full_name, city, district, avatar_url: null, bio: "Ev yapımı, katkısız ürünler üretiyorum.", email_verified: true, phone_verified: true, payout_ready: true, created_at: "2026-03-01T10:00:00Z" }));
const TITLES = [
  ["Ev yapımı çilek reçeli 370 g", "recel", 120], ["El örgüsü bebek patik seti", "orgu-bebek", 250], ["Doğal zeytinyağlı sabun (4'lü)", "dogal-sabun", 180],
  ["Tığ işi amigurumi tavşan", "amigurumi", 320], ["Kuru incir ve ceviz dolması", "tatli", 275], ["Makrome duvar süsü", "makrome", 410],
  ["Lavanta kokulu mum", "mum", 95], ["El yapımı tarhana 1 kg", "hamur-isi", 160], ["Boncuk işi bileklik", "taki", 140],
  ["Kış turşusu karışık 1 L", "tursu", 110], ["Örgü bere ve atkı takımı", "orgu-giyim", 380], ["Ceviz içi baklava 500 g", "tatli", 450],
];
const products = TITLES.map(([title, category, price], i) => {
  const s = SELLERS[i % SELLERS.length];
  return { id: `p${i + 1}`, title, description: `${title}. Evimde, taze malzemelerle hazırladım. Sipariş üzerine de yapabilirim.`, price, category, delivery: ["kargo", "elden", "ikisi"][i % 3],
    photos: [`p${(i % 6) + 1}.jpg`, `p${((i + 2) % 6) + 1}.jpg`], status: "satista", seller_id: s.id, neighborhood: "Merkez", district: s.district, city: s.city,
    approx_lat: 41, approx_lng: 39.7, published_at: `2026-12-0${(i % 4) + 1}T10:00:00Z`, created_at: "2026-12-01T10:00:00Z", stock: i % 5 === 0 ? 1 : 8,
    seller_rating: i % 3 === 0 ? 0 : 4.6, seller_review_count: i % 3 === 0 ? 0 : 12 + i, seller_payout_ready: true, seller_verified: true, sold_count: i * 2, favorite_count: i, review_count: i % 4, rank_score: 50 - i };
});
const USER = { id: "u1", aud: "authenticated", role: "authenticated", email: "deneme@example.com", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: { full_name: "Deneme Kullanıcı" }, created_at: "2026-01-01T00:00:00Z" };
const PROFILE = { kvkk_accepted_at: "2026-12-01T10:00:00Z", kvkk_version: "x", id: "u1", full_name: "Deneme Kullanıcı", city: "Trabzon", district: "Ortahisar", neighborhood: "Merkez", avatar_url: null, bio: "", email_verified: true, phone_verified: false, payout_ready: false, created_at: "2026-01-01T00:00:00Z" };
const ORDERS = [
  { id: "o1", product_id: "p1", buyer_id: "u1", seller_id: "s1", status: "kargoda", price: 120, qty: 1, delivery: "kargo", created_at: "2026-12-03T10:00:00Z", payment_method: "kart", cargo_company: "Yurtiçi Kargo", tracking_no: "123456789012", product_title: "Ev yapımı çilek reçeli 370 g" },
  { id: "o2", product_id: "p2", buyer_id: "u1", seller_id: "s2", status: "teslim_edildi", price: 250, qty: 1, delivery: "elden", created_at: "2026-11-28T10:00:00Z", payment_method: "kart", product_title: "El örgüsü bebek patik seti" },
];

function jpeg(i) { // basit renkli degrade (PIL varsa), yoksa 1x1 jpeg
  try {
    const out = require("child_process").execFileSync("python3", ["-c", `
import sys,io
from PIL import Image,ImageDraw
i=int(sys.argv[1]);cols=[(214,110,90),(120,160,110),(200,170,120),(150,110,150),(110,150,190),(220,150,170)]
c=cols[i%6];im=Image.new("RGB",(800,800),c);d=ImageDraw.Draw(im)
for y in range(800): d.line([(0,y),(800,y)],fill=(max(0,c[0]-y//12),max(0,c[1]-y//14),max(0,c[2]-y//16)))
d.ellipse((220,220,580,580),fill=(255,255,255))
b=io.BytesIO();im.save(b,"JPEG",quality=70);sys.stdout.buffer.write(b.getvalue())`, String(i)]);
    return out;
  } catch { return Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"); }
}

function rest(table, url, headers) {
  const single = /pgrst\.object/.test(headers.accept || "");
  const wrap = (rows) => (single ? (rows[0] ?? null) : rows);
  const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
  switch (table) {
    case "products": case "product_listing": {
      let rows = products;
      if (id) rows = rows.filter((p) => p.id === id);
      return wrap(rows);
    }
    case "profiles": case "public_profiles": { const all = [...SELLERS, PROFILE]; return wrap(id ? all.filter((p) => p.id === id) : all); }
    case "orders": return wrap(ORDERS);
    case "reviews": return wrap([{ id: "r1", order_id: "o2", reviewer_id: "u1", seller_id: "s2", product_id: "p2", rating: 5, comment: "Çok güzel, teşekkürler!", product_title: "El örgüsü bebek patik seti", created_at: "2026-12-02T10:00:00Z" }]);
    case "favorites": return wrap([{ product_id: "p1" }, { product_id: "p3" }]);
    case "follows": return wrap([{ seller_id: "s1", created_at: "2026-12-01T10:00:00Z" }]);
    case "conversations": return wrap([{ id: "c1", product_id: "p1", buyer_id: "u1", seller_id: "s1", product_title: "Ev yapımı çilek reçeli 370 g", last_message_at: "2026-12-04T10:00:00Z" }]);
    case "messages": return wrap([{ id: "m1", conversation_id: "c1", sender_id: "s1", body: "Merhaba, ürün hâlâ mevcut :)", kind: "metin", created_at: "2026-12-04T10:00:00Z" }, { id: "m2", conversation_id: "c1", sender_id: "u1", body: "Teşekkürler, yarın alabilir miyim?", kind: "metin", created_at: "2026-12-04T10:05:00Z" }]);
    default: return wrap([]);
  }
}

async function open({ width = 390, height = 844, loggedIn = false, deviceScaleFactor = 2 } = {}) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, isMobile: width < 700, hasTouch: width < 700 });
  if (loggedIn) {
    const session = { access_token: "x.y.z", refresh_token: "r", token_type: "bearer", expires_in: 99999, expires_at: Math.floor(Date.now() / 1000) + 99999, user: USER };
    await ctx.addInitScript((s) => { try { localStorage.setItem("femoria-auth", JSON.stringify(s)); localStorage.setItem("femoria:mic-info", "1"); } catch {} }, session);
  }
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await ctx.route(new RegExp(`${REF}\\.supabase\\.co`), (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const p = url.pathname;
    if (p.startsWith("/storage/v1/object/public/")) {
      const m = p.match(/p(\d+)\.jpg/); return route.fulfill({ status: 200, contentType: "image/jpeg", headers: cors, body: jpeg(m ? +m[1] : 0) });
    }
    if (p.startsWith("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(USER) });
    if (p.startsWith("/auth/v1/")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: "{}" });
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop();
      const D = (i) => ({ id: "d" + i, product_title: "Ev yapımı çilek reçeli 370 g", amount: 120, buyer_name: "Deneme Alıcı", seller_name: "Ayşe Yılmaz", disputed_at: "2026-12-03T10:00:00Z", dispute_reason: "Ürün hasarlı", dispute_note: "Kavanoz kırık geldi.", payment_status: "odendi", payout_status: "bekliyor", conversation_id: "c1", status: "teslim", created_at: "2026-12-03T10:00:00Z" });
      const admin = { is_admin: true, admin_overview: { users: 120, users_week: 8, products_live: 54, orders_paid: 31, gmv: 12450, pending_payout: 2300, open_disputes: 2, reports_week: 3, reports_total: 11 },
        admin_disputes: [D(1), D(2), D(3)], admin_reports: [1, 2, 3].map((i) => ({ id: "r" + i, reported_name: "Fatma Kaya", reported_count: i, reporter_name: "Deneme", created_at: "2026-12-02T10:00:00Z", reason: "Uygunsuz içerik", note: "Açıklama", reported_id: "s2", product_id: "p2" })),
        admin_products: products.slice(0, 6).map((p) => ({ ...p, seller_name: "Ayşe Yılmaz" })), admin_orders: [D(1), D(2), D(3), D(4)] };
      if (fn in admin) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(admin[fn]) });
      const out = { seller_stats: { rating: 4.7, review_count: 23, sold: 41, followers: 18, active: 6 }, unread_count: 2 }[fn];
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(out ?? []) });
    }
    if (p.startsWith("/rest/v1/")) {
      const table = p.split("/")[3];
      return route.fulfill({ status: 200, contentType: "application/json", headers: { ...cors, "content-range": "0-0/*" }, body: JSON.stringify(rest(table, url, req.headers())) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: "{}" });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|supabase/i.test(m.text())) errors.push(m.text()); });
  const go = async (route, wait = 900) => {
    await page.goto(`${BASE}/#${route}`); await page.waitForTimeout(wait);
    try { await page.click('button[aria-label="Kapat"]', { timeout: 300 }); } catch {}   // Ayşe Abla paneli
    await page.waitForTimeout(150);
  };
  const shot = async (name, { full = true } = {}) => { const f = `${SHOT_DIR}/${width}-${name}.png`; await page.screenshot({ path: f, fullPage: full }); return f; };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  return { page, go, shot, overflow, errors, close: () => browser.close() };
}
module.exports = { open, products };
