// Ayarlar — ana liste 5 maddeyi geçmez: hitap, yazı büyüklüğü, sesli okuma, bildirimler, çıkış.
// Güvenlik ve gizlilik ayrı grupta (gece sessizliği, kadın satıcı koruması, KVKK).
import { paymentsEnabled } from "../config.js";
import { h, toast, ask, speak, sheet, icon, withIcon, canSpeak, stopSpeaking, GENDERS, hitap } from "../ui.js";
import { state, saveSettings, updateProfile, signOut } from "../store.js";
import { pageTitle } from "../components.js";
import { deleteMyAccount, askAssistant, updateBio } from "../api.js";
import { navigate } from "../router.js";
import { payoutBadge } from "../payout-nudge.js";
import { pushEnv, pushVisible, pushIsOn, enablePush, disablePush } from "../push.js";

async function logout() {
  await signOut();
  toast("Çıkış yaptınız.");
  navigate("/");
}

const GROUP = "scroll-mt-36 mb-2 mt-6 px-1 text-[13px] font-bold uppercase tracking-wide text-muted";
const CARD = "overflow-hidden rounded-2xl border border-line bg-white";
const ROW = "flex min-h-[60px] w-full items-center gap-3.5 border-t border-line px-4 py-2.5 text-left first:border-t-0 active:bg-wine-soft";

/** Liste satırı: ikonlu daire + başlık/açıklama + sağda anahtar, değer ya da ok. tag: a | button | label */
function row({ ico, title, help, trailing, tag = "div", danger = false, ...props }) {
  return h(tag, { class: `${ROW} ${danger ? "text-red-700" : ""}`, ...props },
    h("span", { class: `grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? "bg-red-50 text-red-700" : "bg-wine-soft text-wine"}` }, icon(ico, 20)),
    h("span", { class: "min-w-0 flex-1" },
      h("span", { class: `block text-[15px] font-semibold leading-snug ${danger ? "text-red-700" : "text-ink"}` }, title),
      help ? h("span", { class: "mt-0.5 block text-[13px] leading-snug text-muted" }, help) : null),
    trailing || null);
}
const chev = () => h("span", { class: "shrink-0 text-muted/70" }, icon("chevron-right", 20));
const valueEl = (text) => h("span", { class: "shrink-0 text-sm font-medium text-muted" }, text);

function toggle(label, checked, onChange, disabled = false) {
  return h("span", { class: `relative inline-block h-8 w-14 shrink-0 ${disabled ? "opacity-40" : ""}` },
    h("input", { type: "checkbox", checked, disabled, role: "switch", "aria-label": label, class: "peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0", onchange: (e) => onChange(e.target.checked) }),
    h("span", { class: "absolute inset-0 rounded-full bg-line transition-colors peer-checked:bg-wine peer-focus-visible:ring-2 peer-focus-visible:ring-wine/40" }),
    h("span", { class: "absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-6" }));
}
const switchRow = (ico, title, help, label, checked, onChange, disabled = false) => row({ ico, title, help, tag: "label", trailing: toggle(label, checked, onChange, disabled) });

const FONT_LABEL = (v) => ({ 1: "Normal", 1.15: "Büyük", 1.3: "Çok büyük" }[Number(v)] || "Normal");

