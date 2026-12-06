// Ayşe Abla — yapay zeka asistanı (Supabase Edge Function, Deno)
//
// POST /functions/v1/ayse-abla
//   { mode: "chat",       messages: [{role, content}], screen?, userName? (hitap: "Ayşe Hanım", "Erdem Bey" ya da yalnız ad) }
//       -> { reply, buttons, highlight, search }
//   { mode: "describe",   transcript }                -> { title, description, category }
//   { mode: "bio",        notes }                     -> { bio }  (mağaza tanıtımı / profil tamamlama)
//   { mode: "transcribe", path }  (voice-messages kovası) -> { text }
//   { mode: "image_edit", image (data URL), action: "remove_bg" | "replace_bg", style? (anahtar), custom? (kısa serbest tarif) }
//       -> { image (data URL) }   Ürün fotoğrafında arka planı kaldırır ya da değiştirir. Giriş yapmış kullanıcı gerekir; günlük sınırı vardır.
//   { mode: "speak",      text }  -> ses dosyası (application/octet-stream; Gemini'de WAV, OpenAI'da MP3) — Ayşe Abla'nın kadın sesi
//
// Sağlayıcı: GEMINI_API_KEY tanımlıysa Google Gemini, değilse OpenAI kullanılır.
// Gizli değerler (supabase secrets set ...):
//   Gemini
//     GEMINI_API_KEY        — Gemini için zorunlu (Google AI Studio → Get API key)
//     GEMINI_MODEL          — isteğe bağlı (varsayılan: gemini-3.8-flash)
//     GEMINI_IMAGE_MODEL    — isteğe bağlı: görsel düzenleme modeli (varsayılan: gemini-2.5-flash-image; AI Studio'daki güncel görsel modele göre değiştirin)
//     AI_IMAGE_DAILY_LIMIT  — isteğe bağlı: kullanıcı başına 24 saatte en çok görsel düzenleme (varsayılan 20)
//     GEMINI_TTS_MODEL      — isteğe bağlı (varsayılan: gemini-3.8-flash-tts)
//     GEMINI_TTS_VOICE      — isteğe bağlı (varsayılan: Sulafat — sıcak bir kadın sesi; alternatifler: Kore, Aoede, Achernar)
//     GEMINI_THINKING_LEVEL — isteğe bağlı (ör. "low"; boşsa modelin varsayılanı)
//   OpenAI (yedek; Gemini anahtarı yoksa ya da sesli mesaj Gemini'de yazıya dökülemezse)
//     OPENAI_API_KEY, OPENAI_MODEL (gpt-4o-mini), OPENAI_TTS_MODEL (gpt-4o-mini-tts), OPENAI_TTS_VOICE (coral)
//
// Anahtarlar tarayıcıya hiç gitmez; tüm çağrılar buradan geçer.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { corsHeaders, json, withCors } from "../_shared/cors.ts";
import { BIO_PROMPT, CATEGORY_SLUGS, DESCRIBE_PROMPT, HIGHLIGHTS, PAGES, systemPrompt } from "../_shared/persona.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.8-flash";
const GEMINI_IMAGE_MODEL = Deno.env.get("GEMINI_IMAGE_MODEL") ?? "gemini-2.5-flash-image";
const AI_IMAGE_DAILY_LIMIT = Math.max(1, Number(Deno.env.get("AI_IMAGE_DAILY_LIMIT") ?? "20"));
const GEMINI_TTS_MODEL = Deno.env.get("GEMINI_TTS_MODEL") ?? "gemini-3.8-flash-tts";
const GEMINI_TTS_VOICE = Deno.env.get("GEMINI_TTS_VOICE") ?? "Sulafat";
const GEMINI_THINKING_LEVEL = Deno.env.get("GEMINI_THINKING_LEVEL");
const GEMINI_URL = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
const TTS_MODEL = Deno.env.get("OPENAI_TTS_MODEL") ?? "gpt-4o-mini-tts";
const TTS_VOICE = Deno.env.get("OPENAI_TTS_VOICE") ?? "coral";
const TTS_MAX_CHARS = 600; // istemci uzun metinleri cümle cümle böler

const USE_GEMINI = !!GEMINI_API_KEY;

// Ayşe Abla'nın ses tonu. Yalnız OpenAI gpt-4o-mini-tts'e ayrı "instructions" alanıyla verilir.
// Gemini TTS'e ton tarifi METNE EKLENMEZ: model, istemin tamamını sesli okur (tarifi de okuyordu).
// Gemini'de ton, GEMINI_TTS_VOICE ile (varsayılan Sulafat, sıcak kadın sesi) belirlenir.
const TTS_INSTRUCTIONS =
  "Ellili yaşlarda, sıcak, sakin ve şefkatli bir Türk kadın gibi konuş. " +
  "Yavaş ve net konuş; mahallenin sevilen ablası gibi içten ve güven veren bir tonla. Doğal Türkçe vurgular kullan.";
