// Yükleme ölçümü (390 px, Slow-4G benzeri kısıtlama): aktarılan bayt, istek sayısı, FCP, LCP, CLS, DOMContentLoaded.
// Kullanım:  python3 -m http.server 5199 &  →  node scripts/mobil-test/performans.cjs [etiket]
// Her rota 3 kez ölçülür (soğuk bağlam), ortanca değer yazılır. Supabase sahte veriyle (harness.cjs) yanıtlanır;
// Google Fonts ağı dışarıda bırakılır (ortamda erişim yok), yani sayılar yalnız Femoria'nın kendi varlıklarını ölçer.
const { chromium } = require("playwright");
const { open } = require("./harness.cjs");
const ROUTES = [["Ana sayfa", "/"], ["Ürünler", "/urunler"], ["Ürün", "/urun/p1"]];
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

(async () => {
  const label = process.argv[2] || "olcum";
  const rows = [];
  for (const [name, route] of ROUTES) {
    const runs = [];
    for (let n = 0; n < 3; n++) {
      const { page, close } = await open({ width: 390, deviceScaleFactor: 2 });
      const ctx = page.context();
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      let bytes = 0, reqs = 0;
      cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; reqs++; });
      await page.addInitScript(() => {
        window.__m = { cls: 0, lcp: 0 };
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      });
      await page.goto(`${process.env.BASE || "http://localhost:5199"}/#${route}`, { waitUntil: "load" });
      await page.waitForTimeout(2500);
      const m = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const fcp = performance.getEntriesByName("first-contentful-paint")[0];
        return { dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, fcp: fcp ? fcp.startTime : 0, lcp: window.__m.lcp, cls: window.__m.cls };
      });
      runs.push({ ...m, bytes, reqs });
      await close();
    }
    const pick = (k) => med(runs.map((r) => r[k]));
    rows.push({ name, kb: Math.round(pick("bytes") / 1024), reqs: pick("reqs"), fcp: Math.round(pick("fcp")), lcp: Math.round(pick("lcp")), dcl: Math.round(pick("dcl")), cls: +pick("cls").toFixed(3) });
  }
  console.log(`\n### ${label} (390 px, 150 ms gecikme, 1,6 Mbps)\n| Sayfa | Aktarım (KB) | İstek | FCP (ms) | LCP (ms) | DCL (ms) | CLS |\n|---|---|---|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.name} | ${r.kb} | ${r.reqs} | ${r.fcp} | ${r.lcp} | ${r.dcl} | ${r.cls} |`);
})();
