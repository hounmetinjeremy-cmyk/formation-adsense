-- Vidéos TikTok partagées par les membres. Lecture et écriture uniquement via /api/tiktok.
create table if not exists public.tiktok_videos (
  video_id text primary key,
  handle text not null,
  google_sub text not null,
  created_at timestamptz not null default now()
);
alter table public.tiktok_videos enable row level security;
revoke all on public.tiktok_videos from anon, authenticated;
