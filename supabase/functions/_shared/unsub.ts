// E-postadaki "bu tür e-postaları kapat" bağlantısı için imzalı jeton (HMAC-SHA256).
// Yeni bir gizli değer YOKTUR: anahtar, mevcut ZAMANLAYICI_SECRET'tan etiketli (domain-separated) türetilir;
// böylece bu jeton cron kimlik doğrulamasında kullanılan değerin kendisi olarak asla kullanılamaz.
// Jeton: <kullanıcı-uuid>.<kategori>.<son-kullanma(base36, sn)>.<imza(base64url)>  (yalnız URL-güvenli karakterler)
export const PREF_CATEGORIES = ["siparis", "mesaj", "teklif", "fiyat", "oneri"] as const;
export type PrefCategory = typeof PREF_CATEGORIES[number];

const enc = new TextEncoder();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function signingKey(secret: string) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const derived = await crypto.subtle.sign("HMAC", base, enc.encode("femoria/bildirim-tercih/v1"));
  return crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Jeton üretir; secret boşsa null (bağlantı eklenmez). */
export async function makeUnsubToken(secret: string, userId: string, cat: PrefCategory, ttlDays = 120): Promise<string | null> {
  if (!secret || !UUID.test(userId) || !PREF_CATEGORIES.includes(cat)) return null;
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 86400;
  const payload = `${userId}.${cat}.${exp.toString(36)}`;
  const sig = await crypto.subtle.sign("HMAC", await signingKey(secret), enc.encode(payload));
  return `${payload}.${b64u(sig)}`;
}

/** Geçerliyse { userId, cat }; imza/süre/biçim hatasında null (neden ayrıştırılmaz: numaralandırma yok). */
export async function verifyUnsubToken(secret: string, token: string): Promise<{ userId: string; cat: PrefCategory } | null> {
  try {
    if (!secret || typeof token !== "string" || token.length > 200) return null;
    const parts = token.split(".");
    if (parts.length !== 4) return null;
    const [userId, cat, expB36, sig] = parts;
    if (!UUID.test(userId) || !PREF_CATEGORIES.includes(cat as PrefCategory)) return null;
    const exp = parseInt(expB36, 36);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
    const ok = await crypto.subtle.verify("HMAC", await signingKey(secret), unb64u(sig), enc.encode(`${userId}.${cat}.${expB36}`));
    return ok ? { userId, cat: cat as PrefCategory } : null;
  } catch { return null; }
}
