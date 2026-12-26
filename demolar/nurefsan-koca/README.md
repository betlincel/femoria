# Nurefşan Koca Beauty: online randevu demosu

Teklif sunumu için hazırlanmış, veritabanı olmadan çalışan demo. Femoria uygulamasından bağımsızdır.

```bash
npm install
npm run dev        # geliştirme
npm run build      # dist/      sunucuya yüklemek için
npm run build:tek  # dist-tek/  tek HTML dosyası, göndermek için
```

## Nerede ne değişir

| Ne | Nerede |
|---|---|
| Telefon, WhatsApp, adres (harita buradan açılır) | `src/config.ts`, `SALON` |
| Çalışma saatleri ve kapalı günler | `src/config.ts`, `HOURS`, `CLOSED_DAYS` |
| Salonun kendi işleri (fotoğraf, paylaşım adresi, süre, fiyat) | `src/config.ts`, `WORKS`; fotoğraflar `src/assets/w-*.webp` |
| Nail art tasarımları, süre, fiyat, hatırlatma | `src/config.ts`, `DESIGNS`, `PREP` |

Tasarımlar, fiyatlar, saatler ve günlerin doluluğu **örnektir**; salonun gerçek bilgisi değildir.

## Veritabanına geçiş

- `src/lib/store.ts`: kullanıcı ve randevu işlemleri. Şu an `localStorage` kullanır.
- `src/lib/availability.ts`, `sampleBusy`: örnek doluluk üretir; gerçek randevu sorgusuyla değişecek.
- `src/components/AuthDialog.tsx`: doğrulama kodu ekranda gösterilir; gerçek sistemde sunucudan SMS gider.

## Görseller

`w-*.webp` dosyaları salonun Instagram hesabındaki kendi fotoğraflarıdır; yayına geçmeden salonun yazılı onayı alınmalıdır. Diğerleri fotoğraf değil, `uretim/` klasöründeki Blender betikleriyle üretilmiş 3B render'lardır; telif sorunu yoktur. Şişme logo yazısı Bagel Fat One (SIL OFL) harflerinden üretilmiştir; `src/assets/nk-puf.woff2` yalnızca "nurefşan koca" harflerini içerir.
