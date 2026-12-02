// CORS: izinli kaynaklar = SITE_URL'in kaynağı, ALLOWED_ORIGINS (virgülle ayrılmış, isteğe bağlı) ve localhost.
// Hiçbiri tanımlı değilse (eski kurulumlarla uyum için) "*" kalır; canlıda SITE_URL tanımlayın.
// Kimlik bilgisi çerezle değil Authorization başlığıyla taşındığı için "*" doğrudan veri sızdırmaz; yine de daraltılır.

const originOf = (u: string) => { try { return new URL(u).origin; } catch { return ""; } };
const EXTRA = [Deno.env.get("SITE_URL") ?? "", ...(Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",")]
  .map((s) => originOf(s.trim())).filter(Boolean);
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const isAllowedOrigin = (origin: string) => !!origin && (EXTRA.includes(origin) || LOCAL.test(origin));

export const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** İstek kaynağına göre CORS başlıkları */
export function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  if (!EXTRA.length) return { ...corsHeaders, "Access-Control-Allow-Origin": "*" };
  return isAllowedOrigin(origin)
    ? { ...corsHeaders, "Access-Control-Allow-Origin": origin, Vary: "Origin" }
    : { ...corsHeaders, Vary: "Origin" };
}

/** Yanıta CORS başlıklarını ekler; OPTIONS ön kontrolünü karşılar. Deno.serve(withCors(handler)) */
export function withCors(handler: (req: Request) => Promise<Response> | Response) {
  return async (req: Request): Promise<Response> => {
    const cors = corsFor(req);
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const res = await handler(req);
    try { for (const [k, v] of Object.entries(cors)) res.headers.set(k, v); } catch { /* değiştirilemez yanıt */ }
    return res;
  };
}

/** Ödeme dönüş adresi: yalnız izinli kaynaklar (açık yönlendirme / javascript: şeması engeli). Değilse yedek. */
export function safeReturnUrl(raw: unknown, fallback: string): string {
  try {
    const u = new URL(String(raw ?? ""));
    if (!/^https?:$/.test(u.protocol)) return fallback;
    const okOrigin = EXTRA.length ? isAllowedOrigin(u.origin) : true;
    return okOrigin ? `${u.origin}${u.pathname}` : fallback;
  } catch { return fallback; }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
