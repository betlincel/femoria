// Mesajlar — sohbet listesi
import { h, loading, emptyState, timeAgo, icon, safeImageUrl } from "../ui.js";
import { state } from "../store.js";
import { myConversations, getConversation, photoUrl, subscribeIncoming } from "../api.js";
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
  root.className = "app app-wide"; // masaüstünde sol liste + sağ sohbet önizlemesi
  const wrap = h("div", { class: "tw-scope md:mx-auto md:max-w-2xl lg:max-w-none" });
  root.append(wrap);
  wrap.append(h("h1", { class: "font-display text-3xl text-wine mb-3" }, "Mesajlar"));
  if (!state.user) {
    wrap.append(empty("message", "Mesajlarınız burada görünür", "Mesajlaşmak için hesabınıza giriş yapın ya da üye olun.",
      h("button", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", onclick: () => requireAuth("/") }, "Giriş yap")));
    return;
  }
  const list = h("div", { class: "bg-white border border-line rounded-2xl overflow-hidden lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto" }, loading());
  const pane = h("section", { class: "hidden lg:flex lg:sticky lg:top-36 lg:h-[calc(100vh-15rem)] lg:min-h-[320px] flex-col overflow-hidden rounded-2xl border border-line bg-white", "aria-live": "polite" });
  wrap.append(h("div", { class: "lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-6 lg:items-start" }, list, pane));
  const desktop = () => window.matchMedia("(min-width: 1024px)").matches;
  let convs = [], selected = null;
  const placeholder = () => pane.replaceChildren(h("div", { class: "m-auto max-w-xs px-6 py-10 text-center" },
    h("span", { class: "mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-wine-soft text-wine" }, icon("message", 30)),
    h("h2", { class: "font-display text-xl text-ink" }, "Bir sohbet seçin"),
    h("p", { class: "mt-1 text-sm leading-relaxed text-muted" }, "Soldaki listeden bir konuşmaya tıklayın; son mesajlar burada görünür.")));
  placeholder();

  async function select(c) {
    selected = c.id;
    list.querySelectorAll("a[data-id]").forEach((a) => a.classList.toggle("bg-wine-soft/40", a.dataset.id === c.id));
    pane.replaceChildren(loading());
    const full = await getConversation(c.id).catch(() => null);
    if (selected !== c.id) return;
    if (!full) return placeholder();
    const me = state.user.id;
    const name = c.other.full_name || "Komşu";
    const shown = (full.messages || []).slice(-12);
    pane.replaceChildren(
      h("header", { class: "flex shrink-0 items-center gap-3 border-b border-line px-5 py-3.5" },
        h("div", { class: "min-w-0 flex-1" },
          h("strong", { class: "block truncate text-base text-ink" }, name),
          h("span", { class: "block truncate text-sm text-muted" }, `${c.products?.title || c.product_title || "Ürün"} · ${c.iAmBuyer ? "Alıcısınız" : "Satıcısınız"}`)),
        h("a", { class: "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-wine px-5 text-sm font-bold text-white hover:bg-wine-hover", href: `#/sohbet/${c.id}` }, "Sohbeti aç", icon("arrow-right", 18))),
      h("div", { class: "flex flex-1 flex-col gap-2 overflow-y-auto bg-wine-soft/40 px-5 py-4" },
        shown.length ? shown.map((m) => {
          const mine = m.sender_id === me;
          return h("div", { class: `max-w-[75%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug ${mine ? "self-end bg-wine text-white" : "self-start border border-line bg-white text-ink"}` },
            m.body || (m.kind === "ses" ? "Sesli mesaj" : "Ek"),
            h("span", { class: `mt-1 block text-[11px] ${mine ? "text-white/70" : "text-muted"}` }, timeAgo(m.created_at)));
        }) : h("p", { class: "m-auto text-sm text-muted" }, "Henüz mesaj yok.")),
      h("footer", { class: "shrink-0 border-t border-line px-5 py-3 text-sm text-muted" }, "Yanıt yazmak için “Sohbeti aç”a tıklayın."));
  }

  async function load() {
    convs = await myConversations().catch(() => []);
    if (!convs.length) {
      pane.hidden = true;
      list.replaceChildren(empty("message", "Henüz mesajınız yok", "Beğendiğiniz bir ürünün sayfasında \"Satıcıya yaz\"a dokunun.",
        h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/urunler" }, "Ürünlere bak")));
      return;
    }
    list.replaceChildren(...convs.map((c) => {
      const img = photoUrl(c.products?.photos?.[0]);
      const av = safeImageUrl(c.other.avatar_url);
      const name = c.other.full_name || "Komşu";
      return h("a", { class: `flex items-center gap-3 px-4 py-3 min-h-[76px] border-t border-line first:border-t-0 active:bg-wine-soft lg:hover:bg-wine-soft/60 ${selected === c.id ? "lg:bg-wine-soft/40" : ""}`, href: `#/sohbet/${c.id}`, "data-id": c.id, onclick: (e) => { if (desktop()) { e.preventDefault(); select(c); } } },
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
    if (!selected && desktop()) select(convs[0]);
    else if (selected) list.querySelector(`a[data-id="${selected}"]`)?.classList.add("bg-wine-soft/40");
  }

  await load();
  return subscribeIncoming(load);
}
