// Web Push (RFC 8030 + VAPID RFC 8292 + aes128gcm şifreleme RFC 8188/8291), yalnız Web Crypto ile.
// Neden kendi uygulama: npm:web-push Node'un https/crypto modüllerine bağlıdır; Edge Runtime'da uyum riski var.
// Bu dosya dış bağımlılık içermez; webpush.test.ts şifrelemeyi alıcı tarafıyla doğrular.
//
// Gizli değerler (secret): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (web-push'un "generate-vapid-keys" çıktısı: base64url),
// VAPID_SUBJECT (mailto:... ya da https://site adresi). Burada hiçbir değer yazılı değildir.

const enc = new TextEncoder();

export function b64uEncode(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64uDecode(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type Vapid = { publicKey: string; privateKey: string; subject: string };

/** VAPID anahtarları tanımlı ve biçimi doğru mu (65 baytlık açık anahtar, 32 baytlık gizli anahtar)? */
export function vapidFromEnv(get: (k: string) => string | undefined): Vapid | null {
  const publicKey = (get("VAPID_PUBLIC_KEY") ?? "").trim();
  const privateKey = (get("VAPID_PRIVATE_KEY") ?? "").trim();
  const subject = (get("VAPID_SUBJECT") ?? "").trim();
  if (!publicKey || !privateKey || !/^(mailto:|https:\/\/)/.test(subject)) return null;
  try {
    if (b64uDecode(publicKey).length !== 65 || b64uDecode(privateKey).length !== 32) return null;
  } catch { return null; }
  return { publicKey, privateKey, subject };
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function signingKey(v: Vapid): Promise<CryptoKey> {
  const id = v.publicKey + ":" + v.privateKey.slice(0, 6);
  let k = keyCache.get(id);
  if (!k) {
    const pub = b64uDecode(v.publicKey);
    k = crypto.subtle.importKey("jwk", {
      kty: "EC", crv: "P-256", ext: true,
      x: b64uEncode(pub.subarray(1, 33)), y: b64uEncode(pub.subarray(33, 65)), d: v.privateKey,
    }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    keyCache.set(id, k);
  }
  return k;
}

/** Authorization başlığı: "vapid t=<JWT>, k=<açık anahtar>" (JWT ES256, 12 saat geçerli) */
export async function vapidAuthorization(endpoint: string, v: Vapid, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64uEncode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: v.subject })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(v), enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64uEncode(sig)}, k=${v.publicKey}`;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, key, bytes * 8));
}

/** aes128gcm gövdesi (RFC 8291): tek kayıt, başlıkta salt + kayıt boyutu + gönderen açık anahtarı. */
export async function encryptPayload(payload: Uint8Array, p256dh: string, auth: string): Promise<Uint8Array> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  return encryptWith(payload, p256dh, auth, pair, crypto.getRandomValues(new Uint8Array(16)));
}

/** Anahtar çifti ve salt dışarıdan verilir (yalnız RFC 8291 test vektörü için; üretimde encryptPayload kullanılır). */
export async function encryptWith(payload: Uint8Array, p256dh: string, auth: string, pair: CryptoKeyPair, salt: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64uDecode(p256dh);
  const authSecret = b64uDecode(auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length < 16) throw new Error("abonelik anahtarları geçersiz");
  if (payload.length > 3800) throw new Error("yük çok büyük");

  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, pair.privateKey, 256));

  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdh, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aes = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, aes, concat(payload, new Uint8Array([2])) as BufferSource));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** Yalnız bilinen push hizmetlerine gönderilir (SSRF: kullanıcı kendi "endpoint"ini yazabiliyordu). Veritabanındaki push_endpoint_host ile aynı liste. */
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
    const h = u.hostname.toLowerCase();
    return PUSH_HOSTS.some((d) => h === d || h.endsWith("." + d));
  } catch { return false; }
}

export type PushResult = { ok: boolean; status: number; gone: boolean; error?: string };

/**
 * Tek aboneliğe iletir. 404/410 → gone (abonelik silinmeli). Ağ/geçici hata → ok=false, gone=false.
 * topic: aynı konulu bekleyen bildirimi değiştirir (en çok 32 karakter, base64url alfabesi).
 */
export async function sendWebPush(
  sub: PushSub, payload: unknown, vapid: Vapid,
  opts: { ttl?: number; urgency?: "very-low" | "low" | "normal" | "high"; topic?: string; timeoutMs?: number } = {},
): Promise<PushResult> {
  try {
    const u = new URL(sub.endpoint);
    if (u.protocol !== "https:") return { ok: false, status: 0, gone: true, error: "https değil" };
    if (!isAllowedPushEndpoint(sub.endpoint)) return { ok: false, status: 0, gone: true, error: "izinli push hizmeti değil" };
    const body = await encryptPayload(enc.encode(JSON.stringify(payload)), sub.p256dh, sub.auth);
    const headers: Record<string, string> = {
      Authorization: await vapidAuthorization(sub.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(opts.ttl ?? 3600),
      Urgency: opts.urgency ?? "normal",
    };
    if (opts.topic && /^[A-Za-z0-9_-]{1,32}$/.test(opts.topic)) headers.Topic = opts.topic;
    const res = await fetch(sub.endpoint, { method: "POST", headers, body: body as BodyInit, signal: AbortSignal.timeout(opts.timeoutMs ?? 10000), redirect: "error" });
    await res.body?.cancel().catch(() => {});
    if (res.status >= 200 && res.status < 300) return { ok: true, status: res.status, gone: false };
    return { ok: false, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (e) {
    return { ok: false, status: 0, gone: false, error: String((e as Error)?.message ?? e).slice(0, 120) };
  }
}
