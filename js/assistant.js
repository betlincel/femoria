// Ayşe Abla — her ekranın sağ altında yüzen asistan.
// Bölüm 3: persona, proaktif yardım tetikleyicileri ve "anket hissi vermeden" geri bildirim.
import { h, $, speak, stopSpeaking, ttsOn, canSpeak, micButton, icon, hitap } from "./ui.js";
import { ayseAvatar } from "./icons.js";
import { state, LS, saveSettings, onChange } from "./store.js";
import { navigate, currentScreen, onRoute } from "./router.js";
import { askAssistant, track, saveFeedback, logSearchRequest } from "./api.js";

const panel = () => $("#assistant-panel");
const fab = () => $("#assistant-fab");
const loadHistory = () => {
  try {
    const raw = JSON.parse(sessionStorage.getItem("femoria:ayse") || "[]");
    return Array.isArray(raw) ? raw.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-20) : [];
  } catch { return []; }
};
const history = loadHistory(); // {role, content}
const DAY = 864e5;
// "Sonra" → 7 gün boyunca kendiliğinden çıkmaz (tarayıcıyı kapatsanız da hatırlanır)
let snoozed = LS.get("ayse_snooze_until", 0) > Date.now();
let idleTimer = null;
let waitForSearch = false; // "Aradığınızı bulabildiniz mi?" → "Hayır" sonrası söylenen kelime kaydedilir
let log, choices;

// Metin olarak gelen bazı seçeneklerin doğrudan bir işi var.
const KNOWN_ACTIONS = {
  "Rehberi aç": () => { navigate("/rehber"); },
};

// Ayşe Abla'nın kullanıcıyı doğrudan götürebileceği sayfalar (sunucudan gelen anahtar burada yola çevrilir)
const PAGE_ROUTES = {
  sat: "/sat", urunler: "/urunler", sepet: "/sepet", favoriler: "/favoriler", siparislerim: "/siparislerim", mesajlar: "/mesajlar",
  kazanc: "/kazanclarim", "odeme-hesabi": "/odeme-hesabi", profil: "/profil", ayarlar: "/ayarlar", rehber: "/rehber", anasayfa: "/",
};
function routeFor(go) {
  if (!go) return null;
  if (PAGE_ROUTES[go]) return PAGE_ROUTES[go];
  if (go === "magazam") return state.user ? `/magaza/${state.user.id}` : "/giris";
  const m = String(go).match(/^kategori:([a-z0-9-]+)$/);
  return m ? `/urunler?kategori=${m[1]}` : null;
}

const save = () => { try { sessionStorage.setItem("femoria:ayse", JSON.stringify(history.slice(-20))); } catch { /* yoksay */ } };
// Hitap: "Ayşe Hanım", "Erdem Bey" ya da yalnız ad (cinsiyet belirtilmediyse)
const name = () => hitap(state.profile?.full_name, state.profile?.gender);

// ---------- Panel ----------
function buildPanel() {
  log = h("div", { class: "assistant-log", "aria-live": "polite" });
  choices = h("div", { class: "assistant-choices" });
  const input = h("input", { class: "input", placeholder: "Bana yazın…", "aria-label": "Ayşe Abla'ya yazın", enterkeyhint: "send" });
  const send = () => { const t = input.value.trim(); if (t) { input.value = ""; userSays(t); } };
  input.addEventListener("keydown", (e) => e.key === "Enter" && send());

  // Sesli okuma isteğe bağlı: başlıktaki hoparlör düğmesi açar/kapatır.
  const ttsBtn = h("button", { class: "icon-btn", type: "button" });
  const drawTts = () => {
    const on = ttsOn();
    ttsBtn.replaceChildren(icon(on ? "volume" : "volume-x", 22));
    ttsBtn.setAttribute("aria-pressed", String(on));
    ttsBtn.setAttribute("aria-label", on ? "Sesli okumayı kapat" : "Sesli okumayı aç");
    ttsBtn.title = on ? "Sesli okuma açık" : "Sesli okuma kapalı";
  };
  ttsBtn.addEventListener("click", async () => {
    const on = !ttsOn();
    await saveSettings({ tts_enabled: on });
    if (!on) stopSpeaking();
    drawTts();
  });
  drawTts();

  panel().replaceChildren(
    h("div", { class: "assistant-head" },
      ayseAvatar(48),
      h("div", { class: "who" }, h("strong", {}, "Ayşe Abla"), h("div", { class: "small muted" }, "Takıldığınız her an buradayım")),
      canSpeak ? ttsBtn : null,
      h("button", { class: "icon-btn", "aria-label": "Kapat", onclick: close }, icon("x", 22)),
    ),
    log,
    choices,
    h("div", { class: "assistant-input" },
      input,
      micButton({ size: "sm", label: "Konuşarak sorun", onText: (t) => (input.value = t), onEnd: (t) => t && (input.value = "", userSays(t)) }),
      h("button", { class: "send-btn", "aria-label": "Gönder", onclick: send }, icon("send")),
    ),
  );
  for (const m of history) addBubble(m.role === "user" ? "me" : "them", m.content, false);
}