const MAX_HISTORY = 12;

// ---------- Kimlik + hız sınırı (maliyet kötüye kullanımına karşı) ----------
// verify_jwt=true olduğundan JWT imzası ağ geçidinde doğrulanmıştır; anonim (anon anahtarı) çağrılar da geçer,
// bu yüzden kullanıcı varsa kullanıcı, yoksa IP başına sınır uygulanır. Sayaç veritabanında (rate_hit) tutulur,
// işlev örnekleri arasında paylaşılır; veritabanına ulaşılamazsa örnek belleğindeki sayaca düşülür.
// IP: Cloudflare'ın eklediği başlık istemci tarafından taklit edilemez; yoksa X-Forwarded-For'un ilk değerine düşülür.
const clientIp = (req: Request) =>
  (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-real-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0]).trim() || "bilinmiyor";
function caller(req: Request): { key: string; anon: boolean } {
  try {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").split(".")[1];
    const p = JSON.parse(atob(jwt.replace(/-/g, "+").replace(/_/g, "/")));
    if (p?.role === "authenticated" && typeof p.sub === "string") return { key: `u:${p.sub}`, anon: false };
  } catch { /* anonim say */ }
  return { key: `ip:${clientIp(req)}`, anon: true };
}
const LIMITS: Record<string, [number, number]> = { // [dakikada, saatte]
  chat: [10, 120], speak: [40, 600], describe: [6, 40], bio: [6, 40], transcribe: [6, 60], image_edit: [4, 40],
};
// Oturumsuz (anonim) çağrıların TÜM kullanıcılar için ortak üst sınırı: IP döndürerek bireysel sınır aşılsa bile
// yapay zeka faturası sınırlı kalır.
const ANON_GLOBAL: Record<string, [number, number]> = { chat: [60, 1200], speak: [120, 3000], describe: [20, 300], bio: [20, 300] };
const hits = new Map<string, number[]>();
// deno-lint-ignore no-explicit-any
let rateDb: any = null;
async function rateLimited(key: string, mode: string, lim: [number, number] | undefined = LIMITS[mode]): Promise<boolean> {
  if (!lim) return false;
  try {
    rateDb ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await rateDb.rpc("rate_hit", { p_key: key, p_mode: mode, p_per_min: lim[0], p_per_hour: lim[1] });
    if (!error && typeof data === "boolean") return data;
  } catch { /* veritabanı yok: belleğe düş */ }
  return rateLimitedMem(key, mode, lim);
}
function rateLimitedMem(key: string, mode: string, lim: [number, number]): boolean {
  const now = Date.now(), k = `${mode}|${key}`;
  const list = (hits.get(k) ?? []).filter((t) => now - t < 3600e3);
  if (list.length >= lim[1] || list.filter((t) => now - t < 60e3).length >= lim[0]) { hits.set(k, list); return true; }
  list.push(now); hits.set(k, list);
  if (hits.size > 5000) for (const [kk, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(kk);
  return false;
}

type ChatMessage = { role: "user" | "assistant"; content: string };

async function openaiJSON(system: string, messages: ChatMessage[], maxTokens = 300) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.4,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
}

// ---------- Gemini ----------
async function gemini(model: string, payload: Record<string, unknown>) {
  const res = await fetch(GEMINI_URL(model), {
    method: "POST",
    headers: { "x-goog-api-key": GEMINI_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  return await res.json();
}

const geminiText = (data: any) =>
  (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();

async function geminiJSON(system: string, messages: ChatMessage[], maxTokens = 300) {
  const generationConfig: Record<string, unknown> = {
    temperature: 0.4,
    // Düşünme belirteçleri de bu sınıra sayılabildiği için cömert tutulur; kısalığı persona sağlar.
    maxOutputTokens: Math.max(maxTokens * 4, 1024),
    responseMimeType: "application/json",
  };
  if (GEMINI_THINKING_LEVEL) generationConfig.thinkingConfig = { thinkingLevel: GEMINI_THINKING_LEVEL };
  const data = await gemini(GEMINI_MODEL, {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    generationConfig,
  });
  const text = geminiText(data).replace(/^```(?:json)?\s*|\s*```$/g, "");
  return JSON.parse(text || "{}");
}

const askJSON = (system: string, messages: ChatMessage[], maxTokens = 300) =>
  USE_GEMINI ? geminiJSON(system, messages, maxTokens) : openaiJSON(system, messages, maxTokens);

// Gemini TTS ham PCM (16 bit, tek kanal) döndürür; tarayıcının çalabilmesi için WAV başlığı eklenir.
function pcmToWav(pcm: Uint8Array, sampleRate = 24000, channels = 1, bits = 16) {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * channels * bits / 8, true);
  v.setUint16(32, channels * bits / 8, true); v.setUint16(34, bits, true);
  str(36, "data"); v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0); out.set(pcm, 44);
  return out;
}

function sanitizeHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 1000) }));
}

