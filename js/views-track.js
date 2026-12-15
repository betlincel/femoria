// Ürün görüntülenme sayımı: oturum başına aynı ürün bir kez sayılır (sessionStorage; yoksa bellekte).
import { trackProductView } from "./api.js";

const mem = new Set();
const KEY = "fe_viewed";

export function trackView(id) {
  if (!id) return;
  try {
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { /* yoksay */ }
    if (mem.has(id) || seen.includes(id)) return;
    mem.add(id);
    try { sessionStorage.setItem(KEY, JSON.stringify([...seen, id].slice(-200))); } catch { /* yoksay */ }
    trackProductView(id).catch(() => {});
  } catch { /* sayaç hiçbir zaman sayfayı bozmaz */ }
}
