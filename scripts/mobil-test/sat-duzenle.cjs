// Düzenleme modu + yapay zeka alt sayfası + Ayşe Abla "Doldur": node scripts/mobil-test/sat-duzenle.cjs [genişlik]
const { open } = require("./harness.cjs");
const { audit } = require("./denetim.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true, ownProducts: ["p1"] });
  const { page } = t; const log = (...a) => console.log(`[${w}]`, ...a);
  const writes = [];
  await page.context().route(/supabase\.co\/(rest\/v1\/products|storage)/, (route) => {
    const r = route.request();
    if (["POST", "PATCH", "DELETE"].includes(r.method())) {
      writes.push(`${r.method()} ${r.url().replace(/.*supabase\.co/, "")} ${(r.postData() || "").slice(0, 400)}`);
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ id: "p1", photos: [] }) });
    }
    return route.fallback();
  });
  const step = () => page.textContent("form.fixed header .font-display");
  const next = async () => { await page.click("footer button[type=submit]"); await page.waitForTimeout(500); };
  await t.go("/sat?duzenle=p1", 1500);
  log("başlangıç", await step(), "foto", await page.$$eval("[data-step='0'] img", (e) => e.length), "alt", (await page.textContent("form.fixed footer")).trim());
  await t.shot("du-0", { full: false });
  // yapay zeka alt sayfası
  await page.click("button[aria-label*='yapay zeka ile düzenle']"); await page.waitForTimeout(600);
  await t.shot("du-ai", { full: false });
  log("ai sheet", (await page.textContent("#sheet-root")).slice(0, 80));
  await page.click("#sheet-root button:has-text('Yapay zeka ile düzenle')"); await page.waitForTimeout(1500);
  log("ai hata", await page.$$eval("#sheet-root .field-error:not([hidden])", (e) => e.map((x) => x.textContent)));
  await t.shot("du-ai-hata", { full: false });
  await page.click("#sheet-root button:has-text('Vazgeç')"); await page.waitForTimeout(400);
  await next(); log(await step(), "başlık", await page.inputValue("#f-title"), "açıklama", (await page.inputValue("#f-desc")).slice(0, 30));
  await t.shot("du-1", { full: false });
  await page.fill("#f-title", ""); await next(); log("boş başlık", await page.$$eval(".field-error:not([hidden])", (e) => e.map((x) => x.textContent)));
  await page.fill("#f-title", "Ev yapımı çilek reçeli 400 g");
  await next(); log(await step(), "fiyat", await page.inputValue("#f-price"));
  await page.fill("#f-price", "1.2.3"); log("geçersiz fiyat ->", await page.inputValue("#f-price"));
  await page.fill("#f-price", "135,50"); await t.shot("du-2", { full: false });
  await next(); log(await step(), "teslim seçili", await page.$$eval("[role=radio][aria-checked=true]", (e) => e.map((x) => x.textContent.slice(0, 12))));
  await t.shot("du-3", { full: false });
  await next(); log(await step(), (await page.textContent("form.fixed footer")).trim());
  await t.shot("du-4", { full: true });
  log("denetim", await audit(page));
  await page.click("footer button[type=submit]"); await page.waitForTimeout(1500);
  log("yazma", writes);
  log("adres", await page.evaluate(() => location.hash));
  // Ayşe Abla Doldur (yeni ürün)
  await t.go("/sat");
  await page.evaluate(() => localStorage.removeItem("femoria:draft"));
  await page.reload(); await page.waitForTimeout(1000);
  await page.setInputFiles("input[type=file]", ["/tmp/t.jpg"]); await page.waitForTimeout(1200);
  await next();
  const doldur = await page.$("button:has-text('Doldur')");
  log("Doldur düğmesi", !!doldur, "mikrofon", !!(await page.$("[data-ai-banner] button[aria-label*='anlatmak']")));
  if (doldur) { await page.fill("#f-desc", "Bu taze vişneden yapılmış reçel, 400 gram."); await doldur.click(); await page.waitForTimeout(1500); log("doldu", await page.inputValue("#f-title"), "tür", await page.$$eval("[data-step='1'] [aria-pressed=true]", (e) => e.map((x) => x.textContent.slice(0, 15)))); }
  await t.shot("du-doldur", { full: false });
  // Formu temizle + taslak yenileme + X ile çık
  await page.click("button[aria-label*='sonra devam']"); await page.waitForTimeout(600);
  log("kapat -> adres", await page.evaluate(() => location.hash));
  await t.go("/sat");
  log("devam", await step(), "başlık", await page.inputValue("#f-title").catch(() => "?"));
  log("taşma", await t.overflow(), t.errors.slice(0, 4));
  await t.close();
})();
