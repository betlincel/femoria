# Video modelleri (Aralık 2026)

Bu alan ayda bir değişir. **Kullanmadan önce** resmî depodan sürümü ve sınırları doğrula. Fiyat burada yazılı değildir: doğrulanmadı.

## Gemini Omni (Google)
Kaynak: google-gemini/cookbook, 2026-12-25.
- Model: `gemini-omni-1.2-flash`, Interactions API (v1beta). **Veo, Gemini API'de kullanımdan kalkıyor**; Veo 3.1 Vertex AI ve Runway üzerinden sürüyor.
- 3–15 sn (varsayılan 10); ilk **ve** son kare verilince 3–10 sn.
- 16:9 veya 9:16. 360p taslak, 720p, 1080p, 4k.
- En çok 6 başvuru görseli.
- Kendiliğinden kesme yapar: `In a single unbroken scene, no scene cuts` yaz.
- Olumsuzlar doğal dille: `No text overlay on screen.`
- Zaman damgası: `[0-3s] … [3-6s] …`
- Düzenleme: önceki etkileşimi `previous_interaction_id` ile sürdür; kısa, tek değişiklik, `Keep everything else the same.`
- Ses üretir: sitede sessiz kullanılacak, çıkarılır (`kareler.sh` atar).
- Yüklenen videoyu düzenleme Avrupa Ekonomik Alanı, İsviçre ve Birleşik Krallık'ta kapalı.

## Runway API
Kaynak: runwayml/sdk-python, 2026-12-08.

| Model | Süre | Kare girdisi | Not |
|---|---|---|---|
| `gen4.5` | 2–10 sn | ilk | istem ≤ 1000 karakter; çıktı mp4, prores, `png_sequence`, EXR |
| `gen4_turbo` | — | ilk | hızlı taslak |
| `veo3.1`, `veo3.1_fast` | 4, 6, 8 sn | ilk + son | `negativePrompt` alanı var |
| `kling2.5_turbo_pro` | 5, 10 sn | ilk + son | |
| `kling3.0_*`, `seedance2*` | — | ilk + son | istem sınırı uzun |

- `gen4.5` boyutları: 1280:720, 720:1280, 1104:832, 960:960, 832:1104, 1584:672.
- `png_sequence` bir zip verir (saniyede +5 kredi): sıkıştırma izi olmadan doğrudan WebP'ye. Kaydırma dizisi için en temiz yol.

## Seçim
| İhtiyaç | Seç |
|---|---|
| Blender'ın ilk ve son karesi arasını doldur | ilk + son kare alan model |
| Kaydırma dizisi, tek yönlü | `gen4.5` + `png_sequence` |
| Dikey telefon planı | 9:16 ya da 720:1280 yerel; yatayı kırpma |
| Çok turlu ince ayar | Omni |

Doğrulanmayanlar: Sora'nın durumu, Kling ve Runway'in resmî istem kılavuzları (bu ortamdan açılamadı), fiyatlar, ticari kullanım koşulları. Yayından önce koşulları oku.
