// Çizgi ikon seti (24×24, Lucide tarzı). Emoji yerine tutarlı, sade ikonlar.
// Her ikon tek renk (currentColor) çizer; boyut ve renk CSS'ten gelir.

import { groupSlugOf } from "./categories-data.js";

const P = {
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  "map-pin": '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  "user-check": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  "shield-check": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="3" rx="1.5"/><rect width="7" height="7" x="3" y="14" rx="1.5"/><rect width="7" height="7" x="14" y="14" rx="1.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  keyboard: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M10 13h4M8 17h8"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  "arrow-right": '<path d="M5 12h14M12 5l7 7-7 7"/>',
  volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  "volume-x": '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  sos: '<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24M14.83 9.17l4.24-4.24M14.83 14.83l4.24 4.24M9.17 14.83l-4.24 4.24"/><circle cx="12" cy="12" r="4"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  "file-audio": '<path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  // Kategoriler: elle çizilmiş gibi, hafif eğri çizgili ürün nesneleri (ana renk currentColor)
  "cat-yemek": '<path d="M6.6 8.6C5.6 10 5.4 11.6 5.6 14l.3 5.4c.1 1.5 1 2.3 2.5 2.3l7.4-.1c1.5 0 2.3-.8 2.4-2.2l.3-5.5c.1-2.3 0-3.9-1-5.3"/><path d="M6.5 5.7c0-.8.5-1.2 1.2-1.2l8.6-.1c.8 0 1.2.4 1.1 1.2l-.1 2.2c0 .6-.4 1-1 1H7.7c-.7 0-1.1-.4-1.2-1z"/><path d="M12 18c-1.9-1.2-2.6-2-2.6-3a1.2 1.2 0 0 1 2.6-.4 1.2 1.2 0 0 1 2.6.4c0 1-.7 1.8-2.6 3z"/>',
  "cat-orgu": '<path d="M11.2 6.4c4.4-.4 7.6 2.6 7.6 6.5s-3.4 7.3-7.6 7.1c-4.2-.2-7.2-3.4-7-7.2.2-3.6 3-6.1 7-6.4z"/><path d="M5.2 11.6c3.6 1.8 8.4 1.2 13-1.4"/><path d="M4.8 15.2c4 1.7 9 1.2 13.4-1.6"/><path d="M14.4 7.2 20.6 2M16 9.4l5-3.8"/><path d="M16.6 18.8c2 1.4 3.2.2 4.6.8"/>',
  "cat-taki": '<path d="M4 4.6c.6 8 4.2 12.4 8 12.4s7.4-4.4 8-12.4"/><circle cx="5.4" cy="9.2" r="1.1"/><circle cx="7.4" cy="12.6" r="1.3"/><circle cx="10" cy="15.2" r="1.2"/><circle cx="14" cy="15.2" r="1.2"/><circle cx="16.6" cy="12.6" r="1.3"/><circle cx="18.6" cy="9.2" r="1.1"/><path d="M12 17.2c2 1.9 2.8 3.6 0 5.6-2.8-2-2-3.7 0-5.6z"/>',
  "cat-ev-susu": '<path d="M9.8 11.2c0-1.4.9-1.9 1.1-2.8h2.4c.3.9 1.2 1.4 1.2 2.8 2.6 2.1 3.1 5.6 2.1 8.2-.6 1.6-2.1 2.4-4.5 2.4s-3.9-.8-4.5-2.4c-1-2.6-.5-6.1 2.2-8.2z"/><path d="M8 15.8c2.3 1.1 6 1.1 8.5-.1"/><path d="M12 8.2C10.4 6 8.2 4.4 6.8 3"/><path d="M12.4 8.2c.5-2.4 1.1-4.2 1.4-5.6"/><path d="M13 8.6c2-1.2 3.6-2.8 5-4.4"/><circle cx="6.4" cy="2.9" r="1.2"/><circle cx="14" cy="2" r="1"/><circle cx="18.4" cy="3.7" r="1.2"/>',
  "cat-kurutmalik": '<path d="M2.6 4.4c4.6 1.8 13.2 1.8 18.8-.4"/><path d="M5.4 4.9c-1.2 2.2-.9 5.8.8 9.4.8 1.7 1.8 1.5 1.6 0-.5-3.4-.2-6.6-1.1-9.4"/><path d="M12 5.4v1.2"/><circle cx="12" cy="9.6" r="2.8"/><path d="M15.2 5.6c-1.4 3.2-1.1 8.6.9 13.2.9 2 2.1 1.7 1.9-.1-.7-4.4-.1-9.2-1.2-13z"/>',
  "cat-diger": '<path d="M5.4 5.2c0-.7 2.7-1.4 6.6-1.4s6.6.7 6.6 1.4-2.7 1.4-6.6 1.4-6.6-.7-6.6-1.4z"/><path d="M6.6 6.4v11.6c1.5.9 9.3.9 10.8 0V6.4"/><path d="M5.4 18.8c0-.7 2.7-1.4 6.6-1.4s6.6.7 6.6 1.4-2.7 1.4-6.6 1.4-6.6-.7-6.6-1.4z"/><path d="M8 9.4l7.6-1.2M8 13l7.6-1.2"/><circle cx="19" cy="17.6" r="2.8"/>',
  "cat-hediyelik": '<path d="M4.8 10.6l14.4-.2-.3 9.4c0 .8-.5 1.2-1.3 1.2L6.3 21c-.8 0-1.3-.4-1.3-1.2z"/><path d="M3.6 7.6l16.8-.1-.2 3.1-16.6.1z"/><path d="M11 7.6l.1 13.4M13.2 7.6v13.4"/><path d="M12 7.4C9.2 7 6.4 5.8 6.8 3.9 7.2 2.2 10 3 12 7.4zM12 7.4c2.8-.4 5.6-1.6 5.2-3.5-.4-1.7-3.2-.9-5.2 3.5z"/>',
  "cat-giyim": '<path d="M9.2 2.6 10 7M14.6 2.6 13.8 7"/><path d="M9.8 6.8c1 1 3.2 1 4.2 0l.8 4.2c0 .6-.1.9-.5 1.1l-4.8.1c-.4-.3-.5-.6-.5-1.1z"/><path d="M9 12.2c-.6 3.4-2.2 6.6-4.4 8.6 4.2 1 10.8 1 14.8 0-2.2-2-3.8-5.2-4.4-8.6"/><path d="M11 14.2c-.4 2.2-1 4-2.2 5.6M13.6 14.2c.4 2.2 1.1 4 2.4 5.6"/>',
  "cat-bebek": '<path d="M5.6 4.6l9-.3.4 6c.1 1.4 1.4 2 3 2.6 2.4.9 3.2 2.6 2.4 4.2-.6 1.3-2.4 1.8-4.6 1.8l-7.2.1c-1.7 0-2.6-1-2.5-2.6z"/><path d="M5.2 4.4c3-1 6.4-1 9.4-.1"/><path d="M5.2 9.8l9.6-1.4"/><path d="M7 13l1 1.2 1-1.2M11 12.8l1 1.2 1-1.2M8.4 16.2l1 1.2 1-1.2"/>',
  "cat-bakim": '<path d="M3.6 15.2c0-1.2.8-1.9 1.9-2l9.2-1c1.3-.1 2.1.6 2.2 1.8l.5 4.6c.1 1.2-.6 2-1.8 2.1l-9.3.7c-1.2.1-1.9-.7-2-1.8z"/><path d="M9.6 17.4c1.2.1 2.4-.9 2.9-2.3-1.4 0-2.8.8-2.9 2.3z"/><circle cx="6" cy="7.6" r="2.4"/><circle cx="10.4" cy="4.6" r="1.4"/><path d="M19.4 20c1-4 1.2-9.4 0-14.4"/><path d="M18.6 8.6c.8 1 1.6 1 2 .2M18.8 11.8c.8 1 1.6 1 2.1.2M19 15c.8 1 1.6 1 2.1.2"/>',
  "cat-bahce": '<path d="M7 13.8h10.2l-1.2 6.4c-.1.6-.6 1-1.2 1H9.4c-.6 0-1.1-.4-1.2-1z"/><path d="M5.8 11.6l12.4-.1v2.4H6z"/><path d="M12 11.4c.1-2.6-.5-4.6.2-7"/><path d="M12 9.6C8.2 10.2 5.4 8.2 5.2 5c3.6-.2 6.4 1.4 6.8 4.6z"/><path d="M12.2 7C12.5 3.8 15 2 18.6 2.2c.2 3.2-2.6 5.2-6.4 4.8z"/>',
};

