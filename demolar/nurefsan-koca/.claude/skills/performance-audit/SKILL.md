---
name: performance-audit
description: Measures and enforces performance, memory, mobile and accessibility limits for the Nurefşan Koca Beauty site - bundle and image-sequence budget script, lab measurement of LCP, CLS, TBT and scroll smoothness, canvas and WebGL memory leaks, real phone checklist, pre-release gate. Use when the user mentions "performans", "yavaş", "takılıyor", "kasıyor", "telefonda", "hız", "Lighthouse", "Core Web Vitals", "bellek", "yayına hazır mı", or after any change that adds animation, images, 3D or a dependency.
---

# Performans denetimi

**Ölç, sonra konuş.** "Hızlı olmalı" bulgu değildir. Sayı, cihaz ve tekrar sayısı yaz.

## Hızlı denetim (her değişiklikten sonra)
```bash
npm run build
```
```bash
node .claude/skills/performance-audit/scripts/butce.mjs dist
```
```bash
node .claude/skills/performance-audit/scripts/olc.cjs dist 3
```
- `butce.mjs`: gzip JS ve CSS, görsel, GLB, kare dizisi toplamı, sayısı, boyutu ve **çözülmüş bellek**. Aşım varsa çıkış kodu 1.
- `olc.cjs`: telefon taklidi ve masaüstü; LCP öğesi, CLS, TBT, tek tık, kaydırma kareleri. Üç tekrar ≈ 50 sn. Playwright ister.
- Ölçümden **önceki** ve sonraki değeri yan yana yaz. Tek ölçüme güvenme; ±%15 oynama olağandır.

Sınırların yeri: CLAUDE.md "Performans bütçesi". Aşımı sınırı yükselterek çözme; kullanıcıya sor.

## Aşılırsa
| Belirti | İlk bakılacak |
|---|---|
| LCP yüksek | Öğe hangisi? `lazy` mi, saydam mı başlıyor, JS'le mi geliyor? `fetchpriority="high"` |
| CLS | Boyutsuz görsel, sonradan gelen bölüm, pin boşluğu |
| TBT / INP | Uzun iş: `onUpdate` içinde düzen okuma, React durumu, eşzamanlı çözme |
| Kaydırma takılıyor | Çözülen kare boyutu, `filter`, `mix-blend-mode`, büyük gölge |
| Giriş JS | Three.js veya GSAP giriş paketine sızmış: `import()` |
| Bellek artıyor | `close()`, `dispose()`, dinleyici |

Neden ve çözüm ayrıntısı, bellek sızıntısı sınaması, eşik tablosu: [references/teshis.md](references/teshis.md).
Gerçek telefon ve yayın öncesi tam liste: [references/yayin-oncesi.md](references/yayin-oncesi.md). "Yayına hazır mı" sorusunda **tamamını** uygula.

## Laboratuvarın söyleyemedikleri
- Gerçek telefon ısınması, pil, bellek yüzünden sekmenin kapanması, Safari. Taklit yalnızca Chromium'dur.
- INP saha ölçüsüdür; `olc.cjs` tek tıklamayı ölçer.
- Ekran kartsız sunucuda WebGL hızı.

Bunlar ölçülmediyse raporda "gerçek telefonda ölçülmedi" yaz. Varsayımla "akıcı" deme.

## Rapor biçimi
```markdown
| Ölçü | Önce | Sonra | Sınır | |
|---|---|---|---|---|
| LCP telefon | 1,86 sn | … | 2,5 sn | ✓ |
```
Altına: LCP öğesi, en büyük üç dosya, ölçülmeyenler, önerilen **tek** sonraki adım.
