// Sat formu uçtan uca: node scripts/mobil-test/sat-uctan-uca.cjs [genişlik]   (önce /tmp/t.jpg, /tmp/t2.png, /tmp/bad.txt)
const { open } = require("./harness.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true });
  const { page } = t; const log = (...a) => console.log(`[${w}]`, ...a);
  const ctx = page.context();
  await ctx.grantPermissions(["geolocation"]); await ctx.setGeolocation({ latitude: 41.0, longitude: 39.72 });
  const writes = [];
  await ctx.route(/supabase\.co\/(rest|storage)\/v1\/(products|object)/, (route) => {
    const r = route.request();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (r.method() === "POST" || r.method() === "PATCH" || r.method() === "DELETE") {
      writes.push({ m: r.method(), u: r.url().replace(/.*supabase\.co/, ""), b: (r.postData() || "").slice(0, 300) });
      if (r.url().includes("/storage/")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: '{"Key":"x"}' });
      return route.fulfill({ status: 201, contentType: "application/json", headers: cors, body: JSON.stringify({ id: "pNEW", title: "x", photos: [] }) });
    }
    return route.fallback();
  });
  const next = async () => { await page.click("footer button[type=submit]"); await page.waitForTimeout(500); };
  const errs = () => page.$$eval(".field-error:not([hidden])", (e) => e.map((x) => x.textContent));
  const step = () => page.textContent("form.fixed header .font-display");
  await t.go("/sat");
  log("adım", await step());
  await next(); log("boş foto hata", await errs());
  await page.setInputFiles("input[type=file]", ["/tmp/bad.txt"]); await page.waitForTimeout(500);
  log("foto sayısı (bad)", await page.$$eval("[data-step='0'] img", (e) => e.length));
  await page.setInputFiles("input[type=file]", ["/tmp/t.jpg", "/tmp/t2.png"]); await page.waitForTimeout(1500);
  log("foto sayısı", await page.$$eval("[data-step='0'] img", (e) => e.length));
  await t.shot("e0-foto", { full: false });
  await next(); log("adım", await step());
  await next(); log("boş başlık/tür hata", await errs());
  await page.fill("#f-title", "x"); await next(); log("1 harf başlık", await errs());
  await page.fill("#f-title", "doğal taş kolye"); await page.fill("#f-desc", "A".repeat(30));
  await page.fill("input[type=search]", "zzzz"); await page.waitForTimeout(200); await t.shot("e1-arama-yok", { full: false });
  await page.fill("input[type=search]", "sabun"); await page.waitForTimeout(200);
  await page.click("[data-step='1'] button[aria-pressed]"); await page.waitForTimeout(300);
  await t.shot("e1-dolu", { full: false });
  await next(); log("adım", await step());
  await next(); log("boş fiyat hata", await errs());
  await page.fill("#f-price", "abc12,5x"); log("fiyat değer", await page.inputValue("#f-price"));
  await t.shot("e2-fiyat", { full: false });
  await page.click("button[aria-label='Bir artır']").catch(() => log("stok yok"));
  await next(); log("adım", await step());
  await next(); log("teslim/konum hata", await errs());
  await t.shot("e3-hata", { full: false });
  await page.click("[role=radio]:has-text('Kargo')");
  await page.click("button:has-text('Şu anki konumumu')"); await page.waitForTimeout(800);
  await t.shot("e3-izin", { full: false });
  const cb = await page.$("#loc-consent"); if (cb) { await cb.check(); await page.click("button:has-text('Konumumu paylaş')"); await page.waitForTimeout(1500); }
  await t.shot("e3-konum", { full: false });
  log("konum", await page.textContent("[data-field=location]"));
  await page.reload(); await page.waitForTimeout(1200); try { await page.click('button[aria-label="Kapat"]', { timeout: 300 }); } catch {}
  log("yenileme sonrası adım", await step(), "başlık", await page.inputValue("#f-title").catch(() => "?"));
  await page.click("button[aria-label='Geri']"); await page.waitForTimeout(300); log("geri", await step());
  await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
  log("ileri", await step());
  if ((await page.textContent("footer")).includes("Devam")) { await next(); }
  log("adım", await step());
  await t.shot("e4-ozet", { full: false });
  await page.click("[aria-label='Tür bilgisini düzenle']").catch(() => {}); await page.waitForTimeout(300); log("özetten düzenle ->", await step());
  for (let i = 0; i < 4 && !(await page.textContent("footer")).includes("Satışa çıkar"); i++) await next();
  await page.click("footer button[type=submit]"); await page.waitForTimeout(1500);
  await t.shot("e5-yayin", { full: false });
  log("yayın sonrası", (await page.textContent("form")).slice(0, 80));
  log("yazma istekleri", JSON.stringify(writes.map((x) => x.m + " " + x.u)));
  log("products body", (writes.find((x) => x.u.includes("/products")) || {}).b);
  log("taşma", await t.overflow(), "hatalar", t.errors.slice(0, 4));
  await t.close();
})();
