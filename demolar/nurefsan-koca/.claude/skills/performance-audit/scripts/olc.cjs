#!/usr/bin/env node
/**
 * Laboratuvar ölçümü: LCP, CLS, TBT, etkileşim, aktarılan veri, kaydırma akıcılığı.
 *   node .claude/skills/performance-audit/scripts/olc.cjs dist [tekrar=3]      # klasör: gzip'li geçici sunucuda ölçer
 *   node .claude/skills/performance-audit/scripts/olc.cjs https://… [tekrar=3]
 * Klasör verin: "vite preview" ve "python -m http.server" metni sıkıştırmaz, LCP olduğundan kötü çıkar.
 * Telefon taklidi: 4× yavaş işlemci, 150 ms gecikme, 1,6 Mbps. Gerçek telefonun yerini tutmaz.
 */
const { chromium, devices } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), { gzipSync } = require("node:zlib");
let url = process.argv[2];
const tekrar = Number(process.argv[3] ?? 3);
if (!url) { console.error("Kullanım: olc.cjs <url> [tekrar]"); process.exit(2); }
const SINIR = { lcp: 2500, cls: 0.1, etkilesim: 200 }; // web.dev "iyi" eşikleri
const TIP = { html: "text/html", js: "text/javascript", css: "text/css", webp: "image/webp", woff2: "font/woff2", glb: "model/gltf-binary", svg: "image/svg+xml" };
/** Netlify benzeri: metin gzip'li gider. Yalnızca bu makineden erişilir, ölçüm bitince kapanır. */
const sunucu = (kok) => new Promise((hazir) => {
  const s = http.createServer((q, r) => {
    const f = path.join(kok, path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/\/$/, "/index.html"));
    if (!f.startsWith(path.join(kok, "/")) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    const u = path.extname(f).slice(1), metin = ["html", "js", "css", "svg"].includes(u), g = fs.readFileSync(f);
    r.writeHead(200, { "content-type": TIP[u] ?? "application/octet-stream", ...(metin && { "content-encoding": "gzip" }) });
    r.end(metin ? gzipSync(g) : g);
  }).listen(0, "127.0.0.1", () => hazir(s));
});
const orta = (d) => [...d].sort((a, b) => a - b)[d.length >> 1];

async function tur(b, ctx, cpu) {
  const c = await b.newContext(ctx), p = await c.newPage(), cdp = await c.newCDPSession(p);
  const hata = []; p.on("pageerror", (e) => hata.push(e.message));
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  let bayt = 0, istek = 0; cdp.on("Network.loadingFinished", (e) => { bayt += e.encodedDataLength; istek++; });
  await p.addInitScript(() => {
    const m = (window.__m = { lcp: 0, el: "", cls: 0, tbt: 0, etk: 0 });
    const izle = (type, f, ek) => { try { new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true, ...ek }); } catch {} };
    izle("largest-contentful-paint", (e) => { m.lcp = e.startTime; m.el = `${e.element?.tagName ?? "?"} ${(e.url || e.element?.className || "").split("/").pop()}`; });
    izle("layout-shift", (e) => { if (!e.hadRecentInput) m.cls += e.value; });
    izle("longtask", (e) => { m.tbt += Math.max(0, e.duration - 50); });
    izle("event", (e) => { if (e.interactionId) m.etk = Math.max(m.etk, e.duration); }, { durationThreshold: 16 });
  });
  await p.goto(url, { waitUntil: "load" }); await p.waitForTimeout(2000);
  const ilk = { ...(await p.evaluate(() => window.__m)), kb: bayt / 1024, istek };
  const kare = await p.evaluate(() => new Promise((bitti) => {
    document.documentElement.style.scrollBehavior = "auto";
    const d = []; let son = performance.now(), y = 0; const t0 = son;
    const adim = (t) => {
      d.push(t - son); son = t; y += 40; scrollTo(0, y);
      y < document.documentElement.scrollHeight - innerHeight && t - t0 < 12000 ? requestAnimationFrame(adim) : bitti(d.slice(2).sort((a, b) => a - b));
    };
    requestAnimationFrame(adim);
  }));
  // Etkileşim: sayfadaki ilk görünür düğmeye bas
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
  const dugme = p.locator("main button:visible").first();
  if (await dugme.count()) { await dugme[ctx.hasTouch ? "tap" : "click"]({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); }
  const son = await p.evaluate(() => window.__m);
  await c.close();
  return { lcp: ilk.lcp, el: ilk.el, cls: son.cls, tbt: ilk.tbt, etkilesim: son.etk, ilkKB: ilk.kb, istek: ilk.istek, tumKB: bayt / 1024,
    p50: kare[kare.length >> 1], p95: kare[Math.floor(kare.length * 0.95)], uzun: kare.filter((x) => x > 50).length / kare.length, hata };
}

(async () => {
  const yerel = fs.existsSync(url) ? await sunucu(path.resolve(url)) : null;
  if (yerel) url = `http://127.0.0.1:${yerel.address().port}/`;
  const b = await chromium.launch(); let kotu = 0;
  for (const [ad, ctx, cpu] of [["telefon", devices["Pixel 7"], 4], ["masaüstü", { viewport: { width: 1440, height: 900 } }, 1]]) {
    const r = []; for (let i = 0; i < tekrar; i++) r.push(await tur(b, ctx, cpu));
    const o = (k) => orta(r.map((x) => x[k]));
    const satir = (k, v, s, bi) => { const ok = v <= s; if (!ok) kotu++; console.log(`  ${ok ? "✓" : "✗"} ${k.padEnd(18)} ${v.toFixed(s < 1 ? 3 : 0)}${bi} (sınır ${s})`); };
    console.log(`${ad}, ${tekrar} ölçümün ortancası`);
    satir("LCP", o("lcp"), SINIR.lcp, " ms"); console.log(`    öğe: ${r[0].el}`);
    satir("CLS", o("cls"), SINIR.cls, "");
    if (o("etkilesim")) satir("etkileşim (tek tık)", o("etkilesim"), SINIR.etkilesim, " ms"); else console.log("  ? etkileşim 16 ms altında ya da ölçülemedi");
    console.log(`    TBT ${o("tbt").toFixed(0)} ms | ilk yük ${o("ilkKB").toFixed(0)} KB, ${o("istek")} istek | tümü ${o("tumKB").toFixed(0)} KB`);
    console.log(`    kaydırma karesi: ortanca ${o("p50").toFixed(1)} ms, p95 ${o("p95").toFixed(1)} ms, 50 ms üstü %${(o("uzun") * 100).toFixed(1)}`);
    const h = r.flatMap((x) => x.hata); if (h.length) { kotu++; console.log("  ✗ sayfa hatası:", h[0]); }
  }
  await b.close(); yerel?.close(); process.exit(kotu ? 1 : 0);
})();
