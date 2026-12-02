// Kargo firmaları ve takip bağlantıları. Takip numarası yalnız harf, rakam ve tire içerebilir.
export const CARGO = [
  { name: "Yurtiçi Kargo", url: (n) => `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${n}` },
  { name: "Aras Kargo", url: (n) => `https://kargotakip.araskargo.com.tr/mainpage.aspx?code=${n}` },
  { name: "MNG Kargo" },
  { name: "PTT Kargo", url: (n) => `https://gonderitakip.ptt.gov.tr/Track/Verify?q=${n}` },
  { name: "Sürat Kargo" },
  { name: "Hepsijet", url: (n) => `https://www.hepsijet.com/gonderi-takibi/${n}` },
  { name: "UPS", url: (n) => `https://www.ups.com/track?loc=tr_TR&tracknum=${n}` },
  { name: "Kolay Gelsin" },
  { name: "Diğer" },
];
export const CARGO_NAMES = CARGO.map((c) => c.name);

/** Takip numarasını temizler; geçersizse "" döner. */
export const cleanTracking = (t) => {
  const s = String(t || "").trim().replace(/\s+/g, "");
  return /^[A-Za-z0-9-]{4,40}$/.test(s) ? s : "";
};

/** Firmanın takip sayfası adresi (bilinmiyorsa null). */
export function trackingUrl(company, no) {
  const n = cleanTracking(no);
  const c = CARGO.find((x) => x.name === company);
  return n && c?.url ? c.url(encodeURIComponent(n)) : null;
}