// "go": sayfa anahtarı ya da kategori:<slug>; geçersizse null (istemci de ayrıca denetler)
function validGo(v: unknown): string | null {
  const s = String(v ?? "");
  if (PAGES.includes(s)) return s;
  const m = s.match(/^kategori:([a-z0-9-]+)$/);
  return m && (CATEGORY_SLUGS as readonly string[]).includes(m[1]) ? s : null;
}

function cleanName(v: unknown): string | undefined {
  const n = String(v ?? "").replace(/[^\p{L}\p{N} .'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return n.length >= 2 ? n : undefined;
}

async function chat(body: Record<string, unknown>) {
  const messages = sanitizeHistory(body.messages);
  if (!messages.length) return json({ error: "messages boş" }, 400);
  const out = await askJSON(
    // userName sistem talimatına girer: tırnak/satır sonu/özel karakterleri temizlenir (istem enjeksiyonu)
    systemPrompt(String(body.screen ?? "").slice(0, 40), cleanName(body.userName)),
    messages,
  );
  return json({
    reply: String(out.reply ?? "Bir daha söyler misiniz? Tam anlayamadım.").slice(0, 600),
    buttons: Array.isArray(out.buttons) ? out.buttons.slice(0, 3).map((b: unknown) => String(b).slice(0, 60)) : [],
    highlight: HIGHLIGHTS.includes(out.highlight) ? out.highlight : null,
    search: typeof out.search === "string" && out.search.trim() ? out.search.slice(0, 80) : null,
    go: validGo(out.go),
  });
}

async function bio(body: Record<string, unknown>) {
  const notes = String(body.notes ?? "").trim().slice(0, 600);
  if (notes.length < 3) return json({ error: "notes boş" }, 400);
  const out = await askJSON(BIO_PROMPT, [{ role: "user", content: notes }], 250);
  return json({ bio: String(out.bio ?? "").replace(/\s+/g, " ").trim().slice(0, 600) });
}

async function describe(body: Record<string, unknown>) {
  const transcript = String(body.transcript ?? "").trim().slice(0, 1500);
  if (transcript.length < 3) return json({ error: "transcript boş" }, 400);
  const out = await askJSON(DESCRIBE_PROMPT, [{ role: "user", content: transcript }], 250);
  const category = (CATEGORY_SLUGS as readonly string[]).includes(out.category) ? out.category : "diger";
  return json({
    title: String(out.title ?? "").slice(0, 120),
    description: String(out.description ?? "").slice(0, 2000),
    category,
  });
}

async function transcribe(req: Request, body: Record<string, unknown>) {
  const path = String(body.path ?? "");
  if (!path) return json({ error: "path gerekli" }, 400);
  // Yol biçimi: <uuid>/<ad>.<uzantı>; üst dizin/mutlak yol/ters eğik çizgi yok. Asıl yetki Storage RLS'tedir.
  if (path.length > 200 || path.startsWith("/") || path.includes("..") || path.includes("\\") || !/^[\w./-]+$/.test(path)) {
    return json({ error: "Geçersiz dosya yolu" }, 400);
  }
  const who = caller(req);
  if (who.anon) return json({ error: "Giriş yapmanız gerekiyor" }, 401);

  // Kullanıcının kendi oturumuyla indir: Storage RLS yalnız sohbet katılımcısına izin verir.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: file, error } = await supabase.storage.from("voice-messages").download(path);
  if (error || !file) return json({ error: "Ses dosyasına erişilemedi" }, 403);
  if (file.size > 10_000_000) return json({ error: "Ses dosyası çok büyük" }, 413);

  const name = path.split("/").pop() ?? "ses.webm";
  if (USE_GEMINI) {
    try {
      const ext = name.split(".").pop()?.toLowerCase() ?? "";
      const byExt: Record<string, string> = { webm: "audio/webm", ogg: "audio/ogg", mp4: "audio/mp4", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", aac: "audio/aac" };
      const mimeType = (file.type || byExt[ext] || "audio/webm").split(";")[0];
      const data = await gemini(GEMINI_MODEL, {
        contents: [{
          role: "user",
          parts: [
            { text: "Bu Türkçe sesli mesajı kelimesi kelimesine yazıya dök. Yalnızca söylenenleri yaz; açıklama, başlık ya da tırnak ekleme." },
            { inlineData: { mimeType, data: encodeBase64(new Uint8Array(await file.arrayBuffer())) } },
          ],
        }],
        generationConfig: { temperature: 0, maxOutputTokens: 2048 },
      });
      return json({ text: geminiText(data) });
    } catch (e) {
      if (!OPENAI_API_KEY) throw e;
      console.warn("Gemini sesi yazıya dökemedi, OpenAI'ya geçiliyor:", e);
    }
  }

  const form = new FormData();
  form.append("file", file, name);
  form.append("model", "whisper-1");
  form.append("language", "tr");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const { text } = await res.json();
  return json({ text: String(text ?? "") });
}

// ---------- Ürün fotoğrafı: arka planı kaldır / değiştir ----------
// Ürünün kendisine dokunulmaz; yalnız arka plan değişir. Sonuç istemcide satıcıya gösterilir, onaylarsa kullanılır.
const BG_STYLES: Record<string, string> = {
  beyaz: "a clean, evenly lit pure white studio background (#FFFFFF) with a very soft natural contact shadow under the product",
  ahsap: "a warm light-wood table top with soft window light and a softly blurred, simple background",
  mermer: "a bright white marble surface with subtle grey veining, minimal and clean",
  pastel: "a soft pastel pink seamless paper backdrop, evenly lit",
  keten: "a natural linen cloth surface in neutral cream tones, soft daylight",
  pencere: "a sunlit windowsill with softly blurred greenery outside, bright natural light",
};
const KEEP_PRODUCT =
  "Keep the product itself EXACTLY unchanged: the same shape, proportions, size, colors, texture, stitching, patterns, labels and any printed text. " +
  "Do not add, remove, restyle, recolor or beautify any part of the product, and do not invent details. " +
  "Do not add text, logos, watermarks, hands or people. Output only the edited photo.";

// Bildirilen MIME ile gerçek dosya imzası (magic bytes) tutmalı
function magicOk(mime: string, b64: string): boolean {
  let b: Uint8Array;
  try { b = Uint8Array.from(atob(b64.slice(0, 24)), (c) => c.charCodeAt(0)); } catch { return false; }
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
}

async function imageEdit(req: Request, body: Record<string, unknown>) {
  if (!GEMINI_API_KEY) return json({ error: "Görsel düzenleme için GEMINI_API_KEY gerekli" }, 503);

  // Yalnız gerçek (giriş yapmış) kullanıcılar; anonim anahtar yetmez.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: { user } } = await userClient.auth.getUser(token);
  if (!user) return json({ error: "Görseli düzenlemek için giriş yapın" }, 401);

  const rawImage = typeof body.image === "string" ? body.image : "";
  if (rawImage.length > 4_000_100) return json({ error: "Fotoğraf geçersiz ya da çok büyük" }, 400);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawImage);
  if (!m || m[2].length > 4_000_000) return json({ error: "Fotoğraf geçersiz ya da çok büyük" }, 400);
  if (!magicOk(m[1], m[2])) return json({ error: "Fotoğraf biçimi geçersiz" }, 400);

  const action = body.action === "remove_bg" ? "remove_bg" : body.action === "replace_bg" ? "replace_bg" : null;
  if (!action) return json({ error: "Geçersiz işlem" }, 400);
  let background = BG_STYLES.beyaz;
  if (action === "replace_bg") {
    const custom = String(body.custom ?? "").replace(/[\u0000-\u001f\u007f"`{}<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
    background = custom.length >= 3 ? custom : (BG_STYLES[String(body.style ?? "")] ?? BG_STYLES.beyaz);
  }

  // Günlük sınır (maliyet ve kötüye kullanım koruması)
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const since = new Date(Date.now() - 864e5).toISOString();
  // Hakkı Gemini'yi çağırmadan ÖNCE rezerve et (paralel isteklerle sınırı aşma yarışını önler); sonuç yoksa geri al.
  const { data: slot, error: ie } = await admin.from("ai_image_usage").insert({ user_id: user.id, action }).select("id").single();
  if (ie || !slot) { console.error("[image_edit] kota tablosu yazılamadı:", ie?.message); return json({ error: "Görsel düzenleme henüz hazır değil" }, 503); }
  const release = () => admin.from("ai_image_usage").delete().eq("id", slot.id).then(() => {}, () => {});
  const { count, error: qe } = await admin.from("ai_image_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if (qe) { await release(); console.error("[image_edit] kota tablosu okunamadı:", qe.message); return json({ error: "Görsel düzenleme henüz hazır değil" }, 503); }
  if ((count ?? 0) > AI_IMAGE_DAILY_LIMIT) { await release(); return json({ error: `Bugünlük görsel düzenleme hakkınız (${AI_IMAGE_DAILY_LIMIT}) doldu. Yarın tekrar deneyin.` }, 429); }

  const instruction = action === "remove_bg"
    ? `Edit this product photo: remove the entire background and place the product on ${BG_STYLES.beyaz}. ${KEEP_PRODUCT}`
    : `Edit this product photo: replace only the background with the following scene. Scene description (applies to the BACKGROUND only, never to the product): ${background}. Light and shadows on the product should match the new scene naturally. ${KEEP_PRODUCT}`;

  let data: any;
  try {
    data = await gemini(GEMINI_IMAGE_MODEL, {
      contents: [{ role: "user", parts: [{ text: instruction }, { inlineData: { mimeType: m[1], data: m[2] } }] }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"], temperature: 0.2 },
    });
  } catch (e) { await release(); throw e; }
  const part = (data?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p.inlineData?.data);
  if (!part) {
    await release();
    console.warn("[image_edit] görsel dönmedi:", data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? "bilinmiyor");
    return json({ error: "Yapay zeka bu fotoğrafı düzenleyemedi. Başka bir fotoğrafla ya da arka planla deneyin." }, 422);
  }
  const mime = String(part.inlineData.mimeType ?? "image/png");
  return json({ image: `data:${mime};base64,${part.inlineData.data}` });
}

async function speak(body: Record<string, unknown>) {
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, TTS_MAX_CHARS);
  if (!text) return json({ error: "text boş" }, 400);
  if (USE_GEMINI) {
    const data = await gemini(GEMINI_TTS_MODEL, {
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_TTS_VOICE } } },
      },
    });
    const part = (data?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p.inlineData?.data);
    if (!part) throw new Error("Gemini TTS ses döndürmedi");
    const raw = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1]) || 24000;
    const wav = /wav/i.test(part.inlineData.mimeType ?? "") ? raw : pcmToWav(raw, rate);
    return new Response(wav, {
      headers: { ...corsHeaders, "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=86400" },
    });
  }
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: TTS_MODEL,
      voice: TTS_VOICE,
      input: text,
      response_format: "mp3",
      ...(TTS_MODEL.startsWith("gpt-4o") ? { instructions: TTS_INSTRUCTIONS } : { speed: 0.95 }),
    }),
  });
  if (!res.ok) throw new Error(`OpenAI TTS ${res.status}: ${await res.text()}`);
  // application/octet-stream → supabase-js functions.invoke bunu Blob olarak döndürür
  return new Response(res.body, {
    headers: { ...corsHeaders, "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=86400" },
  });
}

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") return json({ error: "Yalnız POST" }, 405);
  if (!GEMINI_API_KEY && !OPENAI_API_KEY) return json({ error: "GEMINI_API_KEY (ya da OPENAI_API_KEY) tanımlı değil", fallback: true }, 503);

  if (Number(req.headers.get("content-length") ?? 0) > 6_000_000) return json({ error: "İstek çok büyük" }, 413);
  let body: Record<string, unknown>;
  try {
    const raw = await req.text();   // Content-Length olmayan (parçalı) gövdeler de sınırlanır
    if (raw.length > 6_000_000) return json({ error: "İstek çok büyük" }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Geçersiz JSON" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Geçersiz JSON" }, 400);
  const mode = String(body.mode ?? "");
  const who = caller(req);
  if (await rateLimited(who.key, mode)
      || (who.anon && !!ANON_GLOBAL[mode] && await rateLimited("anon:all", `${mode}:global`, ANON_GLOBAL[mode]))) {
    return json({ error: "Çok sık istek gönderdiniz. Biraz bekleyip tekrar deneyin.", fallback: true }, 429);
  }

  try {
    switch (body.mode) {
      case "chat":
        return await chat(body);
      case "describe":
        return await describe(body);
      case "bio":
        return await bio(body);
      case "transcribe":
        return await transcribe(req, body);
      case "image_edit":
        return await imageEdit(req, body);
      case "speak":
        return await speak(body);
      default:
        return json({ error: "Bilinmeyen mode" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "Asistan şu an cevap veremiyor", fallback: true }, 502);
  }
}));
