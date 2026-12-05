// Ayarlar + bilgi sayfaları: node scripts/mobil-test/ayarlar-test.cjs [genişlik]
const { open } = require("./harness.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true });
  const { page } = t;
  for (const [r, n] of [["/ayarlar", "ayarlar"], ["/rehber", "rehber"], ["/destek", "destek"], ["/yasal/kullanim-kosullari", "yasal"], ["/aydinlatma", "aydinlatma"], ["/yonetim", "yonetim"], ["/sifre-yenile", "sifre"]]) {
    await t.go(r); await t.shot(n, { full: n !== "ayarlar" }); console.log(n, "taşma", await t.overflow());
  }
  await t.go("/ayarlar");
  await page.click("button:has-text('Yazı büyüklüğü')"); await page.waitForTimeout(300);
  await t.shot("ayarlar-font", { full: false });
  console.log("hatalar", t.errors.slice(0, 4));
  await t.close();
})();
