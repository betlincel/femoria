/**
 * Salona ait her bilgi bu dosyada. Arayüzün geri kalanı buradan okur.
 * ÖRNEK işaretli alanlar demo içindir; teslimden önce salonun gerçek bilgisiyle değiştirilmeli.
 */
export const SALON = {
  name: "Nurefşan Koca",
  fullName: "Nurefşan Koca Beauty",
  instagram: "nurefsankocabeauty",
  /** true iken telefon "örnek" etiketiyle gösterilir ve aranamaz. Gerçek numara girince false yapın. */
  samplePhone: false,
  /** Uluslararası biçim, ör. "+905321234567". */
  phone: "+905078190801",
  /** Boşsa telefon numarası kullanılır. */
  whatsapp: "",
  /** Haritada aranacak tam adres. Boşsa harita alanı yer tutucu gösterir. */
  address: "Hacıhızır Mah. Alemdar Cd. 62/A, İzmit/Kocaeli",
};

/** ÖRNEK: çalışma saatleri. 0 = Pazar … 6 = Cumartesi. null = kapalı. */
export const HOURS: Record<number, { open: string; close: string } | null> = {
  1: { open: "10:00", close: "19:00" },
  2: { open: "10:00", close: "19:00" },
  3: { open: "10:00", close: "19:00" },
  4: { open: "10:00", close: "20:00" },
  5: { open: "10:00", close: "20:00" },
  6: { open: "10:00", close: "18:00" },
  0: null,
};

/** ÖRNEK: salonun kapalı olduğu özel günler ("AA-GG", her yıl). */
export const CLOSED_DAYS: Record<string, string> = {
  "01-01": "Yılbaşı",
  "04-23": "23 Nisan",
  "05-01": "1 Mayıs",
  "05-19": "19 Mayıs",
  "07-15": "15 Temmuz",
  "08-30": "30 Ağustos",
  "10-29": "29 Ekim",
};

export const SLOT_MINUTES = 30;
/** Aynı gün için en az bu kadar dakika önceden randevu alınabilir. */
export const LEAD_MINUTES = 60;
export const WEEKS_PER_PAGE = 5;
export const PAGES = 2;

export type WorkId = "simli" | "kirmizi" | "balik";
export type DesignId = WorkId | "krom" | "kabartma" | "aura" | "french" | "kedi" | "tasli";
export interface Design { id: DesignId; name: string; line: string; minutes: number; price: number }

/** ÖRNEK: tasarımlar, süreler ve fiyatlar. */
export const DESIGNS: Design[] = [
  { id: "krom", name: "Krom", line: "Ayna gibi parlayan sıvı metal.", minutes: 90, price: 1400 },
  { id: "kabartma", name: "3D kabartma", line: "Tırnağın üstünde duran krom çizgiler.", minutes: 120, price: 1900 },
  { id: "aura", name: "Aura", line: "Ortadan dışa yayılan yumuşak renk.", minutes: 90, price: 1300 },
  { id: "french", name: "Krom french", line: "Klasik french, ucu metal.", minutes: 90, price: 1200 },
  { id: "kedi", name: "Kedi gözü", line: "Elini çevirdikçe kayan ışık.", minutes: 60, price: 1100 },
  { id: "tasli", name: "Taş ve inci", line: "Tek tek yerleştirilen taşlar.", minutes: 120, price: 1800 },
];

/**
 * Salonun kendi işleri. Fotoğraflar @nurefsankocabeauty paylaşımlarından (src/assets/w-<id>0..2.webp),
 * posts: her fotoğrafın paylaşım adresi. ÖRNEK: adlar, süreler ve fiyatlar.
 */
export const WORKS: (Design & { id: WorkId; posts: [string, string, string] })[] = [
  { id: "simli", name: "Simli bordo", line: "Koyu bordo üstüne ince sim.", minutes: 90, price: 1300, posts: ["p/DhPv8C1Ampy", "p/DhPvmvpgy6q", "reel/DhPwD9FAWIO"] },
  { id: "kirmizi", name: "Kırmızı ve bordo", line: "Parlak kırmızı ile simli bordo yan yana.", minutes: 90, price: 1400, posts: ["p/DhKuMjCATA6", "p/DhKueBzAPpg", "reel/DhKurNWA7Ge"] },
  { id: "balik", name: "Balık desenli", line: "Sütlü beyaz üstünde minik balıklar.", minutes: 120, price: 1600, posts: ["p/Dg_FFIrg-i7", "p/Dg_E5HOgCCu", "reel/Dg_F88dAZh1"] },
];
export const designById = (id: string): Design => [...WORKS, ...DESIGNS].find((d) => d.id === id) ?? DESIGNS[0];

/** ÖRNEK: randevu öncesi hatırlatma. */
export const PREP = "Eski kalıcı ojen varsa nota yaz, çıkarma süresini ona göre ayıralım.";
