---
name: motion-design
description: Defines how things move on the Nurefşan Koca Beauty site - durations, easing curves, stagger, choreography, micro-interactions, hover and press feedback, interactive nail-art moments, page and section transitions, reduced-motion behaviour. Use when the user mentions "animasyon", "hareket", "geçiş", "hover", "mikro etkileşim", "easing", "yumuşak", "takılıyor gibi", "daha canlı", "dokununca", or when adding or reviewing any CSS transition, keyframe or tween. For scroll-driven work also use scroll-animation.
---

# Hareket tasarımı

Hareket üç işten birini yapar: **ne değişti** (geri bildirim), **nereden geldi** (süreklilik), **buraya bak** (dikkat). Hiçbirini yapmıyorsa ekleme.

## Karar sırası
1. Kullanıcı eylemine yanıt mı? → mikro etkileşim. 100 ms içinde başlar, kısa sürer.
2. Durum mu değişiyor (açıldı, seçildi, taşındı)? → geçiş. Eski ve yeni hâl arasında bağ kurar.
3. Kaydırmaya mı bağlı? → `scroll-animation`.
4. Kendiliğinden mi oynuyor? → sayfada **bir** tane; 5 saniyeyi aşarsa durdurma düğmesi gerekir (WCAG 2.2.2).

## Değerler
CSS'te değişken olarak tanımla; bileşende çıplak sayı yazma. Bunlar öneridir, `styles.css`'e ancak uygulama onayı gelince eklenir.

```css
:root {
  --t-dokun: 120ms;   /* basma, seçim */
  --t-kisa: 220ms;    /* hover, renk, küçük kayma */
  --t-orta: 380ms;    /* panel, kart, liste */
  --t-uzun: 700ms;    /* tam genişlik, sahne içi giriş */
  --out: cubic-bezier(.16, 1, .3, 1);        /* mevcut: giriş, geri bildirim */
  --in: cubic-bezier(.5, 0, .75, 0);         /* çıkış */
  --inout: cubic-bezier(.65, 0, .35, 1);     /* ekranda yer değiştirme */
}
```

- Mesafe ve alan büyüdükçe süre uzar. Çıkış, girişin ~%70'i.
- Doğrusal eğri yalnızca kaydırmaya bağlı ilerleme ve sürekli dönüş için.
- Kademe: öğe başına 40–70 ms, toplam ≤ 400 ms. Beş parmakta merkezden dışa: `Math.abs(i - 2) * 60`.
- Dayanak tablolar (Material, Carbon) ve yay değerleri: [references/degerler.md](references/degerler.md).

## Bu markanın hareketi
**Ağır, akışkan, tek parça.** Krom cıva gibidir: yavaş toplanır, hızlı kopar, titremeden durur.
- Zıplama yok: `bounce` ve `elastic` oyuncak hissi verir. En fazla %3 aşma, yalnızca küçük bir tırnağı bırakınca.
- Öğeler belirmez, **dönüşür**: damla → tırnak, tırnak → seçili gün.
- Işık hareketi biçim hareketinden değerlidir: kromda gradyanı kaydırmak, kutuyu kaydırmaktan iyidir.

## Kalıplar
Çalışan örneklerle on kalıp: [references/mikro-etkilesimler.md](references/mikro-etkilesimler.md). Yeni bir etkileşim yazmadan önce oku. İçinde: krom ışık süpürmesi, basma, işaretçiyi izleyen eğim, renk sürme, eşleşen geçiş (View Transitions), gün seçimi, sürükleme alternatifi.

## Teknik kurallar
- Yalnızca `transform`, `translate`, `rotate`, `scale`, `opacity`; dikkatle `clip-path`, küçük alanda `filter`. Genişlik, yükseklik, `top`, `margin` canlandırma.
- Kodda hover'lar `translate/rotate/scale` özelliklerini kullanır. Aynı öğeye GSAP verme; dış sarmalayıcıya ver.
- `transition: all` yazma. Özellikleri tek tek say.
- Kesilebilir olsun: geçiş ortasında geri dönülünce yerinden devam eder (CSS transition böyledir, keyframe değildir).
- Hareket bilgiyi geciktirmez: metin ve düğme, animasyon bitmeden okunur ve tıklanır.

## Azaltılmış hareket
Kapatmak değil, **yeniden tasarlamak**. Kayma, ölçek, dönme ve kaydırma bağı kalkar; renk ve 150 ms'lik solma kalabilir.

```css
@media (prefers-reduced-motion: reduce) {
  .kart { transition: opacity .15s; }
  .kart:hover { translate: none; }
}
```
`animation-duration: .01ms` hilesini yeni kodda kullanma: son hâli tasarlamadığını gizler.

## Kabul ölçütleri
- [ ] Her hareketin üç işten hangisini yaptığı söylenebiliyor
- [ ] Süre ve eğri değişkenlerden geliyor
- [ ] Hızlıca 5 kez tıkla, gir-çık yap: takılma, sıçrama, birikme yok
- [ ] Klavyeyle aynı geri bildirim (`:focus-visible`) var
- [ ] Dokunmatikte hover'a gizlenmiş bilgi yok
- [ ] Azaltılmış harekette içerik eksiksiz
- [ ] Aynı "alttan belir" efekti bölümden bölüme tekrarlanmıyor
- [ ] 4× yavaş işlemcide 50 ms üstü kare yok (`performance-audit`)
