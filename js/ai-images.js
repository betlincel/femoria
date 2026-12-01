// Yapay zeka ile düzenlenen ürün görselleri: ilan açıklamasına zorunlu bildirim notu.
// Not ilan kaydedilirken otomatik eklenir/kaldırılır; satıcı metin kutusunda görmez, silemez.

export const AI_NOTE = "Not: Bu ürünün görselleri yapay zeka ile düzenlenmiştir.";

export const hasAiNote = (text) => String(text || "").includes(AI_NOTE);

/** Notu (varsa) açıklamadan çıkarır; düzenleme formunda satıcıya yalnız kendi yazısı gösterilir. */
export const stripAiNote = (text) => String(text || "").replace(AI_NOTE, "").replace(/\s+$/, "").trimStart();

/** Açıklamayı kaydederken: görsel düzenlendiyse notu sona ekler, düzenlenmediyse eski notu kaldırır. */
export function withAiNote(text, edited, max = 2000) {
  const body = stripAiNote(text);
  if (!edited) return body || null;
  const room = max - AI_NOTE.length - 2;
  return `${body.slice(0, Math.max(0, room)).trimEnd()}${body ? "\n\n" : ""}${AI_NOTE}`;
}

// Arka plan seçenekleri (sunucudaki liste ile aynı anahtarlar)
export const BG_STYLES = [
  ["beyaz", "Beyaz stüdyo"],
  ["ahsap", "Ahşap masa"],
  ["mermer", "Beyaz mermer"],
  ["pastel", "Pastel pembe"],
  ["keten", "Doğal keten kumaş"],
  ["pencere", "Güneşli pencere önü"],
];
