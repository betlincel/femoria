// api/urun.js ve api/sitemap.js için yerel birim test (gerçek Supabase yok: fetch sahte). Çalıştır: node scripts/api-test.mjs
import assert from "node:assert/strict";
import urun from "../api/urun.js";
import sitemap from "../api/sitemap.js";

const ID = "123e4567-e89b-42d3-a456-426614174000", SELLER = "223e4567-e89b-42d3-a456-426614174000";
const EVIL = `Kek "><script>alert(1)</script> </script><img src=x onerror=alert(2)> & 'x'`;
let db, calls;
globalThis.fetch = async (url, init) => {
  const u = new URL(url); calls.push(u.pathname + u.search);
  assert.equal(init.headers.apikey.startsWith("sb_publishable_"), true, "yalnız anon anahtar");
  assert.equal(JSON.stringify(init.headers).includes("service_role"), false);
  const ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (db.fail) return { ok: false, status: 500, json: async () => ({}) };
  const t = u.pathname.split("/").pop();
  if (t === "products") {
    const off = Number(u.searchParams.get("offset") || 0);
    if (u.searchParams.get("select").startsWith("id,seller_id")) return ok(db.all.slice(off, off + Number(u.searchParams.get("limit"))));
    if (u.searchParams.get("id")) return ok(u.searchParams.get("status") === "eq.satista" ? db.products.filter((p) => `eq.${p.id}` === u.searchParams.get("id")) : []);
    return ok(db.storeProducts || []);
  }
  if (t === "public_profiles") return ok(db.profiles.filter((p) => `eq.${p.id}` === u.searchParams.get("id")));
  return ok([]);
};
const run = async (fn, req) => {
  const h = {}; const r = { statusCode: 0, body: "", setHeader: (k, v) => (h[k.toLowerCase()] = v), end: (b) => (r.body = b) };
  await fn({ method: "GET", ...req }, r); return { status: r.statusCode, body: r.body, h };
};
const reset = () => { calls = []; db = { products: [{ id: ID, title: EVIL, description: `Tarif </script><b>x</b> ${"a".repeat(400)}`, price: 120.5, category: "tatli", photos: ["u1/a b.jpg", "https://evil.example/x.png", "../etc"], seller_id: SELLER, city: "Trabzon", district: "Ortahisar", stock: 3 }], profiles: [{ id: SELLER, full_name: `Ayşe "<i>`, avatar_url: null, bio: "<script>1</script>" }], all: [] }; };

reset();
let r = await run(urun, { query: { t: "p", id: ID } });
assert.equal(r.status, 200);
assert.match(r.h["cache-control"], /s-maxage=300/);
assert.equal(r.body.includes("<script>alert"), false, "ham <script> yok");
assert.equal(r.body.includes("<img src=x"), false);
assert.equal(r.body.includes("onerror=alert(2)>"), false);
assert.match(r.body, /og:title" content="Kek &quot;&gt;&lt;script&gt;/);
assert.match(r.body, /og:image" content="https:\/\/hxikkkdimeykmwzhrvjt\.supabase\.co\/storage\/v1\/object\/public\/product-photos\/u1\/a%20b\.jpg"/);
assert.equal((r.body.match(/og:image"/g) || []).length, 1);
assert.equal(r.body.includes("evil.example"), false, "yabancı görsel adresi reddedilir");
assert.match(r.body, /http-equiv="refresh" content="0;url=\/#\/urun\/123e4567/);
assert.match(r.body, /rel="canonical" href="https:\/\/femoriacom\.vercel\.app\/p\//);
assert.match(r.body, /120,5 TL/);
// JSON-LD: ayrıştırılabilir, </script> ile kapanmaz
const ld = r.body.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
const j = JSON.parse(ld);
assert.equal(j["@type"], "Product"); assert.equal(j.offers.priceCurrency, "TRY"); assert.equal(j.offers.availability, "https://schema.org/InStock");
assert.equal(j.offers.seller.name, `Ayşe "<i>`); assert.equal(j.name.includes("</script>"), true, "değer korunur, ama kaçırılmış biçimde taşınır");
assert.equal((r.body.match(/<script/g) || []).length, 1, "yalnız JSON-LD betik etiketi");
// satıştaki ürün filtresi sorguda var
assert.ok(calls.some((c) => c.includes("status=eq.satista")));

// geçersiz id → 404, Supabase'e hiç gidilmez
reset(); r = await run(urun, { query: { t: "p", id: "1' or 1=1--" } }); assert.equal(r.status, 404); assert.equal(calls.length, 0);
r = await run(urun, { query: { t: "p", id: "../../etc" } }); assert.equal(r.status, 404);
// yayında olmayan / yok ürün → 404
r = await run(urun, { query: { t: "p", id: "323e4567-e89b-42d3-a456-426614174000" } }); assert.equal(r.status, 404); assert.match(r.h["cache-control"], /s-maxage=60/);
// stokta yok
db.products[0].stock = 0; r = await run(urun, { query: { t: "p", id: ID } }); assert.match(r.body, /OutOfStock/);
// Supabase çöktü → 502, önbellek yok, genel meta
db.fail = true; r = await run(urun, { query: { t: "p", id: ID } }); assert.equal(r.status, 502); assert.equal(r.h["cache-control"], "no-store"); assert.match(r.body, /Femoria/);
// yöntem
r = await run(urun, { method: "POST", query: { t: "p", id: ID } }); assert.equal(r.status, 405);
reset(); r = await run(urun, { method: "HEAD", query: { t: "p", id: ID } }); assert.equal(r.body, "");

// mağaza
reset(); db.storeProducts = [{ title: "Reçel", photos: ["a.jpg"], city: "X", district: "Y" }];
r = await run(urun, { query: { t: "m", id: SELLER } });
assert.equal(r.status, 200); assert.match(r.body, /url=\/#\/magaza\//); assert.equal(r.body.includes("<script>1"), false); assert.match(r.body, /&lt;script&gt;1/);
assert.match(r.body, /product-photos\/a\.jpg/);
r = await run(urun, { query: { t: "m", id: "zzz" } }); assert.equal(r.status, 404);
// kategori
r = await run(urun, { query: { t: "k", id: "recel" } }); assert.equal(r.status, 200); assert.match(r.body, /kategori=recel/);
r = await run(urun, { query: { t: "k", id: `x"><script>` } }); assert.equal(r.status, 404); assert.equal(r.body.includes("<script>"), false);

// sitemap: 2500 ürün, 5000 sınırı ve sayfalama
reset(); const uid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
db.all = Array.from({ length: 6200 }, (_, i) => ({ id: uid(i), seller_id: uid(900000 + (i % 300)), published_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-05T10:00:00Z" }));
r = await run(sitemap, {});
assert.equal(r.status, 200); assert.match(r.h["content-type"], /application\/xml/); assert.match(r.h["cache-control"], /s-maxage=3600/);
const locs = [...r.body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
assert.ok(locs.length <= 5000 && locs.length > 4500, `url sayısı ${locs.length}`);
assert.equal(locs[0], "https://femoriacom.vercel.app/");
assert.ok(locs.some((l) => l.includes("/k/recel")) && locs.some((l) => l.includes("/m/")) && locs.some((l) => l.includes("/p/")));
assert.match(r.body, /<lastmod>2026-12-05<\/lastmod>/);
db.fail = true; r = await run(sitemap, {}); assert.equal(r.status, 503);
console.log("api testleri geçti");
