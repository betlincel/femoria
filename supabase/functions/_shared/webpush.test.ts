import { assert, assertEquals } from "jsr:@std/assert@1";
import { b64uDecode, b64uEncode, encryptPayload, encryptWith, isAllowedPushEndpoint, vapidAuthorization, vapidFromEnv } from "./webpush.ts";

const enc = new TextEncoder();
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, k, n * 8));
}

// Alıcı (tarayıcı) tarafı: RFC 8291 §3.4 — gönderilen gövdeyi abonelik özel anahtarıyla çözer
async function decrypt(body: Uint8Array, uaPriv: CryptoKey, uaPub: Uint8Array, authSecret: Uint8Array) {
  const salt = body.subarray(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idlen = body[20];
  const asPub = body.subarray(21, 21 + idlen);
  const cipher = body.subarray(21 + idlen);
  assertEquals(rs, 4096); assertEquals(idlen, 65);
  const asKey = await crypto.subtle.importKey("raw", asPub as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, uaPriv, 256));
  const ikm = await hkdf(authSecret, ecdh, cat(enc.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce as BufferSource }, key, cipher as BufferSource));
  assertEquals(plain[plain.length - 1], 2); // son kayıt ayırıcısı
  return plain.subarray(0, plain.length - 1);
}

Deno.test("aes128gcm: şifrelenen yük alıcıda çözülür", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const uaPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  const msg = JSON.stringify({ title: "Merhaba çiçek", body: "Ğüşiöç ✓", url: "/sohbet/abc" });
  const body = await encryptPayload(enc.encode(msg), b64uEncode(uaPub), b64uEncode(authSecret));
  const out = await decrypt(body, pair.privateKey, uaPub, authSecret);
  assertEquals(new TextDecoder().decode(out), msg);
});

Deno.test("VAPID JWT: ES256 imza açık anahtarla doğrulanır, aud = endpoint kaynağı", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const v = vapidFromEnv((k) => ({ VAPID_PUBLIC_KEY: b64uEncode(pub), VAPID_PRIVATE_KEY: jwk.d!, VAPID_SUBJECT: "mailto:ornek@example.com" } as Record<string, string>)[k]);
  assert(v);
  const h = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/xyz", v!, 1000);
  const m = h.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/)!;
  assert(m);
  assertEquals(m[4], b64uEncode(pub));
  const claims = JSON.parse(new TextDecoder().decode(b64uDecode(m[2])));
  assertEquals(claims.aud, "https://fcm.googleapis.com"); assertEquals(claims.exp, 1000 + 43200); assertEquals(claims.sub, "mailto:ornek@example.com");
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, b64uDecode(m[3]) as BufferSource, enc.encode(`${m[1]}.${m[2]}`));
  assert(ok);
});

Deno.test("vapidFromEnv: eksik ya da bozuk değer null döner", () => {
  assertEquals(vapidFromEnv(() => undefined), null);
  assertEquals(vapidFromEnv((k) => ({ VAPID_PUBLIC_KEY: "abc", VAPID_PRIVATE_KEY: "def", VAPID_SUBJECT: "mailto:a@b.c" } as Record<string, string>)[k]), null);
});

// RFC 8291 Ek A test vektörü: bilinen anahtarlar ve salt ile gövde birebir aynı çıkmalı
Deno.test("RFC 8291 Ek A vektörü", async () => {
  const asPub = b64uDecode("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  const jwk = { kty: "EC", crv: "P-256", ext: true, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", x: b64uEncode(asPub.subarray(1, 33)), y: b64uEncode(asPub.subarray(33, 65)) };
  const priv = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = await crypto.subtle.importKey("raw", asPub as BufferSource, { name: "ECDH", namedCurve: "P-256" }, true, []);
  const body = await encryptWith(enc.encode("When I grow up, I want to be a watermelon"),
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
    { privateKey: priv, publicKey: pub }, b64uDecode("DGv6ra1nlYgDCS1FRnbzlw"));
  assertEquals(b64uEncode(body),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

Deno.test("push uç adresi: yalnız bilinen hizmetler (SSRF)", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://web.push.apple.com/abc", "https://wns2-par02p.notify.windows.com/w/?token=abc"]) assert(isAllowedPushEndpoint(ok), ok);
  for (const bad of ["https://evil.example.com/x", "https://fcm.googleapis.com@evil.com/x", "https://fcm.googleapis.com.evil.com/x", "http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "https://169.254.169.254/latest", "not a url"]) assert(!isAllowedPushEndpoint(bad), bad);
});
