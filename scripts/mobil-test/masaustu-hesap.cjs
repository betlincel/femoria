const { open } = require("./harness-masaustu.cjs");
const W = (process.env.WIDTHS || "768,1024,1280,1440").split(",").map(Number);
const ROUTES = (process.env.ROUTES || "profil,ayarlar,mesajlar,kazanc,odeme-hesabi,sifre-yenile,rehber,destek,yasal/gizlilik,aydinlatma,yonetim").split(",");
(async () => {
  for (const width of W) {
    const h = width < 700 ? 844 : 900;
    const t = await open({ width, height: h, loggedIn: true, deviceScaleFactor: 1 });
    for (const r of ROUTES) { await t.go("/" + r); const o = await t.overflow(); console.log(width, r, "ovf", o); await t.shot(r.replace("/", "-")); }
    await t.close();
    const t2 = await open({ width, height: h, loggedIn: false, deviceScaleFactor: 1 });
    await t2.go("/giris"); console.log(width, "giris ovf", await t2.overflow()); await t2.shot("giris");
    await t2.close();
  }
})();
