-- Appliqué via la migration contacts_statut.
create table if not exists public.contacts_statut (
  google_sub text primary key,
  nom text not null,
  phone text not null unique,
  groupe int not null,
  consent_at timestamptz not null default now()
);
alter table public.contacts_statut enable row level security;
revoke all on public.contacts_statut from anon, authenticated;

create or replace function public.join_statut(p_sub text, p_nom text, p_phone text)
returns int language plpgsql set search_path = public as $$
declare g int;
begin
  perform pg_advisory_xact_lock(727001);
  select groupe into g from contacts_statut where google_sub = p_sub;
  if g is not null then return g; end if;
  select coalesce(max(groupe), 1) into g from contacts_statut;
  if (select count(*) from contacts_statut where groupe = g) >= 100 then g := g + 1; end if;
  insert into contacts_statut(google_sub, nom, phone, groupe) values (p_sub, p_nom, p_phone, g);
  return g;
end $$;
revoke all on function public.join_statut(text,text,text) from public, anon, authenticated;
grant execute on function public.join_statut(text,text,text) to service_role;
