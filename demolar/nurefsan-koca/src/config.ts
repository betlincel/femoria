/**
 * Salona ait her bilgi bu dosyada. Arayüzün geri kalanı buradan okur.
 * ÖRNEK işaretli alanlar demo içindir; teslimden önce salonun gerçek bilgisiyle değiştirilmeli.
 */
export const SALON = {
  name: "Nurefşan Koca",
  fullName: "Nurefşan Koca Beauty",
  instagram: "nurefsankocabeauty",
  /** true iken telefon ve adres "örnek" etiketiyle gösterilir, numara aranamaz. Gerçek bilgi girince false yapın. */
  sampleContact: true,
  /** Uluslararası biçim, ör. "+905321234567". */
  phone: "+905550000000",
  /** Boşsa telefon numarası kullanılır. */
  whatsapp: "",
  /** Haritada aranacak tam adres. Boşsa harita alanı yer tutucu gösterir. */
  address: "Kızılay Meydanı, Çankaya, Ankara",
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

export type CategoryId = "kirpik" | "kas" | "dudak" | "tirnak" | "cilt" | "makyaj";
export interface Treatment { id: string; name: string; minutes: number; price: number }
export interface Category { id: CategoryId; name: string; line: string; prep: string; treatments: Treatment[] }

/** ÖRNEK: hizmetler, süreler ve fiyatlar. */
export const CATEGORIES: Category[] = [
  {
    id: "kirpik", name: "Kirpik",
    line: "Tek tek uygulanan ipek kirpik ya da kendi kirpiğine kıvrım.",
    prep: "Göz makyajı olmadan gel. Lens kullanıyorsan yanında kabını getir.",
    treatments: [
      { id: "ipek-klasik", name: "İpek kirpik, klasik", minutes: 90, price: 1600 },
      { id: "ipek-volume", name: "İpek kirpik, volume", minutes: 120, price: 2100 },
      { id: "kirpik-lifting", name: "Kirpik lifting", minutes: 60, price: 1200 },
    ],
  },
  {
    id: "kas", name: "Kaş",
    line: "Yüzüne göre ölçülen, doğal duran bir çizgi.",
    prep: "Son bir hafta kaşlarını alma, şekil için pay kalsın.",
    treatments: [
      { id: "kas-tasarim", name: "Kaş tasarımı", minutes: 30, price: 450 },
      { id: "kas-laminasyon", name: "Kaş laminasyonu", minutes: 60, price: 1100 },
      { id: "microblading", name: "Kıl tekniği", minutes: 150, price: 5500 },
    ],
  },
  {
    id: "dudak", name: "Dudak",
    line: "Rujsuz da canlı görünen, senin tonunda bir renk.",
    prep: "Bir gün önceden dudaklarını nemlendir, peeling yapma.",
    treatments: [
      { id: "dudak-renk", name: "Dudak renklendirme", minutes: 120, price: 5000 },
      { id: "dudak-bakim", name: "Dudak bakımı", minutes: 30, price: 600 },
    ],
  },
  {
    id: "tirnak", name: "Tırnak",
    line: "Haftalarca bozulmayan oje, istediğin boy ve form.",
    prep: "Eski kalıcı ojen varsa not bölümüne yaz, çıkarma süresi ekleyelim.",
    treatments: [
      { id: "manikur", name: "Manikür", minutes: 45, price: 500 },
      { id: "kalici-oje", name: "Kalıcı oje", minutes: 60, price: 750 },
      { id: "protez-tirnak", name: "Protez tırnak", minutes: 120, price: 1500 },
    ],
  },
  {
    id: "cilt", name: "Cilt",
    line: "Cildinin o günkü haline göre seçilen bakım.",
    prep: "Bakımdan üç gün önce asit ve retinol kullanmayı bırak.",
    treatments: [
      { id: "cilt-klasik", name: "Klasik cilt bakımı", minutes: 60, price: 1300 },
      { id: "cilt-derin", name: "Derin temizlik", minutes: 90, price: 1900 },
    ],
  },
  {
    id: "makyaj", name: "Makyaj",
    line: "Günlük bir dokunuştan gelin makyajına kadar.",
    prep: "Temiz ve nemlendirilmiş ciltle gel. Beğendiğin bir fotoğraf varsa getir.",
    treatments: [
      { id: "gunluk-makyaj", name: "Günlük makyaj", minutes: 45, price: 1200 },
      { id: "davet-makyaj", name: "Davet makyajı", minutes: 90, price: 2500 },
      { id: "gelin-makyaj", name: "Gelin makyajı", minutes: 150, price: 7500 },
    ],
  },
];

export const TREATMENTS = CATEGORIES.flatMap((c) => c.treatments.map((t) => ({ ...t, category: c })));
export type TreatmentFull = (typeof TREATMENTS)[number];
export const treatmentById = (id: string): TreatmentFull => TREATMENTS.find((t) => t.id === id) ?? TREATMENTS[0];
export const DEFAULT_TREATMENT = "ipek-klasik";
