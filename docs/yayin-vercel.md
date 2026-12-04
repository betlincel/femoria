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
`vercel.json` içinde `X-Robots-Tag: noindex, nofollow` başlığı var; yani bu test yayını Google'da çıkmaz. **Gerçek açılışta bu başlığı silin.**

## Gerçek açılıştan önce
- İşletme bilgileri: `js/config.js` içindeki `LEGAL` (firma, adres, e-posta, vergi no), `SECURITY.md` ve `js/kvkk.js` içindeki iletişim e-postası.
- Avukat ve mali müşavir görüşü (yasal metinler, vergi).
- iyzico canlı anahtarları (`IYZICO_BASE_URL=https://api.iyzipay.com`) ve sandbox anahtarlarının yenilenmesi.
- Kalan maddeler için `docs/guvenlik-kontrol-listesi.md`.
