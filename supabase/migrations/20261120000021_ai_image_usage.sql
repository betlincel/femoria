-- =====================================================================
-- Femoria — yapay zeka görsel düzenleme kullanım kaydı (günlük sınır için)
--   ayse-abla fonksiyonu (service role) başarılı her düzenlemeyi buraya yazar ve son 24 saati sayar.
--   Kullanıcılar bu tabloya hiç erişemez (RLS açık, politika yok).
--   Tekrar tekrar çalıştırılabilir.
-- =====================================================================
create table if not exists public.ai_image_usage (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  action     text not null check (action in ('remove_bg', 'replace_bg')),
  created_at timestamptz not null default now()
);
create index if not exists ai_image_usage_user_idx on public.ai_image_usage (user_id, created_at desc);
alter table public.ai_image_usage enable row level security;
revoke all on public.ai_image_usage from anon, authenticated;
grant all on public.ai_image_usage to service_role;
