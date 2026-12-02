// Sabit zamanlı sır karşılaştırması (zamanlama saldırısına dayanıklı; uzunluk da sızmaz).
const enc = new TextEncoder();
export async function secretEquals(given: string, secret: string): Promise<boolean> {
  if (!secret) return false; // sır tanımsızsa her zaman kapalı
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(given)), crypto.subtle.digest("SHA-256", enc.encode(secret))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
