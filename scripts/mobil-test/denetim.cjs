// Dokunma hedefi / input yazı boyutu / taşma / üst üste binme denetimi (sat ve sohbet). node scripts/mobil-test/denetim.cjs [genişlik]
const { open } = require("./harness.cjs");
const audit = (page) => page.evaluate(() => {
  const out = [];
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && !e.closest("[hidden]"); };
  const root = document.querySelector("form.fixed, div.fixed.h-dvh") || document.body;
  const name = (e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30);
  const hits = [...root.querySelectorAll("button, a, input:not([type=file]):not([hidden]), textarea, select, [role=radio]")].filter(vis);
  for (const e of hits) {
    const r = e.getBoundingClientRect();
    if ((r.width < 44 || r.height < 44) && !(e.tagName === "A" && r.height > 30 && e.closest("p"))) out.push(`küçük hedef ${Math.round(r.width)}x${Math.round(r.height)} ${e.tagName} "${name(e)}"`);
    if (/INPUT|TEXTAREA|SELECT/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`16px altı input ${getComputedStyle(e).fontSize} "${name(e)}"`);
    if (r.right > innerWidth + 1 || r.left < -1) out.push(`taşan ${name(e)} ${Math.round(r.left)}..${Math.round(r.right)}`);
  }
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    if (hits[i].contains(hits[j]) || hits[j].contains(hits[i])) continue;
    const a = hits[i].getBoundingClientRect(), b = hits[j].getBoundingClientRect();
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 2 && oy > 2) out.push(`üst üste ${name(hits[i])} / ${name(hits[j])} (${Math.round(ox)}x${Math.round(oy)})`);
  }
  return [...new Set(out)];
});
module.exports = { audit };
if (require.main === module) {
  (async () => {
    const w = +process.argv[2] || 390;
    const t = await open({ width: w, loggedIn: true, ownProducts: ["p1"] });
    const { page } = t;
    await t.go("/sat");
    console.log(`[${w}] adım1 boş`, await audit(page));
    await page.setInputFiles("input[type=file]", ["/tmp/t.jpg", "/tmp/t2.png"]); await page.waitForTimeout(1500);
    console.log(`[${w}] adım1 foto`, await audit(page));
    await t.shot("d-foto", { full: false });
    await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
    console.log(`[${w}] adım2`, await audit(page));
    await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
    await t.shot("d-adim2-hata", { full: false });
    await page.fill("#f-title", "Deneme"); await page.click("[data-step='1'] button[aria-pressed]"); await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
    console.log(`[${w}] adım3`, await audit(page));
    await page.fill("#f-price", "100"); await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
    console.log(`[${w}] adım4`, await audit(page));
    await t.shot("d-adim4", { full: false });
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("femoria:draft")); d.delivery = "elden"; d.location = { lat: 41, lng: 39.7, city: "Trabzon", district: "Ortahisar", neighborhood: "Çok Uzun Bir Mahalle Adı Mahallesi" }; localStorage.setItem("femoria:draft", JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(1200); try { await page.click('button[aria-label="Kapat"]', { timeout: 300 }); } catch {}
    await t.shot("d-adim4-konum", { full: false });
    await page.click("footer button[type=submit]"); await page.waitForTimeout(400);
    console.log(`[${w}] özet`, await audit(page));
    await t.shot("d-ozet", { full: true });
    console.log(`[${w}] sat taşma`, await t.overflow(), t.errors.slice(0, 3));
    await t.go("/sat?duzenle=p1");
    await t.shot("d-duzenle", { full: false });
    console.log(`[${w}] düzenle`, await audit(page), await page.textContent("form.fixed footer"));
    await t.go("/sohbet/c1");
    await t.shot("d-sohbet", { full: false });
    console.log(`[${w}] sohbet`, await audit(page), "taşma", await t.overflow(), t.errors.slice(0, 3));
    await t.close();
  })();
}
