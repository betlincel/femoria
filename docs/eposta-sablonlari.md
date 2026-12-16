# Supabase Auth e-posta şablonları (Türkçe, kopyala-yapıştır)

> **Durum:** TASLAK metin. Yayına almadan önce bir kez okuyun; hukuki içerik taşımaz ama marka/ton kararı sizindir.

Bu şablonlar Femoria'nın kendi bildirim e-postalarıyla (`supabase/functions/_shared/mail.ts`) aynı görünümdedir: marka rengi `#6E1E39`, arka plan `#F6EEF1`, sade ve mobil uyumlu. Yalnız **satır içi stil** kullanılır (e-posta istemcileri için; sitenin CSP'si e-postaya uygulanmaz).

## Nereye yapıştırılır?
Supabase Dashboard → **Authentication → Emails → Templates** (menü adı sürüme göre "Email Templates" olabilir). Her şablon için **Subject** ve **Message body (HTML)** alanını doldurun, **Save**'e basın. Dashboard yalnız HTML alanı sunar; "Düz metin" bölümleri, e-posta istemcisi düz metin gösterirse veya özel SMTP/şablon sistemine geçerseniz kullanmanız içindir.

## Önce yapılacaklar
1. **Gönderen adı ve adresi:** Authentication → **SMTP Settings** → Custom SMTP açın (Resend: host `smtp.resend.com`, port `465`, kullanıcı `resend`, parola = Resend API anahtarı). **Sender name = `Femoria`**, sender email = doğrulanmış alan adınızdan (ör. `bildirim@alanadiniz.com`). Bildirim e-postalarındaki `MAIL_FROM` ile **aynı ad ve alan adı** olsun (karışık göndericiler spam sayılır).
2. **Site URL:** Authentication → URL Configuration → Site URL = canlı adres; `{{ .ConfirmationURL }}` bu adrese döner (hash tabanlı yönlendiriciyle çalışması için kod `emailRedirectTo` verir; Redirect URLs listesinde canlı adres bulunmalıdır).
3. **Hız sınırı:** SMTP açılınca Authentication → Rate Limits'ten saatlik e-posta sınırını ihtiyaca göre ayarlayın (varsayılan yerleşik SMTP çok düşüktür; canlıda özel SMTP şarttır).
4. Her şablonu kaydettikten sonra **test kaydıyla** (gerçek bir e-posta adresi) bir kez deneyin; Gmail, Outlook ve iPhone Mail'de bağlantının ve düğmenin çalıştığını görün.

## Kullanılabilir değişkenler
`{{ .ConfirmationURL }}` (tek kullanımlık bağlantı), `{{ .Email }}` (mevcut adres), `{{ .NewEmail }}` (yalnız e-posta değişikliği), `{{ .Token }}` (6 haneli kod), `{{ .SiteURL }}`. Kullanıcı verisini (ör. adı) şablona **koymayın**: dışarıdan gelen metin e-postaya girerse kimlik avı için kullanılabilir.

## Güvenlik notları
- Bağlantıyı yalnızca `{{ .ConfirmationURL }}` ile verin; elle `{{ .SiteURL }}/...?token=` gibi yol kurmayın.
- Şablonda harici görsel/izleme pikseli yok (yalnız metin ve renkli düğme): e-posta açılışı izlenmez, KVKK için sade kalır.
- E-posta içinde şifre, kart, T.C. kimlik no istenmez; metinler bunu zaten söyler.

---

## 1) Kayıt onayı (Confirm signup)

**Subject:** `Femoria hesabınızı onaylayın`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Femoria hesabınızı onaylayın</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Femoria hesabınızı onaylayın</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Femoria'ya hoş geldiniz! Hesabınızı açmayı tamamlamak için e-posta adresinizi onaylayın. Onaydan sonra siparişleriniz ve ödeme hesabınız güvenle bu adrese bağlanır.</td></tr>
<tr><td style="padding-bottom:22px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px">E-postamı onayla</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65575C;padding-bottom:18px">Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></td></tr>
<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Bu bağlantı kısa süre geçerlidir ve tek kullanımlıktır. Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Femoria'ya hoş geldiniz! Hesabınızı açmayı tamamlamak için e-posta adresinizi onaylayın:
{{ .ConfirmationURL }}

Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz.