export default async function render(root, { query }) {
  const s = state.settings;
  const p = state.profile || {};
  const loggedIn = !!state.user;
  const needLogin = () => { toast("Bu ayar için giriş yapmanız gerekiyor."); navigate("/giris"); };
  const guarded = (fn) => (v) => (loggedIn ? fn(v) : needLogin());

  // Yazı büyüklüğü: alt sayfada üç büyük seçenek
  const fontRow = () => {
    const v = valueEl(FONT_LABEL(state.settings.font_scale));
    return row({ ico: "type", title: "Yazı büyüklüğü", help: "Okumak zor geliyorsa yazıları büyütün.", tag: "button", type: "button", trailing: h("span", { class: "flex items-center gap-1" }, v, chev()),
      onclick: () => fontSheet(v) });
  };
  function fontSheet(valueEl) {
    sheet("Yazı büyüklüğü", (close) => {
      const list = h("div", { class: "stack" });
      const draw = () => list.replaceChildren(...[[1, "Normal"], [1.15, "Büyük"], [1.3, "Çok büyük"]].map(([v, l]) =>
        h("button", { class: "btn btn-secondary btn-choice", type: "button", "aria-pressed": String(Number(state.settings.font_scale) === v), style: { fontSize: `${Math.min(v, 1.15) * 1.1}rem`, minHeight: "56px" },
          onclick: async () => { await saveSettings({ font_scale: v }); valueEl.textContent = l; draw(); } }, l)));
      draw();
      return list;
    });
  }

  // Kategori bazlı e-posta tercihi (profiles.notification_prefs). Ana anahtar kapalıyken kategoriler pasif görünür.
  const notifCard = h("div", { class: CARD });
  const notifNote = h("p", { class: "mt-3 px-1 text-[13px] leading-snug text-muted" },
    "Bazı e-postalar kapatılamaz: sipariş iptali ve iade, sorun bildirimleri, ödeme hesabınızdaki değişiklikler ve ilanınızla ilgili uyarılar. Hesabınızın ve paranızın güvenliği için gönderilir. ",
    "Tüm bildirimler her zaman ", h("a", { class: "font-semibold text-wine underline", href: "#/bildirimler" }, "Bildirimler"), " sayfasında da görünür.");
  const prefOn = (cat) => { const v = state.profile?.notification_prefs?.[cat]; return cat === "oneri" ? v === true : v !== false; };
  async function setPref(cat, v) {
    if (v && cat === "oneri" && !(await ask("Öneri e-postalarına izin veriyor musunuz?",
      "Yeni üreticileri ve size uygun ürünleri ara sıra e-postayla önerelim. Bunlar tanıtım iletisidir; yalnızca onayınızla gönderilir, istediğiniz an buradan ya da e-postadaki bağlantıdan kapatabilirsiniz.",
      "Evet, izin veriyorum", "Vazgeç"))) return drawNotif();
    try { await updateProfile({ notification_prefs: { ...(state.profile?.notification_prefs || {}), [cat]: v } }); toast(v ? "Açtım." : "Kapattım."); }
    catch { toast("Kaydedilemedi, tekrar deneyin."); }
    drawNotif();
  }
  function drawNotif() {
    const off = state.settings.notifications_enabled === false;
    const sw = (ico, title, help, cat) => switchRow(ico, title, help, title, !off && prefOn(cat), (v) => setPref(cat, v), off);
    notifCard.replaceChildren(
      off ? row({ ico: "bell", title: "E-posta bildirimleri kapalı", help: "Yukarıdaki ana anahtarı açarsanız aşağıdakileri seçebilirsiniz." }) : null,
      sw("package", "Sipariş, ödeme ve kargo", "Yeni sipariş, ödeme onayı, kargo ve teslim hatırlatmaları.", "siparis"),
      sw("message", "Yeni mesajlar", "Mesaj aldığınızda haber veririz; aynı sohbet için en fazla yarım saatte bir. Mesajın içeriği e-postaya yazılmaz.", "mesaj"),
      sw("tag", "Teklifler", "Özel sipariş ve pazarlık tekliflerindeki gelişmeler.", "teklif"),
      sw("heart", "Favorilerimde fiyat düşüşü", "Favorinizdeki bir ürünün fiyatı düşünce; aynı ürün için 3 günde en fazla bir kez.", "fiyat"),
      sw("sparkles", "Yeni üreticiler ve öneriler", "İsteğe bağlı tanıtım iletisi. Varsayılan olarak kapalıdır; yalnızca onayınızla gönderilir.", "oneri"),
    );
  }
  drawNotif();

  // Telefona bildirim (web push): anahtar boş (PUSH.vapidPublicKey yok) ya da tarayıcı yoksa bu bölüm hiç görünmez
  const showPush = loggedIn && pushVisible();
  const pushCard = h("div", { class: CARD, id: "telefon-bildirim" });
  async function drawPush() {
    const e = pushEnv();
    const on = await pushIsOn(state.user?.id);
    let help = "Uygulama kapalıyken de yeni mesaj ve sipariş haberi telefonunuza düşer. Mesajın içeriği bildirimde görünmez.";
    let disabled = false;
    if (e.needsInstall) { help = "Ana ekrana ekleyince çalışır: Safari'de Paylaş düğmesine, sonra \"Ana Ekrana Ekle\"ye dokunun; uygulamayı oradan açıp bu anahtarı açın."; disabled = true; }
    else if (!e.supported || !e.secure) { help = "Bu tarayıcı telefona bildirim göndermeyi desteklemiyor."; disabled = true; }
    else if (e.permission === "denied" && !on) { help = "Bildirim izni kapalı. Tarayıcı ayarlarından Femoria için bildirime izin verin, sonra bu anahtarı açın."; disabled = true; }
    pushCard.replaceChildren(switchRow("bell", "Telefona bildirim gönder", help, "Telefona bildirim gönder", on, async (v) => {
      if (v) {
        const r = await enablePush(state.user.id);
        toast(r.ok ? "Açtım. Yeni mesaj ve siparişlerde haber vereceğim."
          : r.reason === "reddedildi" ? "Bildirim izni verilmedi. Tarayıcı ayarlarından açabilirsiniz."
          : r.reason === "kapatildi" ? "İzin penceresi kapandı; tekrar deneyebilirsiniz."
          : r.reason === "ana-ekran" ? "Önce Femoria'yı ana ekrana ekleyin."
          : "Bildirim açılamadı, biraz sonra tekrar deneyin.");
      } else { await disablePush(state.user.id); toast("Kapattım."); }
      drawPush();
    }, disabled));
  }
  if (showPush) drawPush().catch(() => {});

  root.className = "app app-wide"; // masaüstünde sol menü + sağ içerik için geniş kap
  const wrap = h("div", { class: "tw-scope pb-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 lg:items-start" });
  const content = h("div", { class: "min-w-0 md:mx-auto md:max-w-2xl lg:mx-0 lg:w-full" });
  root.append(pageTitle("Ayarlar", { back: true }), wrap);
  content.append(
    h("div", { class: `${GROUP} lg:!mt-0`, id: "genel" }, "Genel"),
    h("div", { class: CARD },
      loggedIn ? hitapRow() : null,
      fontRow(),
      canSpeak ? switchRow("volume", "Ayşe Abla sesli okusun",
        "Kapalıyken de her mesajın yanındaki hoparlöre dokunarak dinleyebilirsiniz.", "Sesli okuma", s.tts_enabled === true,
        (v) => { saveSettings({ tts_enabled: v }); if (v) speak("Sesli okuma açık.", { force: true }); else stopSpeaking(); }) : null,
      switchRow("bell", "E-posta bildirimleri", "Kapatırsanız tanıtım ve bilgilendirme e-postası göndermeyiz; hepsini sitede Bildirimler'de görürsünüz. Sipariş güvenliği için zorunlu e-postalar hariç.", "Bildirimler", s.notifications_enabled !== false,
        async (v) => { await saveSettings({ notifications_enabled: v }); drawNotif(); }),
      loggedIn ? null : row({ ico: "user", title: "Giriş yap / Üye ol", tag: "a", href: "#/giris", trailing: chev() }),
    ),

    loggedIn ? h("div", { class: GROUP, id: "magaza" }, "Mağazam") : null,
    loggedIn ? storeBlock() : null,

    showPush ? h("div", { class: GROUP, id: "telefon" }, "Telefona bildirim") : null,
    showPush ? pushCard : null,

    loggedIn ? h("div", { class: GROUP, id: "bildirim" }, "E-posta bildirimleri") : null,
    loggedIn ? notifCard : null,
    loggedIn ? notifNote : null,

    h("div", { class: GROUP, id: "guvenlik" }, "Güvenlik ve gizlilik"),
    h("div", { class: CARD },
      switchRow("moon", "Gece sessizliği", "22:00–08:00 arası mesajlar sessize alınır; karşı tarafa “sabah dönecek” notu gider.", "Gece sessizliği", !!p.quiet_hours_enabled,
        guarded((v) => updateProfile({ quiet_hours_enabled: v }))),
      switchRow("user-check", "Yalnız güvenilir alıcılar", "Sadece e-postası doğrulanmış ve daha önce alışveriş yapmış kişiler size yazabilir.", "Yalnız güvenilir alıcılar", !!p.only_trusted_messages,
        guarded((v) => updateProfile({ only_trusted_messages: v }))),
      row({ ico: "file", title: "Aydınlatma metni (KVKK)", tag: "a", href: "#/aydinlatma", trailing: chev(),
        help: state.profile?.kvkk_accepted_at ? `${new Date(state.profile.kvkk_accepted_at).toLocaleDateString("tr-TR")} tarihinde onayladınız` : null }),
    ),

    h("div", { class: GROUP, id: "yardim" }, "Yardım"),
    h("div", { class: CARD },
      row({ ico: "book", title: "Kullanım rehberi", tag: "a", href: "#/rehber", trailing: chev() }),
      row({ ico: "message", title: "Destek ve iletişim", tag: "a", href: "#/destek", trailing: chev() }),
    ),

    loggedIn ? h("div", { class: GROUP, id: "hesap" }, "Hesap") : null,
    loggedIn ? h("div", { class: CARD },
      row({ ico: "logout", title: "Çıkış yap", help: "Bu cihazdaki oturumunuz kapanır; bilgileriniz silinmez.", tag: "button", type: "button", onclick: logout, trailing: chev() }),
      row({ ico: "trash", title: "Hesabımı ve verilerimi sil", danger: true, tag: "button", type: "button", onclick: async () => {
        if (!(await ask("Hesabınızı silelim mi?", "Ürünleriniz, mesajlarınız ve tüm bilgileriniz kalıcı olarak silinir. Bu geri alınamaz.", "Evet, her şeyi sil", "Vazgeç"))) return;
        try { await deleteMyAccount(); toast("Hesabınız ve bilgileriniz silindi."); navigate("/"); }
        catch { toast("Silinemedi. Lütfen tekrar deneyin."); }
      } }),
    ) : null,
  );

  const sideItems = [["genel", "settings", "Genel"], loggedIn ? ["magaza", "bag", "Mağazam"] : null, loggedIn ? ["bildirim", "bell", "E-posta bildirimleri"] : null, ["guvenlik", "shield-check", "Güvenlik ve gizlilik"], ["yardim", "message", "Yardım"], loggedIn ? ["hesap", "user", "Hesap"] : null].filter(Boolean);
  wrap.append(
    h("nav", { class: "sticky top-36 hidden lg:block", "aria-label": "Ayar bölümleri" },
      h("ul", { class: "grid gap-1" }, sideItems.map(([id, ico, label]) => h("li", {},
        h("button", { type: "button", class: "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold text-ink hover:bg-wine-soft hover:text-wine", onclick: () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }) },
          h("span", { class: "text-wine" }, icon(ico, 20)), label))))),
    content);

  if (query.bolum === "bildirim") setTimeout(() => document.getElementById("bildirim")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  if (query.guvenlik) document.getElementById("guvenlik")?.scrollIntoView({ behavior: "smooth" });
  if (query.hitap) document.getElementById("hitap")?.click();
  if (query.bolum === "magaza") setTimeout(() => { document.getElementById("magaza")?.scrollIntoView({ behavior: "smooth" }); document.getElementById("bio-row")?.click(); }, 100);
  if (query.kvkk) navigate("/aydinlatma", { replace: true });
}

