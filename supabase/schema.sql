-- Painel de Vagas — Professor de Apoio
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > colar > Run.
-- Depois, troque o e-mail no final pelo e-mail do(s) administrador(es).

-- 1) Vagas -------------------------------------------------------------------
create table if not exists public.vagas (
  id          bigint generated always as identity primary key,
  codigo      text,                       -- código interno da vaga (opcional)
  escola      text not null,
  regional    text,                       -- regional / região de BH
  turno       text,                       -- Manhã, Tarde, Noite, Integral
  carga       text,                       -- ex.: "20h", "24h"
  observacao  text,
  ocupada     boolean not null default false,
  ocupada_em  timestamptz,
  criada_em   timestamptz not null default now()
);
create index if not exists vagas_ocupada_idx on public.vagas (ocupada);

-- 2) Administradores (só estes e-mails podem alterar dados) ------------------
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;  -- ninguém lê pela API

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 3) Nome de quem escolheu cada vaga (só o admin vê) -------------------------
create table if not exists public.ocupantes (
  vaga_id  bigint primary key references public.vagas(id) on delete cascade,
  nome     text not null
);

-- 4) Regras de acesso (RLS) ---------------------------------------------------
alter table public.vagas     enable row level security;
alter table public.ocupantes enable row level security;

drop policy if exists "publico le vagas"         on public.vagas;
drop policy if exists "admin insere"             on public.vagas;
drop policy if exists "admin altera"             on public.vagas;
drop policy if exists "admin apaga"              on public.vagas;
drop policy if exists "admin gerencia ocupantes" on public.ocupantes;

create policy "publico le vagas" on public.vagas
  for select to anon, authenticated using (true);
create policy "admin insere" on public.vagas
  for insert to authenticated with check (public.is_admin());
create policy "admin altera" on public.vagas
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin apaga" on public.vagas
  for delete to authenticated using (public.is_admin());
create policy "admin gerencia ocupantes" on public.ocupantes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 5) Tempo real: o painel atualiza sozinho ------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.vagas;
exception when duplicate_object then null;
end $$;

-- 6) TROQUE pelo e-mail do administrador (pode repetir a linha para vários) --
insert into public.admins (email) values ('admin@exemplo.com')
on conflict do nothing;
