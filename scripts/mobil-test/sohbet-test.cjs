// Sohbet ekranı: node scripts/mobil-test/sohbet-test.cjs [genişlik]
const { open } = require("./harness.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true });
  const { page } = t;
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const msgs = [
    { id: "m1", conversation_id: "c1", sender_id: "s1", body: "Merhaba, ürün hâlâ mevcut :)", kind: "metin", created_at: "2026-12-04T10:00:00Z" },
    { id: "m2", conversation_id: "c1", sender_id: "u1", body: "Teşekkürler, yarın alabilir miyim?", kind: "metin", created_at: "2026-12-04T10:05:00Z" },
    { id: "m3", conversation_id: "c1", sender_id: "s1", body: "Tabii, öğleden sonra hazır olur.", kind: "metin", created_at: "2026-12-05T09:00:00Z" },
    { id: "m4", conversation_id: "c1", sender_id: "u1", body: "Sipariş kartı", kind: "siparis", order_id: "o9", created_at: "2026-12-05T09:10:00Z" },
  ];
  const order = { id: "o9", conversation_id: "c1", status: "teklif", buyer_agreed: false, seller_agreed: false, quantity: 2, unit_price: 120, delivery: "elden", promised_date: "2026-12-07", payment_status: null };
  await page.route(/\/rest\/v1\/(messages|orders)/, (route) => {
    const u = new URL(route.request().url()); const single = /pgrst\.object/.test(route.request().headers().accept || "");
    const rows = u.pathname.endsWith("messages") ? msgs : [order];
    route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(single ? rows[0] : rows) });
  });
  await t.go("/sohbet/c1");
  await t.shot("sohbet", { full: false });
  await page.fill("textarea", "Fiyatta pazarlık var mı?"); await page.waitForTimeout(200);
  await t.shot("sohbet-yaz", { full: false });
  console.log("taşma", await t.overflow(), "hatalar", t.errors.slice(0, 4));
  await t.close();
})();