function addBubble(who, text, scroll = true) {
  // Ayşe Abla'nın her mesajında isteğe bağlı "Dinle" düğmesi (otomatik okuma kapalı olsa da)
  const listen = who === "them" && canSpeak
    ? h("button", { class: "listen-btn", "aria-label": "Bu mesajı sesli dinle", title: "Dinle", onclick: () => speak(text, { force: true }) }, icon("volume"))
    : null;
  log.append(h("div", { class: `bubble ${who}` }, h("span", { class: "text" }, text), listen));
  if (scroll) log.scrollTop = log.scrollHeight;
}

let scrim = null;
const isPhone = () => window.matchMedia("(max-width: 899px)").matches;

export function open() {
  if (panel().hidden) {
    panel().hidden = false;
    fab().classList.remove("attn", "has-msg");
    fab().setAttribute("aria-expanded", "true");
    if (scrim) scrim.hidden = false;
    document.documentElement.classList.add("assistant-open");
    log.scrollTop = log.scrollHeight;
    panel().focus({ preventScroll: true });
    track("assistant_opened", { screen: currentScreen() });
  }
}

export function close() {
  const wasOpen = !panel().hidden;
  panel().hidden = true;
  if (scrim) scrim.hidden = true;
  document.documentElement.classList.remove("assistant-open");
  fab().setAttribute("aria-expanded", "false");
  stopSpeaking();
  if (wasOpen && isPhone()) fab().focus({ preventScroll: true });
}

/** Panel kapalıyken gelen mesaj: panel kendiliğinden açılmaz, yüzen düğme hafifçe nabız atar. */
function markUnread() {
  fab().classList.add("attn", "has-msg");
}

/** Ayşe Abla konuşur: balon + sesli okuma + seçenek düğmeleri. */
export function say(text, buttons = [], { open: doOpen = true } = {}) {
  if (doOpen) open();
  addBubble("them", text);
  history.push({ role: "assistant", content: text });
  save();
  if (panel().hidden) markUnread(); else speak(text); // kapalı panelde sesli okuma yapılmaz
  setChoices(buttons);
}

function setChoices(buttons) {
  choices.replaceChildren(...buttons.map((b) => {
    const btn = typeof b === "string" ? { label: b } : b;
    return h("button", {
      class: `btn ${btn.primary ? "btn-primary" : "btn-secondary"}`,
      onclick: () => {
        setChoices([]);
        addBubble("me", btn.label);
        history.push({ role: "user", content: btn.label });
        save();
        const action = btn.action || KNOWN_ACTIONS[btn.label];
        action ? action() : userSays(btn.label, { echo: false });
      },
    }, btn.label);
  }));
}

