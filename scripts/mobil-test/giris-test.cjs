// Giriş / üye ol: node scripts/mobil-test/giris-test.cjs [genişlik]
const { open } = require("./harness.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: false });
  const { page } = t;
  await t.go("/giris");
  await t.shot("giris", { full: false });
  await page.fill("#password", "deneme1234"); await page.click("button:has-text('Göster')");
  await page.fill("#email", "ayse@ornek.com");
  await t.shot("giris-dolu", { full: false });
  await page.click("[role=tab]:has-text('Üye ol')"); await page.waitForTimeout(300);
  await t.shot("kayit", { full: true });
  await page.click("button:has-text('Şifremi unuttum')").catch(() => {});
  await t.go("/sifre");
  await t.shot("sifre", { full: false });
  console.log("taşma", await t.overflow(), "hatalar", t.errors.slice(0, 4));
  await t.close();
})();