// Mağaza tanıtımı (Hakkımda) + online ödeme hesabı. Ayşe Abla kısa notlardan tanıtım yazar.
function storeBlock() {
  const p = state.profile || {};
  const openEditor = () => sheet("Mağaza tanıtımı", () => {
    const ta = h("textarea", { class: "input", id: "bio", rows: 5, maxlength: 600, placeholder: "Örn. Trabzon'da 20 yıldır reçel ve tarhana yapıyorum, katkısız." }, state.profile?.bio || "");
    const count = h("span", { class: "counter" }, `${ta.value.length}/600`);
    ta.addEventListener("input", () => (count.textContent = `${ta.value.length}/600`));
    const aiBtn = h("button", { type: "button", class: "btn btn-secondary", onclick: async () => {
      const notes = ta.value.trim();
      if (notes.length < 3) { toast("Önce birkaç kelimeyle ne yaptığınızı yazın; Ayşe Abla güzelleştirsin."); ta.focus(); return; }
      aiBtn.disabled = true; aiBtn.replaceChildren("Ayşe Abla yazıyor…");
      const ai = await askAssistant({ mode: "bio", notes });
      aiBtn.disabled = false; aiBtn.replaceChildren(...withIcon("sparkles", "Ayşe Abla güzelleştirsin"));
      if (ai?.bio) { ta.value = ai.bio; ta.dispatchEvent(new Event("input")); toast("Yazdım. Beğenmezseniz düzeltebilirsiniz, sonra Kaydet'e basın."); }
      else toast("Ayşe Abla şu an yazamadı; kendiniz yazıp kaydedebilirsiniz.");
    } }, ...withIcon("sparkles", "Ayşe Abla güzelleştirsin"));
    const save = h("button", { type: "button", class: "btn btn-primary", onclick: async () => {
      save.disabled = true;
      try { await updateBio(ta.value.trim()); state.profile && (state.profile.bio = ta.value.trim()); toast("Mağaza tanıtımınız kaydedildi."); }
      catch (e) { toast(e.message || "Kaydedilemedi."); }
      save.disabled = false;
    } }, "Kaydet");
    return h("div", { class: "stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Mağaza sayfanızda görünür. Kendinizi birkaç kelimeyle anlatın; Ayşe Abla güzel bir yazıya çevirsin."),
      ta, h("div", { class: "field-help" }, h("span", {}, "İletişim bilgisi (telefon, adres) yazmayın."), count),
      h("div", { class: "btn-row" }, aiBtn, save),
      h("a", { class: "link-btn", href: `#/magaza/${state.user.id}` }, ...withIcon("arrow-right", "Mağazamı gör")));
  });
  return h("div", { class: CARD },
    row({ ico: "bag", title: "Mağaza tanıtımı", help: p.bio ? "Mağaza sayfanızda görünür." : "Kendinizi birkaç kelimeyle anlatın.", tag: "button", type: "button", id: "bio-row", trailing: chev(), onclick: openEditor }),
    !paymentsEnabled() ? null : row({ ico: "wallet", title: "Ödeme hesabım", help: p.payout_ready ? "Online ödeme alabiliyorsunuz." : h("span", { class: "flex flex-wrap items-center gap-x-2 gap-y-1" }, payoutBadge("Kartla ödeme kapalı"), "Hesabınızı açın"), tag: "a", href: "#/odeme-hesabi", trailing: chev() }),
  );
}

