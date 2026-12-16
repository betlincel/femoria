// E-posta gönderimi (Resend). Anahtar yoksa gönderim yapılmaz; bildirimler kuyrukta bekler.
//   supabase secrets set RESEND_API_KEY=re_... MAIL_FROM="Femoria <bildirim@alanadiniz.com>"
//   İsteğe bağlı: MAIL_LEGAL_FOOTER="Şirket unvanı · Adres · destek@alanadiniz.com" (alt bilgide gönderen kimliği; ticari iletide önerilir)
// Gönderen adı HER ZAMAN "Femoria" olmalı (Supabase Auth SMTP "Sender name" ile aynı; bkz. docs/eposta-sablonlari.md).
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "Femoria <onboarding@resend.dev>";
const LEGAL_FOOTER = Deno.env.get("MAIL_LEGAL_FOOTER") ?? "";
export const mailConfigured = () => !!RESEND_API_KEY;
// Resend'in ortak test adresi yalnız hesap sahibine gönderebilir; canlıda doğrulanmış kendi alan adınız gerekir.
if (RESEND_API_KEY && /onboarding@resend\.dev/i.test(MAIL_FROM)) {
  console.warn("[mail] UYARI: MAIL_FROM tanımlı değil (onboarding@resend.dev). Canlıda doğrulanmış alan adından MAIL_FROM ayarlayın.");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : null);

export type MailAction = { label: string; url: string };
export type MailOpts = {
  /** Ana düğme: "Femoria'da gör" (url parametresi); ek düğmeler (ör. hoş geldin) bu listeden */
  actions?: MailAction[];
  /** "Bildirim tercihleri" bağlantısı (Ayarlar) */
  prefsUrl?: string | null;
  /** Tek tıkla "bu tür e-postaları kapat" bağlantısı (imzalı jeton); zorunlu e-postalarda verilmez */
  unsubUrl?: string | null;
  /** Kullanıcı kapatamaz: sipariş/ödeme/güvenlik */
  mandatory?: boolean;
  /** Ticari ileti (öneri bülteni): altbilgide tanıtım iletisi ibaresi */
  commercial?: boolean;
};

/**
 * Femoria görünümünde sade, mobil uyumlu e-posta. Satır içi stiller e-posta istemcileri içindir
 * (sitenin CSP'sine tabi değil); koyu mod <style> ile desteklenir, desteklemeyen istemcide açık görünüm kalır.
 * Tüm metin kaçışlanır (XSS); bağlantılar yalnız http(s).
 */
