#!/usr/bin/env node
/**
 * Derlenmiş çıktıyı bütçeye göre denetler. Bağımlılık yok, ağ yok.
 *   npm run build && node .claude/skills/performance-audit/scripts/butce.mjs [dist]
 * Görüntü dizisi klasörü: dist içinde "dizi-<ad>-<mobil|masaustu>/" biçiminde beklenir.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, basename, relative } from "node:path";

const KB = 1024;
// Kaynak: CLAUDE.md "Performans bütçesi". Değişiklik önce orada yapılır.
const BUTCE = {
  girisJsGzip: 125 * KB, tembelJsGzip: 190 * KB, cssGzip: 15 * KB, tekGorsel: 120 * KB, glb: 600 * KB,
  dizi: { mobil: { bayt: 1536 * KB, kare: 60, pencere: 10 }, masaustu: { bayt: 4096 * KB, kare: 90, pencere: 14 } },
  cozulmusMB: { mobil: 40, masaustu: 80 },
};

const kok = process.argv[2] ?? "dist";
if (!existsSync(join(kok, "index.html"))) { console.error(`${kok}/index.html yok: önce npm run build`); process.exit(2); }
const gez = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? gez(join(d, e.name)) : [join(d, e.name)]));
const dosya = gez(kok), html = readFileSync(join(kok, "index.html"), "utf8");
let kotu = 0;
const satir = (ad, olcu, sinir, birim = "KB") => {
  const b = birim === "KB" ? KB : 1, tamam = olcu <= sinir; if (!tamam) kotu++;
  console.log(`${tamam ? "✓" : "✗"} ${ad.padEnd(46)} ${(olcu / b).toFixed(1).padStart(8)} / ${(sinir / b).toFixed(0)} ${birim}`);
};
const gz = (f) => gzipSync(readFileSync(f)).length;

/** WebP başlığından en × boy (VP8, VP8L, VP8X). */
function webp(f) {
  const b = readFileSync(f), t = b.toString("latin1", 12, 16);
  if (b.toString("latin1", 0, 4) !== "RIFF") return null;
  if (t === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (t === "VP8L") { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

const js = dosya.filter((f) => /\.m?js$/.test(f)), giris = js.filter((f) => html.includes(basename(f)));
satir("giriş JS (gzip)", giris.reduce((a, f) => a + gz(f), 0), BUTCE.girisJsGzip);
for (const f of js.filter((f) => !giris.includes(f))) satir(`tembel JS ${basename(f)} (gzip)`, gz(f), BUTCE.tembelJsGzip);
satir("CSS (gzip)", dosya.filter((f) => f.endsWith(".css")).reduce((a, f) => a + gz(f), 0), BUTCE.cssGzip);

const dizi = new Map();
for (const f of dosya.filter((f) => /\.(webp|avif|png|jpe?g)$/.test(f))) {
  const m = /(dizi-[^/\\]+-(mobil|masaustu))[/\\]/.exec(relative(kok, f) + "");
  if (m) { const d = dizi.get(m[1]) ?? { tur: m[2], f: [] }; d.f.push(f); dizi.set(m[1], d); }
  else if (statSync(f).size > BUTCE.tekGorsel) satir(`görsel ${basename(f)}`, statSync(f).size, BUTCE.tekGorsel);
}
for (const f of dosya.filter((f) => f.endsWith(".glb"))) satir(`model ${basename(f)}`, statSync(f).size, BUTCE.glb);
for (const [ad, { tur, f }] of dizi) {
  const s = BUTCE.dizi[tur];
  satir(`${ad} toplam`, f.reduce((a, x) => a + statSync(x).size, 0), s.bayt);
  satir(`${ad} kare sayısı`, f.length, s.kare, "kare");
  const o = f[0].endsWith(".webp") && webp(f[0]);
  if (o) satir(`${ad} çözülmüş bellek (${o.join("×")}×4×${s.pencere})`, (o[0] * o[1] * 4 * s.pencere) / KB / KB, BUTCE.cozulmusMB[tur], "MB");
  const farkli = new Set(f.filter((x) => x.endsWith(".webp")).map((x) => webp(x)?.join("×")));
  if (farkli.size > 1) { kotu++; console.log(`✗ ${ad}: kareler farklı boyutta (${[...farkli].join(", ")})`); }
}
console.log(kotu ? `\n${kotu} bütçe aşımı` : "\nBütçe içinde");
process.exit(kotu ? 1 : 0);
