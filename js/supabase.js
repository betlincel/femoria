// Supabase istemcisi js/vendor/supabase.js dosyasından (sürüm 2.45.4) yüklenir; dış sunucudan kod çekilmez.
// index.html bu dosyayı modüllerden önce yükler ve window.supabase tanımlar.
const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const isConfigured =
  !!SUPABASE_URL && !!SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("YOUR-PROJECT") && !SUPABASE_ANON_KEY.includes("YOUR-ANON");

export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "femoria-auth",
        // PKCE: e-posta onay ve şifre yenileme bağlantıları ?code=... ile döner;
        // hash tabanlı yönlendiriciyle (#/...) çakışmaz.
        flowType: "pkce",
        detectSessionInUrl: true,
      },
    })
  : null;

export const NOT_CONFIGURED = "Supabase bağlantısı ayarlanmadı (js/config.js).";

/** E-posta bağlantılarının döneceği adres (hash olmadan). */
export const authRedirectUrl = () => `${location.origin}${location.pathname}`;