export function mailHtml(subject: string, body: string, urlIn: string | null, opts: MailOpts = {}) {
  const url = safeUrl(urlIn);
  const actions = (opts.actions ?? []).map((a) => ({ label: a.label, url: safeUrl(a.url) })).filter((a): a is MailAction => !!a.url);
  const buttons: MailAction[] = actions.length ? actions : url ? [{ label: "Femoria'da gör", url }] : [];
  const prefs = safeUrl(opts.prefsUrl);
  const unsub = opts.mandatory ? null : safeUrl(opts.unsubUrl);
  const bodyHtml = esc(body).replace(/\r?\n/g, "<br>");
  const why = opts.mandatory
    ? "Bu e-posta siparişiniz ve hesabınızın güvenliği için gönderilir; bu nedenle kapatılamaz."
    : opts.commercial
      ? "Bu bir tanıtım iletisidir; yalnızca açık onayınızla gönderilir. Dilediğiniz zaman tek tıkla durdurabilirsiniz."
      : "Bu e-postayı Femoria hesabınızdaki bir hareket nedeniyle aldınız.";
  const linkStyle = "color:#6E1E39;text-decoration:underline";
  const footLinks = [
    prefs ? `<a class="lnk" href="${esc(prefs)}" style="${linkStyle}">Bildirim tercihleri</a>` : "",
    unsub ? `<a class="lnk" href="${esc(unsub)}" style="${linkStyle}">Bu tür e-postaları kapat</a>` : "",
  ].filter(Boolean).join(" &nbsp;·&nbsp; ");
  const btn = (a: MailAction, i: number) => i === 0
    ? `<a class="btn" href="${esc(a.url)}" style="display:inline-block;background:#6E1E39;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:14px 28px;border-radius:999px;margin:0 8px 10px 0">${esc(a.label)}</a>`
    : `<a class="btn2" href="${esc(a.url)}" style="display:inline-block;background:#FFFFFF;color:#6E1E39;text-decoration:none;font-weight:bold;font-size:16px;line-height:20px;padding:12px 26px;border:2px solid #6E1E39;border-radius:999px;margin:0 8px 10px 0">${esc(a.label)}</a>`;
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(subject)}</title>
<style>
@media (prefers-color-scheme: dark){
  .bg{background:#171114 !important}.card{background:#221A1E !important;border-color:#3A2D33 !important}
  .tx{color:#F2E9EC !important}.mut{color:#BDAAB1 !important}.brand{color:#E7A8BF !important}
  .btn{background:#E7A8BF !important;color:#3A0F20 !important}.btn2{background:transparent !important;color:#E7A8BF !important;border-color:#E7A8BF !important}
  .lnk{color:#E7A8BF !important}.rule{border-color:#3A2D33 !important}
}
@media only screen and (max-width:480px){.card{padding:22px 18px !important}.wrap{padding:12px 8px !important}}
</style></head>
<body class="bg" style="margin:0;padding:0;background:#F6EEF1;font-family:Arial,Helvetica,sans-serif;color:#23191D;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(body.slice(0, 120))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:#F6EEF1"><tr><td align="center" class="wrap" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:#FFFFFF;border:1px solid #EAE3E6;border-radius:18px;padding:30px 28px">
<tr><td class="brand" style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;font-weight:bold;letter-spacing:-0.5px;color:#6E1E39;padding-bottom:18px">femoria</td></tr>
<tr><td class="tx" style="font-size:20px;line-height:26px;font-weight:bold;color:#23191D;padding-bottom:12px">${esc(subject)}</td></tr>
<tr><td class="tx" style="font-size:16px;line-height:25px;color:#23191D;padding-bottom:24px">${bodyHtml}</td></tr>
${buttons.length ? `<tr><td style="padding-bottom:6px">${buttons.map(btn).join("")}</td></tr>` : ""}
<tr><td class="rule mut" style="border-top:1px solid #EAE3E6;font-size:13px;line-height:20px;color:#65575C;padding-top:18px">
${esc(why)}${footLinks ? `<br><span style="display:inline-block;padding-top:6px">${footLinks}</span>` : ""}
</td></tr>
</table>
<div class="mut" style="max-width:560px;font-size:12px;line-height:18px;color:#65575C;padding:14px 8px 0;text-align:center">Femoria · kadın emeğinin mahalle pazarı${LEGAL_FOOTER ? `<br>${esc(LEGAL_FOOTER)}` : ""}</div>
</td></tr></table></body></html>`;
}

export async function sendMail(to: string, subjectRaw: string, body: string, urlRaw: string | null, opts: MailOpts = {}) {
  // Başlık/CRLF enjeksiyonu ve şemasız (javascript:) bağlantı engeli
  const subject = String(subjectRaw).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200);
  const url = safeUrl(urlRaw);
  if (!/^[^\s<>@,;"]+@[^\s<>@,;"]+$/.test(to)) throw new Error("Geçersiz alıcı adresi");
  const unsub = opts.mandatory ? null : safeUrl(opts.unsubUrl);
  const prefs = safeUrl(opts.prefsUrl);
  const textLinks = [
    ...(opts.actions?.length ? opts.actions.map((a) => `${a.label}: ${a.url}`) : url ? [`Femoria'da gör: ${url}`] : []),
    ...(prefs ? [`Bildirim tercihleri: ${prefs}`] : []),
    ...(unsub ? [`Bu tür e-postaları kapat: ${unsub}`] : []),
  ].join("\n");
  // List-Unsubscribe: bağlantıda satır sonu/açı parantezi olamaz (başlık enjeksiyonu)
  const headers: Record<string, string> = {};
  if (unsub && !/[\r\n<>]/.test(unsub)) {
    headers["List-Unsubscribe"] = `<${unsub}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      from: MAIL_FROM, to: [to], subject,
      html: mailHtml(subject, body, url, opts),
      text: `${body}${textLinks ? `\n\n${textLinks}` : ""}`,
      ...(Object.keys(headers).length ? { headers } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
