-- Schéma dédié "formation" pour ne pas entrer en conflit avec d'autres projets.
create schema if not exists formation;

create table if not exists formation.profiles(
  id uuid primary key references auth.users on delete cascade,
  pseudo text, ref_code text unique not null, referred_by text,
  momo_operator text, momo_number text, paid boolean not null default false,
  created_at timestamptz default now());
create table if not exists formation.payments(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references formation.profiles(id), amount int not null default 1000,
  status text not null default 'pending' check (status in ('pending','approved','failed')),
  provider_ref text unique, referrer_code text, created_at timestamptz default now());
create table if not exists formation.referrals(
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references formation.profiles(id),
  referee_id uuid not null unique references formation.profiles(id),
  coins int not null default 1, created_at timestamptz default now());
create table if not exists formation.withdrawals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references formation.profiles(id), coins int not null check (coins>0),
  amount int not null, operator text not null, number text not null,
  status text not null default 'pending' check (status in ('pending','paid','rejected')),
  created_at timestamptz default now());

alter table formation.profiles enable row level security;
alter table formation.payments enable row level security;
alter table formation.referrals enable row level security;
alter table formation.withdrawals enable row level security;
create policy "profil lecture" on formation.profiles for select using (auth.uid()=id);
create policy "paiements lecture" on formation.payments for select using (auth.uid()=user_id);
create policy "parrainages lecture" on formation.referrals for select using (auth.uid()=referrer_id);
create policy "retraits lecture" on formation.withdrawals for select using (auth.uid()=user_id);
create policy "retraits demande" on formation.withdrawals for insert with check (auth.uid()=user_id and status='pending');

-- Un paiement 'approved' (webhook FedaPay, clé service) active l'accès et crédite le parrain.
create or replace function formation.on_payment_approved() returns trigger language plpgsql security definer set search_path=formation as $$
declare r uuid;
begin
  if new.status='approved' and old.status is distinct from 'approved' then
    update formation.profiles set paid=true where id=new.user_id;
    select id into r from formation.profiles where ref_code=new.referrer_code and id<>new.user_id;
    if r is not null then insert into formation.referrals(referrer_id,referee_id) values(r,new.user_id) on conflict do nothing; end if;
  end if;
  return new;
end $$;
create trigger trg_payment_approved after update on formation.payments for each row execute function formation.on_payment_approved();
