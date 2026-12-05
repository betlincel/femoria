// Mesajlar — sohbet listesi
import { h, loading, emptyState, timeAgo, icon, safeImageUrl } from "../ui.js";
import { state } from "../store.js";
import { myConversations, photoUrl, subscribeIncoming } from "../api.js";
import { requireAuth } from "../router.js";
import { categoryIconName } from "../icons.js";

// tw-scope başlık sıfırlaması yüzünden boş durum başlığını elle biçimle
function empty(...a) {
  const el = emptyState(...a);
  el.querySelector("h3")?.classList.add("font-display", "text-xl", "text-ink", "mb-1");
  el.querySelector("p")?.classList.add("text-sm", "text-muted", "mb-4");
  return el;
}

export default async function render(root) {
  const wrap = h("div", { class: "tw-scope" });
  root.append(wrap);
  wrap.append(h("h1", { class: "font-display text-3xl text-wine mb-3" }, "Mesajlar"));
  if (!state.user) {
    wrap.append(empty("message", "Mesajlarınız burada görünür", "Mesajlaşmak için hesabınıza giriş yapın ya da üye olun.",
      h("button", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", onclick: () => requireAuth("/") }, "Giriş yap")));
    return;
  }
  const list = h("div", { class: "bg-white border border-line rounded-2xl overflow-hidden" }, loading());
  wrap.append(list);

  async function load() {
    const convs = await myConversations().catch(() => []);
    if (!convs.length) {
      list.replaceChildren(empty("message", "Henüz mesajınız yok", "Beğendiğiniz bir ürünün sayfasında \"Satıcıya yaz\"a dokunun.",
        h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/urunler" }, "Ürünlere bak")));
      return;
    }
    list.replaceChildren(...convs.map((c) => {
      const img = photoUrl(c.products?.photos?.[0]);
      const av = safeImageUrl(c.other.avatar_url);
      const name = c.other.full_name || "Komşu";
      return h("a", { class: "flex items-center gap-3 px-4 py-3 min-h-[76px] border-t border-line first:border-t-0 active:bg-wine-soft", href: `#/sohbet/${c.id}` },
        h("span", { class: "shrink-0 w-12 h-12 rounded-full overflow-hidden bg-wine-soft text-wine font-bold grid place-items-center" },
          av ? h("img", { src: av, alt: "", class: "w-full h-full object-cover" }) : name[0].toLocaleUpperCase("tr-TR")),
        h("span", { class: "flex-1 min-w-0" },
          h("span", { class: "flex items-baseline justify-between gap-2" },
            h("strong", { class: `truncate text-[15px] ${c.unread ? "text-ink" : "text-ink/90 font-semibold"}` }, name),
            h("span", { class: `shrink-0 text-xs ${c.unread ? "text-wine font-bold" : "text-muted"}` }, timeAgo(c.last_message_at))),
          h("span", { class: `block truncate text-sm ${c.unread ? "text-ink font-semibold" : "text-muted"}` }, c.products?.title || c.product_title || "Ürün", c.products ? null : " (kaldırıldı)"),
          h("span", { class: "block text-xs text-muted" }, c.iAmBuyer ? "Alıcısınız" : "Satıcısınız")),
        h("span", { class: "shrink-0 flex flex-col items-center gap-1.5" },
          img ? h("img", { src: img, alt: "", class: "w-11 h-11 rounded-lg object-cover bg-wine-soft" }) : h("span", { class: "w-11 h-11 rounded-lg bg-wine-soft text-muted grid place-items-center", "aria-hidden": "true" }, icon(categoryIconName(c.products?.category || c.product_category), 20)),
          c.unread ? h("span", { class: "w-2.5 h-2.5 rounded-full bg-wine", "aria-label": "Okunmamış" }) : null),
      );
    }));
  }

  await load();
  return subscribeIncoming(load);
}