export function iconSVG(name, size = 24) {
  const body = P[name] || P["cat-diger"];
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** DOM öğesi olarak ikon. */
export function icon(name, size = 24, cls = "") {
  const t = document.createElement("template");
  t.innerHTML = iconSVG(name, size);
  const el = t.content.firstChild;
  if (cls) el.classList.add(...cls.split(" "));
  return el;
}

// Alt kategoriler ana kategorinin simgesini kullanır (ör. "orgu-canta" → "cat-orgu")
export const categoryIconName = (slug) => { const g = `cat-${groupSlugOf(slug)}`; return P[g] ? g : "cat-diger"; };

// ---------- Ayşe Abla avatarı (düz illüstrasyon, sabit görünüm: başı açık) ----------
export function ayseAvatarSVG(size = 44) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <circle cx="24" cy="24" r="24" fill="#F3E0E7"/>
    <path d="M9.5 48c.8-8.6 6.8-13.6 14.5-13.6S37.7 39.4 38.5 48z" fill="#6E1E39"/>
    <path d="M15.2 27.5C14 17 18.6 12.5 24 12.5s10 4.5 8.8 15c-.6-4.6-3.4-8.4-8.8-8.8-5.4.4-8.2 4.2-8.8 8.8z" fill="#4A2E22"/>
    <circle cx="24" cy="11.6" r="3.6" fill="#4A2E22"/>
    <ellipse cx="24" cy="25.5" rx="7.4" ry="8.4" fill="#E9BC9C"/>
    <circle cx="21.2" cy="24.6" r=".95" fill="#3B2A20"/><circle cx="26.8" cy="24.6" r=".95" fill="#3B2A20"/>
    <path d="M21.3 29c1.6 1.1 3.8 1.1 5.4 0" stroke="#8A4F35" stroke-width="1.2" fill="none" stroke-linecap="round"/>
  </svg>`;
}

export function ayseAvatar(size) {
  const t = document.createElement("template");
  t.innerHTML = ayseAvatarSVG(size).trim();
  return t.content.firstChild;
}
