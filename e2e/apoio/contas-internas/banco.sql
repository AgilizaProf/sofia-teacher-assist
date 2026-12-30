-- Base mínima parecida com o Supabase, só para os testes locais do painel
-- (teste-do-banco.sql e e2e/contas-internas.spec.ts). Traz os papéis, o esquema
-- auth e as tabelas que o painel lê, com as mesmas colunas e as mesmas regras
-- de acesso do banco de verdade. Nunca é aplicada em produção.
\set ON_ERROR_STOP on
set client_min_messages = warning;

do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  -- O PostgREST entra como "authenticator" e troca para o papel de cada pedido.
  if not exists (select from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit; end if;
end $$;
grant anon, authenticated, service_role to authenticator;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- No Supabase, tabela e função novas do esquema public já nascem liberadas para
-- quem chega pela API. Por isso as migrações retiram o que não deve ficar aberto.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create type public.app_role as enum ('admin', 'user');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role public.app_role not null,
  created_at timestamptz not null default now()
);
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;

alter table public.user_roles enable row level security;
create policy "admins manage roles" on public.user_roles for all
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "users see own roles" on public.user_roles for select
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  display_name text,
  email text,
  telefone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  onboarding_concluido boolean not null default false,
  last_seen_at timestamptz
);
alter table public.profiles enable row level security;
create policy "profiles select own or admin" on public.profiles for select to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));
create policy "profiles insert own" on public.profiles for insert to authenticated
  with check (auth.uid() = user_id);
create policy "profiles update own" on public.profiles for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  plano text not null default 'free',
  ciclo text,
  status text not null default 'active',
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy "admins manage subscriptions" on public.subscriptions for all
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "users see own subscription" on public.subscriptions for select
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  event_type text not null,
  route text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.activity_events enable row level security;
create policy "users insert own events" on public.activity_events for insert
  with check (auth.uid() = user_id or user_id is null);
create policy "users read own events" on public.activity_events for select
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  provider text not null,
  model text not null,
  task text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_brl numeric not null default 0,
  month text not null default to_char(now(), 'YYYY-MM'),
  created_at timestamptz not null default now()
);
alter table public.ai_usage enable row level security;
create policy "ai_usage admin select all" on public.ai_usage for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create policy "ai_usage user select own" on public.ai_usage for select to authenticated
  using (auth.uid() = user_id);

create table public.maintenance_windows (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  block_access boolean not null default false
);
alter table public.maintenance_windows enable row level security;
create policy "anyone reads maintenance" on public.maintenance_windows for select using (true);

create table public.page_visits (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  user_id uuid,
  route text not null default '/',
  referrer text,
  device_type text,
  os text,
  browser text,
  viewport_w integer,
  viewport_h integer,
  is_login_page boolean not null default false,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.page_visits enable row level security;
create policy "admins read visits" on public.page_visits for select
  using (public.has_role(auth.uid(), 'admin'));
create policy "log visits scoped to self or anon" on public.page_visits for insert to anon, authenticated
  with check (user_id is null or auth.uid() = user_id);

create function public.touch_last_seen() returns void
language sql security definer set search_path = public
as $$ update public.profiles set last_seen_at = now() where user_id = auth.uid() $$;
revoke execute on function public.touch_last_seen() from public, anon;

create table public.platform_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  route text,
  message text not null,
  stack text,
  severity text not null default 'error',
  metadata jsonb not null default '{}'::jsonb,
  user_agent text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.platform_errors enable row level security;
create policy "admins read errors" on public.platform_errors for select
  using (public.has_role(auth.uid(), 'admin'));
create policy "log errors scoped to self or anon" on public.platform_errors for insert to anon, authenticated
  with check (user_id is null or auth.uid() = user_id);