// Hitap: "Hanım" / "Bey" / yalnız ad. Cinsiyet başkalarına gösterilmez.
function hitapRow() {
  const p = state.profile || {};
  const label = (v) => GENDERS.find(([k]) => k === v)?.[1] || "Seçilmedi";
  const val = valueEl(label(p.gender));
  return row({ ico: "user", title: "Cinsiyet ve hitap", help: "Size nasıl hitap edeceğimizi belirler.", tag: "button", type: "button", id: "hitap",
    trailing: h("span", { class: "flex items-center gap-1" }, val, chev()),
    onclick: () => sheet("Cinsiyet ve hitap", () => {
      const preview = h("div", { class: "small muted" });
      const group = h("div", { class: "stack", role: "radiogroup", "aria-label": "Cinsiyet" });
      const draw = (v) => {
        preview.textContent = `Size böyle hitap ediyoruz: "${hitap(p.full_name, v) || "—"}"`;
        group.replaceChildren(...GENDERS.map(([k, l]) => h("button", {
          type: "button", class: "btn btn-secondary btn-choice", role: "radio", style: { minHeight: "56px" },
          "aria-checked": String(v === k), "aria-pressed": String(v === k),
          onclick: async () => {
            try { await updateProfile({ gender: k }); p.gender = k; val.textContent = label(k); draw(k); toast("Kaydettim."); }
            catch { toast("Kaydedilemedi, tekrar deneyin."); }
          },
        }, l)));
      };
      draw(p.gender || null);
      return h("div", { class: "stack" }, group, preview);
    }) });
}