Femoria · kadın emeğinin mahalle pazarı
```

## 2) Şifre sıfırlama (Reset password)

**Subject:** `Femoria şifrenizi yenileyin`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Şifrenizi yenileyin</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Şifrenizi yenileyin</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Femoria hesabınız için şifre yenileme isteği aldık. Yeni şifre belirlemek için aşağıdaki düğmeye dokunun. Tahmin edilmesi zor, güçlü bir şifre seçin.</td></tr>
<tr><td style="padding-bottom:22px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px">Şifremi yenile</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65575C;padding-bottom:18px">Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></td></tr>
<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Bağlantı tek kullanımlıktır ve kısa süre sonra geçersiz olur. Şifrenizi biz asla e-postayla istemeyiz. Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Femoria hesabınız için şifre yenileme isteği aldık. Yeni şifre belirlemek için:
{{ .ConfirmationURL }}

Bu isteği siz yapmadıysanız bu e-postayı görmezden gelin; şifreniz değişmez.

Femoria · kadın emeğinin mahalle pazarı
```

## 3) E-posta adresi değişikliği (Change email address)

**Subject:** `Femoria e-posta adresinizi onaylayın`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yeni e-posta adresinizi onaylayın</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Yeni e-posta adresinizi onaylayın</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Femoria hesabınızın e-posta adresini <strong>{{ .Email }}</strong> adresinden <strong>{{ .NewEmail }}</strong> adresine değiştirme isteği aldık. Değişikliği onaylamak için düğmeye dokunun.</td></tr>
<tr><td style="padding-bottom:22px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px">Değişikliği onayla</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65575C;padding-bottom:18px">Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></td></tr>
<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Bu değişikliği siz yapmadıysanız şifrenizi hemen yenileyin ve bize yazın. Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Femoria hesabınızın e-posta adresini {{ .Email }} adresinden {{ .NewEmail }} adresine değiştirme isteği aldık. Onaylamak için:
{{ .ConfirmationURL }}

Bu değişikliği siz yapmadıysanız şifrenizi hemen yenileyin.

Femoria · kadın emeğinin mahalle pazarı
```

## 4) Sihirli bağlantı (Magic Link)

**Subject:** `Femoria giriş bağlantınız`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Femoria'ya giriş bağlantınız</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Femoria'ya giriş bağlantınız</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Femoria'ya şifresiz giriş yapmak için aşağıdaki düğmeye dokunun. (Femoria şu an e-posta + şifre ile giriş kullanır; sihirli bağlantı açılırsa bu şablon kullanılır.)</td></tr>
<tr><td style="padding-bottom:22px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px">Giriş yap</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65575C;padding-bottom:18px">Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></td></tr>
<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Bağlantı tek kullanımlıktır ve kısa süre geçerlidir. Başkasıyla paylaşmayın. Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Femoria'ya giriş yapmak için:
{{ .ConfirmationURL }}

Bu isteği siz yapmadıysanız görmezden gelin.

Femoria · kadın emeğinin mahalle pazarı
```

## 5) Davet (Invite user)

**Subject:** `Femoria'ya davet edildiniz`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Femoria'ya davet edildiniz</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Femoria'ya davet edildiniz</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Femoria'ya davet edildiniz. Hesabınızı kabul etmek ve şifrenizi belirlemek için düğmeye dokunun.</td></tr>
<tr><td style="padding-bottom:22px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px">Daveti kabul et</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65575C;padding-bottom:18px">Düğme çalışmazsa şu adresi tarayıcınıza yapıştırın:<br><span style="word-break:break-all">{{ .ConfirmationURL }}</span></td></tr>
<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Femoria'ya davet edildiniz. Hesabınızı kabul etmek için:
{{ .ConfirmationURL }}

Femoria · kadın emeğinin mahalle pazarı
```

## 6) Yeniden doğrulama (Reauthentication)

**Subject:** `Femoria doğrulama kodunuz`

**Message body (HTML):**

```html
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Doğrulama kodunuz</title></head>
<body style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEF1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td style="font-size:20px;line-height:26px;font-weight:bold;padding-bottom:12px">Doğrulama kodunuz</td></tr>
<tr><td style="font-size:16px;line-height:25px;padding-bottom:22px">Merhaba,<br>Güvenlik için işleminizi doğrulayın. Doğrulama kodunuz:<br><span style="display:inline-block;margin-top:10px;font-size:28px;letter-spacing:6px;font-weight:bold;color:#6E1E39">{{ .Token }}</span></td></tr>

<tr><td style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:16px">Kodu kimseyle paylaşmayın; Femoria çalışanları da bu kodu sizden istemez. Bu e-postayı siz istemediyseniz görmezden gelebilirsiniz; hesabınızda bir değişiklik olmaz.</td></tr>
</table>
<div style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı</div>
</td></tr></table></body></html>
```

**Düz metin karşılığı:**

```text
Merhaba,

Doğrulama kodunuz: {{ .Token }}

Kodu kimseyle paylaşmayın.

Femoria · kadın emeğinin mahalle pazarı
```
