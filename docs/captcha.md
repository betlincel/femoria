# Bot koruması (CAPTCHA) — Cloudflare Turnstile

Kayıt, giriş ve "şifremi unuttum" formlarına görünmez/kolay doğrulama eklenir. Ücretsizdir, şirket gerekmez.
`js/config.js` içindeki `CAPTCHA.siteKey` boşsa hiçbir şey değişmez (CAPTCHA kapalı).

## Kurulum (SIRA ÖNEMLİ)
1. https://dash.cloudflare.com → Turnstile → "Add widget". Alan adları: `femoriacom.vercel.app` (ve canlı alan adınız, localhost isterseniz ekleyin). Mod: Managed.
2. **Site key** (genel) ve **Secret key** (gizli) çıkar.
3. Site key'i bana yazın ya da `js/config.js` → `CAPTCHA.siteKey` alanına koyup yayınlayın. **Secret key'i sohbete yazmayın.**
4. Vercel'de yayınlandıktan SONRA: Supabase → Authentication → Attack Protection → "Enable CAPTCHA protection" → Provider: Cloudflare Turnstile → Secret key'i yapıştırın → Save.
   (Tersi sırayla yaparsanız site anahtarı yokken kayıt/giriş "captcha verification process failed" ile kilitlenir.)
5. Dene: kayıt, giriş, şifremi unuttum. Her birinde kutucuk görünmeli.

## Geri alma
Supabase'de CAPTCHA'yı kapatın (siteKey dolu kalabilir, zararsız).

## Notlar
- CSP'ye `challenges.cloudflare.com` (script, frame, connect) eklendi (vercel.json, _headers, serve.json).
- Jeton tek kullanımlıktır; hata sonrası widget otomatik yenilenir.
- Test anahtarı (her zaman geçer): `1x00000000000000000000AA`.
