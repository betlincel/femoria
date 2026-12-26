---
name: scroll-animation
description: Implements scroll-driven motion on the Nurefşan Koca Beauty site with GSAP 3.15, ScrollTrigger and useGSAP in React 19, or with position sticky and CSS scroll-driven animations. Covers scrub, pin versus sticky, start and end positions, refresh order, cleanup on route change, mobile address bar, reduced motion and debugging. Use when the user mentions "kaydırma", "scroll", "ScrollTrigger", "GSAP", "parallax", "pin", "scrub", "kaydırdıkça", "atlıyor", "yanlış yerde başlıyor", or when writing or fixing any scroll-linked effect.
---

# Kaydırma animasyonu

**Önce denetle:** `package.json` içinde `gsap` var mı? Yoksa kurma; CLAUDE.md "Bekleyen onaylar" bölümüne bak, kullanıcıya sor. Kod ve plan yine de yazılabilir.

## Hangi araç
| İhtiyaç | Araç |
|---|---|
| Görününce bir kez belirme | `IntersectionObserver` + CSS sınıfı. GSAP gerekmez |
| Tek öğe, kaydırmaya bağlı, süs | CSS `animation-timeline: view()`, `@supports` içinde |
| Birkaç öğe, zamanlanmış sahne, kare dizisi | GSAP zaman çizelgesi + ScrollTrigger `scrub` |
| Sahne ekranda kalsın | `position: sticky`. `pin` yalnızca sticky olamıyorsa |
| Kaydırma hissini yumuşatma (Lenis, ScrollSmoother) | Kullanma |

Kaydırma **hızı ve yönü** kullanıcınındır. Bağladığın şey görüntüdür, sayfanın kendisi değil.

## Kurulum kalıbı
Tam örnek: [assets/SinematikSahne.tsx](assets/SinematikSahne.tsx). GSAP 3.15.1, React 19 StrictMode, telefon ve masaüstü boyutunda sınandı. Uyarlamadan önce oku.

Vazgeçilmezler:
1. Yükseklik CSS'te: `.sahne { height: 260svh }`, içinde `position: sticky; top: 0; height: 100svh`.
2. `useGSAP(() => …, { scope })` ve içinde `gsap.matchMedia()`; `return () => mm.revert()`.
3. Canvas, observer, dinleyici gibi GSAP dışı kaynaklar `mm.add` dönüşünde kapatılır.
4. Kaydırmaya bağlı ana tween `ease: "none"`; tek tek öğeler kendi eğrisini alabilir.
5. Olay işleyicisinde tween gerekiyorsa `contextSafe()` ile sar.

API ayrıntıları, varsayılanlar, yenileme sırası: [references/gsap.md](references/gsap.md). CSS kaydırma animasyonu ve sticky tuzakları: [references/css-kaydirma.md](references/css-kaydirma.md).

## Bu depoya özgü çakışmalar
| Çakışma | Sonuç | Çözüm |
|---|---|---|
| `html { scroll-behavior: smooth }` | ScrollTrigger yenilemede ve `snap`'te bozulur | Kuralı kaldır, `scrollToId` içinde `behavior: "smooth"` ver (Aşama 1) |
| `.hero { overflow: hidden }` | İçindeki `sticky` yapışmaz | `overflow: clip` |
| Hover'larda ayrı `scale/translate` | GSAP satır içi `none` yazar, hover ölür | GSAP dış sarmalayıcıya |
| `#/hesabim` ana sayfayı söker | Sızan tetikleyici | `useGSAP` temizliği; `ScrollTrigger.getAll().length === 0` ile kanıtla |
| "Randevu al" sahnenin üstünden atlar | Ara kareler çözülmeye çalışılır | Kare dizisi yalnızca hedef çevresini çözer |
| Sahne, `#randevu`'nun üstünde | Yükseklik değişirse hedef kayar | Yükseklik yalnızca CSS'te; pin kullanma |

## Süre ve aralık
- Bir fikir 1,5–3 ekran boyu. 260svh = 1,6 ekran gerçek hareket (100svh'si sahnenin kendisi).
- `scrub: true` telefonda (parmağa birebir), `0.4–0.8` masaüstünde (tekerlek basamaklarını yumuşatır).
- Sahne ortasında metin 0,15–0,2 ilerlemede girer, **en az** 0,25 durur.
- Son %10'da hareket durur: kullanıcı bittiğini anlar.

## Hata ayıklama
1. `markers: true` ekle (sonra kaldır).
2. Başlangıç yanlış → üstte sonradan boyu değişen ne var? Yazı tipi, görsel, tembel bölüm. `document.fonts.ready.then(() => ScrollTrigger.refresh())`.
3. Titreme → CSS `transition` ile GSAP aynı özelliği yazıyor.
4. İki kez çalışıyor → StrictMode'da temizlik eksik.
5. Telefonda sıçrama → `vh` yerine `svh`.
6. Hiç çalışmıyor → üst öğelerde `overflow: hidden/auto`; ya da `registerPlugin` yok.

## Kabul ölçütleri
- [ ] İleri, geri, hızlı savurma, ortadayken yenileme: hepsinde doğru kare
- [ ] "Randevu al" sahnenin her noktasından `#randevu`'ya tek seferde, doğru yere gider
- [ ] `#/hesabim`'a gidip dönünce tetikleyici sayısı aynı
- [ ] Azaltılmış harekette sahne normal yükseklikte, içerik tam
- [ ] Klavye ile (Boşluk, Page Down, Tab) geçilebilir, odak gizli öğeye düşmez
- [ ] CLS < 0,01
- [ ] `markers` kodda yok

Sonra: `performance-audit`. Tasarım kararı gerekiyorsa: `motion-design`. Kare dizisi veya 3B: `cinematic-web`.
