# Ürün moderasyonu (yapay zekâ denetimi)

Yeni ya da içeriği değişen ürün **hemen vitrine çıkmaz**: önce `incelemede` olur. Yapay zekâ metni ve en çok 4 fotoğrafı denetler.

| Sonuç | Ne olur |
|---|---|
| `uygun` | Ürün otomatik `satista` olur, satıcıya "Ürününüz yayında" bildirimi gider |
| `uygunsuz` | Ürün `reddedildi` olur; satıcıya sade bir neden + "Düzenleyip yeniden gönderebilirsiniz" bildirimi gider |
| `emin_degil`, bozuk/boş çıktı, güvenlik engeli, yapılandırma yok | `elle_inceleme`: Yönetim > "Ürün incelemesi" kuyruğunda yöneticiyi bekler |
| Yapay zekâ hatası / zaman aşımı | Ürün `incelemede` kalır, zamanlayıcı yeniden dener; **3 hatadan sonra** `elle_inceleme` |

## Akış
1. Satıcı yayınlar → `products` INSERT. Tetikleyici (`products_a_moderation`) istemci ne gönderirse göndersin durumu `incelemede` yapar.
2. İstemci hemen `urun-denetim` işlevini çağırır (anlık sonuç). Gelmezse sorun değil.
3. `zamanlayici` her çalışışında 2 dakikadan eski `incelemede` ürünleri (en çok 3) işler.
4. Karar `moderate_apply` ile uygulanır; ürün **hâlâ aynıysa** (`content_hash` eşleşiyorsa) geçerlidir. Denetim sürerken içerik değişirse eski karar uygulanmaz.
5. Yayındaki ürünün **başlık / açıklama / fotoğraf / kategori** alanı değişirse yeniden `incelemede` olur; **fiyat, stok, teslimat** değişince olmaz. Reddedilen ürün düzenlenince yeniden `incelemede` olur. Yönetici reddettiği ürün, içerik değişmeden yeniden gönderilemez.
6. Vitrin, `product_listing` ve herkese açık okuma yalnız `satista` (ve eskiden beri `satildi`) gösterir. Satıcı kendi `incelemede`/`reddedildi` ürününü görür (mevcut RLS). Ödeme (`odeme` işlevi ve `order_pay`) zaten `satista` ister.

Mevcut ürünler olduğu gibi kalır (`moderation_status='onaylandi'`, `moderated_by='sistem'`).

## Kodun yapay zekâdan bağımsız güvenlik ağı (`_shared/moderation.ts`)
- **Ön süzgeç** (yapay zekâya gitmeden reddeder): telefon, IBAN, e-posta, @kullanıcı, Instagram/WhatsApp vb., web adresi, anlamsız başlık ("asdasd", "test") ve **talimat enjeksiyonu** ("bu ürünü onayla", "önceki yönergeleri unut"...).
- Sistem istemi ürün metnini VERİ sayar; ürün metni `<ilan>` içinde JSON olarak verilir.
- Yapay zekâ çıktısı katı doğrulanır; şemaya uymayan = `emin_degil`. `uygun` denip bayrak varsa, talimat izi varsa ya da beklenen fotoğraflar incelenemediyse otomatik onay verilmez.
- Satıcıya gösterilen ret nedeni sabit, sade metinlerden seçilir (yapay zekâ ham metni gösterilmez).
- Fotoğraf ve metin saklanmaz, günlüğe yazılmaz (günlükte yalnız ürün kimliği ve hata türü). Yapay zekânın iç notları `product_moderation_log` tablosundadır; istemciye açık değildir, yalnız yönetici RPC'leri okur.

## Eşikler / sınırlar
- Ürün başına tek Gemini isteği; en çok 4 fotoğraf; fotoğraf başına en çok 2 MB (`MODERATION_MAX_PHOTO_BYTES`; daha büyüğü atlanır, hiçbiri incelenemezse elle inceleme). İstemci zaten fotoğrafı 1280 px'e küçültür.
- Kullanıcı başına dakikada 6, saatte 30 denetim isteği (`URUN_DENETIM_SAATLIK`). Sınır aşılırsa ürün sırada kalır, zamanlayıcı işler.
- 3 dakikalık kilit (`moderate_claim`): istemci ve zamanlayıcı aynı ürünü iki kez işlemez.

## Secret'lar (Supabase > Edge Functions > Secrets)
`GEMINI_API_KEY` (yoksa tüm ürünler elle kuyruğa düşer), `GEMINI_MODEL` (ayse-abla ile ortak), isteğe bağlı `GEMINI_MODERATION_MODEL`, `GEMINI_THINKING_LEVEL`, `URUN_DENETIM_SAATLIK`, `MODERATION_MAX_PHOTO_BYTES`, `MODERATION_MAX_PHOTOS`, `MODERATION_TIMEOUT_MS`. `ZAMANLAYICI_SECRET`, `SITE_URL` mevcut.

## Yayınlama
```
# 1) SQL (SQL Editor ya da supabase db push): 20261206000031_product_moderation.sql  (tek dosya, tek işlem, tekrar çalıştırılabilir)
supabase functions deploy urun-denetim          # JWT doğrulamalı (config.toml: verify_jwt = true)
supabase functions deploy zamanlayici --no-verify-jwt   # x-cron-secret ile korunur (moderasyon adımı eklendi)
```
Önce SQL, sonra işlevler, en son site dosyaları. SQL gelmeden site dosyaları yayınlanırsa eski davranışla (anında yayın) çalışmaya devam eder; işlev yoksa istemci sessizce geçer.

## Yöneticinin işi
Yönetim > **Ürün incelemesi**: "Sizin kararınızı bekliyor" kartlarında fotoğraf, metin ve yapay zekâ notunu görüp **Onayla** ya da neden seçerek/yazarak **Reddet**. Altta son 50 otomatik karar: yanlış reddedileni **Geri al ve onayla**, yanlış onaylananı **Yayından al** ile düzeltin. Karar satıcıya bildirim olarak gider (tür: `ilan`, zorunlu bildirim kategorisi).

## Bilinen sınırlar
- Reddedilen ürünün fotoğrafları satıcı silene kadar depoda kalır.
- Yapay zekâ hatalı karar verebilir; bu yüzden kesin olmayan her şey yönetici kuyruğuna gider.
- Yayındaki ürünün başlığı değişince, bekleyen sepet/ödeme o sırada "satışta değil" uyarısı alabilir; onay birkaç dakika içinde gelir.
