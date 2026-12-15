// Eski css/styles.css içinde artık hiçbir yerde kullanılmayan sınıf kurallarını ayıklar.
// Kullanım: node scripts/prune-css.mjs [--write]   (yazmadan çalıştırılırsa yalnız rapor verir)
// Güvenli kural: bir seçici, js/ ve index.html içinde HİÇ geçmeyen bir sınıf içeriyorsa asla eşleşmez; o seçici silinir.
// :not()/:is()/:where()/:has() içeren seçicilere dokunulmaz. @keyframes / @font-face korunur.
import fs from "node:fs";
const write = process.argv.includes("--write");
const css = fs.readFileSync("css/styles.css", "utf8");
let src = fs.readFileSync("index.html", "utf8");
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = `${d}/${f}`; if (fs.statSync(p).isDirectory()) { if (!p.includes("vendor")) walk(p); } else if (p.endsWith(".js")) src += "\n" + fs.readFileSync(p, "utf8"); } })("js");
const used = (c) => src.includes(c);

// Yorumları sakla (yer imi olarak), süslü parantez dengesine göre kuralları ayır
function parse(text) {
  const out = []; let i = 0;
  while (i < text.length) {
    const ws = text.slice(i).match(/^\s*/)[0]; i += ws.length; if (i >= text.length) break;
    if (text.startsWith("/*", i)) { const e = text.indexOf("*/", i) + 2; out.push({ kind: "comment", text: text.slice(i, e) }); i = e; continue; }
    let j = i; while (j < text.length && text[j] !== "{" && text[j] !== ";") j++;
    if (text[j] === ";") { out.push({ kind: "stmt", text: text.slice(i, j + 1) }); i = j + 1; continue; }
    const head = text.slice(i, j); let depth = 1, k = j + 1;
    while (k < text.length && depth) { if (text[k] === "{") depth++; else if (text[k] === "}") depth--; k++; }
    out.push({ kind: "rule", head, body: text.slice(j + 1, k - 1) }); i = k;
  }
  return out;
}
let removed = 0, trimmed = 0;
function selectorDead(sel) {
  if (/:(not|is|where|has)\(/.test(sel)) return false;
  return [...sel.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].some((m) => !used(m[1]));
}
function emit(nodes) {
  return nodes.map((n) => {
    if (n.kind !== "rule") return n.text;
    const head = n.head.trim();
    if (/^@(keyframes|font-face|-webkit-keyframes)/.test(head)) return `${head}{${n.body}}`;
    if (head.startsWith("@")) { const inner = emit(parse(n.body)); return inner.trim() ? `${head}{\n${inner}\n}` : ""; }
    const sels = head.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);
    const keep = sels.filter((s) => !selectorDead(s));
    if (!keep.length) { removed++; return ""; }
    if (keep.length < sels.length) trimmed++;
    return `${keep.join(",\n")}{${n.body}}`;
  }).filter((s) => s !== "").join("\n");
}
const result = emit(parse(css)) + "\n";
console.log(`silinen kural: ${removed}, kısaltılan seçici listesi: ${trimmed}, ${css.length} → ${result.length} bayt`);
if (write) fs.writeFileSync("css/styles.css", result);
