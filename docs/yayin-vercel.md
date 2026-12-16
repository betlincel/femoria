# Siteyi Vercel'de yayınlama (test yayını)

Site, derleme gerektirmeyen statik bir sitedir (`css/app.css` depoda hazır). Aşağıdaki adımlar bir kez yapılır; sonra `main` dalına her birleştirme siteyi kendiliğinden günceller.

## 1. Vercel'e bağlayın
1. https://vercel.com adresinde GitHub hesabınızla giriş yapın.
2. **Add New → Project** → `betlincel/femoria` deposunu seçin → **Import**.
3. Ayarlar:
   - **Framework Preset:** Other
   - **Build Command:** boş bırakın (Override'ı kapalı tutun)
   - **Install Command:** boş bırakın
   - **Output Directory:** boş bırakın (depo kökü yayınlanır)
   - **Production Branch:** `main`
4. **Deploy**'a basın. Birkaç dakikada `https://femoria-xxxx.vercel.app` gibi bir adres verir.

## 2. Adresi Supabase'e tanıtın
1. Supabase → Authentication → URL Configuration:
   - **Site URL:** Vercel adresiniz (örn. `https://femoria-xxxx.vercel.app`)
   - **Redirect URLs:** aynı adresi ekleyin; `localhost` kalabilir (yerelde çalışmaya devam etmek için) ya da canlıya geçerken silin.
2. Terminalde (PowerShell, proje klasöründe) adresi fonksiyonlara tanıtın:
```
npx supabase secrets set SITE_URL=https://femoria-xxxx.vercel.app --remote=hxikkkdimeykmwzhrvjt
```
   Gizli değer sonradan güncellenince fonksiyonları yeniden yayınlamanız gerekmez.

## 3. Deneyin
Yayındaki adreste: kayıt/giriş, ürün ekleme, sohbet, sepet → iyzico (sandbox) ödeme → siparişlerim. Ödeme sonrası dönüşün yayındaki adrese geldiğini kontrol edin.

## 4. Arama motorlarından gizli
`vercel.json` içinde `X-Robots-Tag: noindex, nofollow` başlığı var; yani bu test yayını Google'da çıkmaz. **Gerçek açılışta (avukat onayı ve checklist sonrası) bu başlığı silin** (kontrol listesi §10). `_headers`/`serve.json` aynı başlığı taşımaz; yalnız `vercel.json` kullanılır.

## Gerçek açılıştan önce
**Tam ve sıralı liste: [canliya-gecis-kontrol-listesi.md](canliya-gecis-kontrol-listesi.md)** (şirket/vergi, iyzico canlı, alan adı, Resend, Supabase ayarları, yedek, avukat, test matrisi, ilk gün, geri alma). Risk özeti: [lansman-risk-tablosu.md](lansman-risk-tablosu.md). Kısaca:
- İşletme bilgileri tek yerde: `js/config.js` içindeki `LEGAL` (unvan, adres, vergi/MERSİS, telefon, destek/KVKK/güvenlik e-postası). Doldurunca yasal sayfalar, KVKK metni ve destek sayfası kendiliğinden güncellenir. `SECURITY.md` içindeki e-posta ise statik metindir, elle değiştirin.
- Avukat ve mali müşavir görüşü (yasal metinler, vergi): [yasal-metinler-taslak-notu.md](yasal-metinler-taslak-notu.md).
- iyzico canlı anahtarları ve `IYZICO_BASE_URL=https://api.iyzipay.com` (kodda gömülü sandbox adresi yoktur; yalnız ortam değişkeni tanımsızsa varsayılan sandbox'tır).
- Ortam adı otomatik: `localhost`, `*.vercel.app` = test; kendi alan adınız = canlı. Bakım ekranı gerekirse `js/config.js → MAINTENANCE.on = true`.
- Kalan maddeler için `docs/guvenlik-kontrol-listesi.md`.
