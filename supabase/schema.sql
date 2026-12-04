-- Schéma appliqué sur le projet Supabase "formation-adsense" (schéma public).
create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  pseudo text, ref_code text unique not null, referred_by text,
  momo_operator text, momo_number text, paid boolean not null default false,
  created_at timestamptz default now());
create table public.payments(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id), amount int not null default 1000,
  status text not null default 'pending' check (status in ('pending','approved','failed')),
  provider_ref text unique, referrer_code text, created_at timestamptz default now());
create table public.referrals(
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id),
  referee_id uuid not null unique references public.profiles(id),
  coins int not null default 1, created_at timestamptz default now());
create table public.withdrawals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id), coins int not null check (coins>0),
  amount int not null, operator text not null, number text not null,
  status text not null default 'pending' check (status in ('pending','paid','rejected')),
  created_at timestamptz default now());

alter table public.profiles enable row level security;
alter table public.payments enable row level security;
alter table public.referrals enable row level security;
alter table public.withdrawals enable row level security;

create policy "profil lecture" on public.profiles for select using (auth.uid()=id);
create policy "profil creation" on public.profiles for insert with check (auth.uid()=id and paid=false);
create policy "profil maj" on public.profiles for update using (auth.uid()=id) with check (auth.uid()=id);
revoke update on public.profiles from authenticated, anon;
grant update (pseudo, momo_operator, momo_number) on public.profiles to authenticated;
create policy "paiements lecture" on public.payments for select using (auth.uid()=user_id);
create policy "parrainages lecture" on public.referrals for select using (auth.uid()=referrer_id);
create policy "retraits lecture" on public.withdrawals for select using (auth.uid()=user_id);
create policy "retraits demande" on public.withdrawals for insert with check (auth.uid()=user_id and status='pending');

-- Un retrait ne peut pas dépasser les pièces disponibles (1 pièce = 500 FCFA).
create or replace function public.check_withdrawal() returns trigger language plpgsql security definer set search_path=public as $$
declare dispo int;
begin
  select coalesce((select sum(coins) from referrals where referrer_id=new.user_id),0)
       - coalesce((select sum(coins) from withdrawals where user_id=new.user_id and status<>'rejected'),0) into dispo;
  if new.coins>dispo then raise exception 'pièces insuffisantes'; end if;
  new.amount := new.coins*500;
  return new;
end $$;
create trigger trg_check_withdrawal before insert on public.withdrawals for each row execute function public.check_withdrawal();

-- Un paiement 'approved' (webhook, clé service) active l'accès et crédite le parrain.
create or replace function public.on_payment_approved() returns trigger language plpgsql security definer set search_path=public as $$
declare r uuid;
begin
  if new.status='approved' and old.status is distinct from 'approved' then
    update profiles set paid=true where id=new.user_id;
    select id into r from profiles where ref_code=new.referrer_code and id<>new.user_id;
    if r is not null then insert into referrals(referrer_id,referee_id) values(r,new.user_id) on conflict do nothing; end if;
  end if;
  return new;
end $$;
create trigger trg_payment_approved after update on public.payments for each row execute function public.on_payment_approved();
revoke execute on function public.check_withdrawal(), public.on_payment_approved() from public, anon, authenticated;