/** "Burayı göster": ekrandaki düğmeyi parlatır. */
export function highlight(key) {
  // Masaüstünde alt menü gizlidir; aynı işin başlıktaki karşılığını ("…-top") parlat.
  const el = [...document.querySelectorAll(`[data-highlight="${key}"], [data-highlight="${key}-top"]`)]
    .find((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed");
  if (!el) return;
  el.classList.add("pulse-highlight");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => el.classList.remove("pulse-highlight"), 6000);
  el.addEventListener("click", () => el.classList.remove("pulse-highlight"), { once: true });
}

// ---------- Kullanıcı konuşur ----------
async function userSays(text, { echo = true } = {}) {
  if (echo) {
    addBubble("me", text);
    history.push({ role: "user", content: text });
    save();
  }
  track("assistant_message", { screen: currentScreen() });
  setChoices([]);
  if (waitForSearch) {
    waitForSearch = false;
    logSearchRequest(text);
    track("search_request", { source: "assistant" });
  }
  const thinking = h("div", { class: "bubble them muted" }, "…");
  log.append(thinking);

  const ai = await askAssistant({ mode: "chat", messages: history, screen: currentScreen(), userName: name() });
  thinking.remove();
  const res = sanitizeReply(ai) || sanitizeReply(scripted(text));
  say(res.reply, res.buttons.map((b) => ({ label: b })), { open: true });
  // Panel açık kalır; yalnız kullanıcı kapatınca kapanır
  if (res.highlight) setTimeout(() => highlight(res.highlight), 250);
  const target = routeFor(res.go);
  if (target) setTimeout(() => navigate(target), 900); // cevabı okuyabilsin, sonra sayfaya götür
  else if (res.search) {
    navigate(`/urunler?q=${encodeURIComponent(res.search)}`);
  }
}

/** Sunucudan gelen cevabı beklenen biçime zorlar: yalnız düz metin, beyaz listeli yönlendirme, güvenli seçici. */
function sanitizeReply(r) {
  if (!r || typeof r !== "object" || typeof r.reply !== "string" || !r.reply.trim()) return null;
  return {
    reply: r.reply.slice(0, 1500),
    buttons: Array.isArray(r.buttons) ? r.buttons.filter((b) => typeof b === "string" && b.trim()).map((b) => b.slice(0, 60)).slice(0, 6) : [],
    highlight: typeof r.highlight === "string" && /^[a-z0-9-]{1,40}$/i.test(r.highlight) ? r.highlight : null,
    go: typeof r.go === "string" ? r.go : null, // routeFor beyaz listeyle yola çevirir
    search: typeof r.search === "string" ? r.search.slice(0, 100) : null,
  };
}

// Yapay zeka bağlı değilken basit, kurallı cevaplar.
function scripted(text) {
  const t = text.toLocaleLowerCase("tr-TR");
  if (/(sat|koy|yükle|ilan|vitrin)/.test(t))
    return { reply: "Sizi ürün ekleme sayfasına götürüyorum.", go: "sat" };
  if (/(sipariş)/.test(t)) return { reply: "Siparişlerinize götürüyorum.", go: "siparislerim" };
  if (/(kazanç|kazanc|param)/.test(t)) return { reply: "Kazancınızı gösteriyorum.", go: "kazanc" };
  if (/(sepet)/.test(t)) return { reply: "Sepetinize götürüyorum.", go: "sepet" };
  if (/(favori)/.test(t)) return { reply: "Favorilerinize götürüyorum.", go: "favoriler" };
  if (/(mesaj|yaz|konuş|cevap)/.test(t))
    return { reply: "Mesajlarınıza götürüyorum.", go: "mesajlar" };
  if (/(fiyat|kaç lira|para)/.test(t))
    return { reply: "Ürün koyarken benzerlerinin fiyatını ben söylerim. Karar sizin.", buttons: ["Bir şey satmak istiyorum"] };
  if (/(alışveriş|almak|bak)/.test(t))
    return { reply: "Tüm ürünler \"Ürünler\" düğmesinde. Yandan il ve ilçe seçebilirsiniz.", highlight: "nav-urunler" };
  if (/(nasıl|öğren|rehber|kitap)/.test(t))
    return { reply: "Size küçük bir kitapçık hazırladım. Birlikte okuyalım mı?", buttons: ["Rehberi aç"] };
  const m = t.match(/(?:yakınımda|var mı|arıyorum|lazım)\s*(.*)/);
  if (m || /(ev |mantı|reçel|salça|erişte|tarhana|patik|örgü|kolye)/.test(t)) {
    return { reply: "Hemen bakıyorum. Yakınınızdakileri gösteriyorum.", search: t.replace(/(yakınımda|var mı|arıyorum|lazım|\?)/g, "").trim() };
  }
  return { reply: "Tam anlayamadım. Satmak mı, almak mı istiyorsunuz?", buttons: ["Bir şey satmak istiyorum", "Alışveriş yapmak istiyorum"] };
}

// ---------- Proaktif yardım (3.2) ----------
// Kendiliğinden çıkan yardım teklifleri: en çok günde bir kez (hangi tür olursa olsun)
function nudge(text, buttons) {
  if (snoozed || !panel().hidden) return;
  if (Date.now() - LS.get("ayse_last_nudge", 0) < DAY) return;
  LS.set("ayse_last_nudge", Date.now());
  fab().classList.add("nudge");
  setTimeout(() => fab().classList.remove("nudge"), 4000);
  say(text, buttons, { open: false });
}

function snooze() {
  snoozed = true;
  LS.set("ayse_snooze_until", Date.now() + 7 * DAY);
  say("Tabii, acele yok. Ben buradayım; ihtiyacınız olursa sağ alttaki Ayşe Abla düğmesine dokunmanız yeterli.", [], { open: true });
  setTimeout(close, 3500);
}

const later = { label: "Sonra", action: snooze };

function firstVisit() {
  // Panel kendiliğinden açılmaz: yalnız küçük düğme nabız atar, dokunan açar
  say("Hoş geldiniz! Ben Ayşe Abla. Burada size yardım edeceğim.", [], { open: false });
  setTimeout(() => say("Bugün ne yapmak istersiniz?", [
    { label: "Bir şey satmak istiyorum", primary: true, action: () => {
      say("Ne güzel! Hadi ilkini birlikte satışa çıkaralım. 3 dakika sürer.", [
        { label: "Hadi başlayalım", primary: true, action: () => { navigate("/sat"); } },
        { label: "Önce nasıl olduğunu göster", action: () => { navigate("/rehber#satmak"); } },
        later,
      ]);
    } },
    { label: "Alışveriş yapmak istiyorum", action: () => {
      say("El emeği ürünlere bakalım.", [
        { label: "Göster bana", primary: true, action: () => { navigate("/urunler"); } }, later,
      ]);
    } },
    { label: "Sadece bakıyorum", action: () => { say("Tabii, rahatça gezin. Ben buradayım.", []); setTimeout(close, 2500); } },
  ], { open: false }), 700);
}

function resetIdle() {
  clearTimeout(idleTimer);
  if (snoozed) return;
  idleTimer = setTimeout(() => {
    if (document.hidden || !panel().hidden) return;
    if (["sat", "odeme", "sohbet", "giris", "mesajlar"].includes(currentScreen())) return; // iş yaparken bölme
    nudge("Yardım edeyim mi?", [{ label: "Evet", primary: true, action: () => say("Ne yapmak istiyorsunuz? Söyleyebilir ya da yazabilirsiniz.") }, later]);
  }, 60000);
}

// Aynı düğmeye 2 saniyede 3 kez dokunma: "Bir şey ters gitti galiba"
let taps = [];
function onTap(e) {
  const target = e.target.closest("button, a, .tile");
  if (!target || target.closest("#assistant-panel, #assistant-fab")) return;
  const now = Date.now();
  taps = taps.filter((t) => now - t.at < 2000 && t.el === target);
  taps.push({ el: target, at: now });
  if (taps.length >= 3) {
    taps = [];
    nudge("Bir şey ters gitti galiba, birlikte bakalım.", [{ label: "Evet, yardım et", primary: true, action: () => say("Ne yapmaya çalışıyordunuz?") }, later]);
  }
}

// Yarım kalan ürün: "Reçeliniz yarım kalmıştı, bitirelim mi?"
function checkUnfinishedDraft() {
  const draft = LS.get("draft");
  if (!draft || currentScreen() === "sat") return;
  const age = Date.now() - (draft.updatedAt || 0);
  if (age < 6 * 3600e3 || Date.now() - LS.get("ayse_draft_nudged", 0) < 3 * DAY) return;
  LS.set("ayse_draft_nudged", Date.now());
  const what = draft.title ? `"${draft.title}"` : "Ürününüz";
  nudge(`${what} yarım kalmıştı, bitirelim mi?`, [
    { label: "Bitirelim", primary: true, action: () => { navigate("/sat"); } }, later,
  ]);
}

// ---------- Geri bildirim (3.3): tek soru, tek dokunuş, haftada en fazla 2 ----------
function canAskFeedback(key) {
  const asked = LS.get("feedback_asked", {});
  if (asked[key]) return false;
  const week = (LS.get("feedback_times", [])).filter((t) => Date.now() - t < 7 * 864e5);
  return week.length < 2 && LS.get("feedback_snooze_until", 0) < Date.now();
}

export function askFeedback(key, question, answers, onAnswer) {
  if (!canAskFeedback(key)) return false;
  LS.set("feedback_asked", { ...LS.get("feedback_asked", {}), [key]: Date.now() });
  LS.set("feedback_times", [...LS.get("feedback_times", []), Date.now()]);
  say(question, [
    ...answers.map((a) => ({ label: a, action: async () => {
      await saveFeedback(key, a);
      if (onAnswer) onAnswer(a);
      else { say("Söylediğiniz için teşekkürler. Bunu ekibe ilettim."); setTimeout(close, 3000); }
    } })),
    { label: "Sonra", action: () => {
      LS.set("feedback_snooze_until", Date.now() + 7 * 864e5); // o hafta tekrar sorulmaz
      say("Tabii, acele yok."); setTimeout(close, 2000);
    } },
  ], { open: false });
  return true;
}

function scheduleBrowseFeedback() {
  // Sitede 5 dakika geçtikten sonra: "Aradığınızı bulabildiniz mi?"
  setTimeout(() => {
    if (!panel().hidden || snoozed) return;
    askFeedback("arama_basarisi", "Bir süredir bakınıyorsunuz. Aradığınızı bulabildiniz mi?", ["Evet", "Biraz", "Hayır"], (a) => {
      if (a === "Hayır" || a === "Biraz") {
        say("Söyleyin, ben bakayım. Ne arıyordunuz?", []);
        waitForSearch = true;
      } else {
        say("Çok sevindim! İyi alışverişler."); setTimeout(close, 2500);
      }
    });
  }, 5 * 60e3);
}


// ---------- Dış olaylar ----------
export function assistantEvent(event, payload) {
  if (event === "message_received" && !LS.get("first_message_seen")) {
    LS.set("first_message_seen", true);
    nudge("İlk mesajınız geldi! Nasıl cevap verilir göstereyim mi?", [
      { label: "Göster bana", primary: true, action: () => { navigate(`/sohbet/${payload.conversation_id}`); setTimeout(() => say("Alttaki hazır cevaplardan birine dokunmanız yeterli. Ya da mikrofona basıp konuşun."), 900); } },
      later,
    ]);
  }
  if (event === "product_published") {
    setTimeout(() => askFeedback("urun_koyma", "Ürün koymak nasıldı?", ["Kolaydı", "İdare eder", "Zorlandım"], (a) => {
      if (a.includes("Zorlandım") || a.includes("İdare")) {
        say("Söylediğiniz için teşekkürler. En çok neresi zorladı?", ["Fotoğraf", "Anlatmak", "Fiyat", "Kendim söyleyeyim"].map((x) => ({
          label: x, action: () => { saveFeedback("urun_koyma_zorluk", x); say("Bunu ekibe ilettim. Bir dahakine daha kolay olacak."); setTimeout(close, 3000); },
        })));
      } else { say("Çok sevindim! İlk satışınız hayırlı olsun."); setTimeout(close, 3000); }
    }), 1500);
  }
  if (event === "first_sale") {
    askFeedback("sohbet_deneyimi", `${name() ? name() + ", " : ""}müjde! İlk satışınız hayırlı olsun. Alıcıyla konuşmak nasıldı?`,
      ["Kolaydı", "İdare eder", "Zorlandım"], (a) => {
        if (a.includes("Kolay")) { say("Ne güzel! Böyle devam."); setTimeout(close, 2500); return; }
        say("Söylediğiniz için teşekkürler. En çok neresi zorladı?", ["Ne yazacağımı bilemedim", "Ses kaydı", "Fiyat konuşmak"].map((x) => ({
          label: x, action: () => { saveFeedback("sohbet_zorluk", x); say("Bunu ekibe ilettim. Sohbette hazır cevaplar size yardım eder."); setTimeout(close, 3000); },
        })));
      });
  }
  if (event === "guide_read") {
    setTimeout(() => askFeedback("rehber_etkisi", "Anlattıklarım işinize yaradı mı?", ["Evet", "Biraz", "Hayır"]), 500);
  }
}

// ---------- Başlat ----------
export function initAssistant() {
  buildPanel();
  // Telefonda panel açılınca arkası hafifçe kararır; boş yere dokunmak paneli kapatır
  scrim = h("div", { class: "assistant-scrim", hidden: true, onclick: close });
  panel().before(scrim);
  panel().setAttribute("tabindex", "-1");
  panel().setAttribute("aria-modal", "true");
  fab().setAttribute("aria-expanded", "false");
  fab().setAttribute("aria-haspopup", "dialog");
  document.addEventListener("keydown", (e) => {
    if (panel().hidden || document.querySelector("#sheet-root > .sheet-backdrop:not(.closing)")) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const items = [...panel().querySelectorAll("button:not([disabled]), input, a[href]")].filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (!panel().contains(document.activeElement) || document.activeElement === panel()) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  // Android geri tuşu (Capacitor): açık panel önce kapanır
  window.addEventListener("femoria:back", (e) => { if (!e.defaultPrevented && !panel().hidden) { close(); e.preventDefault?.(); } });
  if (!LS.get("ayse_intro_done")) fab().classList.add("attn"); // ilk açılışta yalnız küçük düğme nabız atar
  // Çıkışta (ya da kullanıcı değişince) konuşma geçmişi silinir
  let lastUser = state.user?.id ?? null;
  onChange((s) => {
    const now = s.user?.id ?? null;
    if (lastUser && now !== lastUser) { history.length = 0; log.replaceChildren(); choices.replaceChildren(); try { sessionStorage.removeItem("femoria:ayse"); } catch { /* yoksay */ } }
    lastUser = now;
  });
  fab().addEventListener("click", () => {
    if (panel().hidden) {
      open();
      if (!log.children.length) say(`Merhaba${name() ? " " + name() : ""}! Size nasıl yardım edebilirim?`, [
        "Bir şey satmak istiyorum", "Alışveriş yapmak istiyorum", "Rehberi aç",
      ]);
    } else close();
  });

  ["pointerdown", "keydown", "scroll"].forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));
  document.addEventListener("click", onTap, true);
  onRoute(() => { resetIdle(); setTimeout(checkUnfinishedDraft, 1500); });

  const lastVisit = LS.get("last_visit");
  if (!LS.get("ayse_intro_done")) {
    LS.set("ayse_intro_done", true);
    setTimeout(firstVisit, 1200);
  } else if (lastVisit && Date.now() - lastVisit > 14 * 864e5) {
    setTimeout(() => askFeedback("geri_donus", "Sizi özledik! Ara verirken sizi zorlayan bir şey oldu mu?", ["Vakit bulamadım", "Bir yerde takıldım", "Hayır, her şey iyi"]), 1500);
  } else {
    scheduleBrowseFeedback();
  }
}

