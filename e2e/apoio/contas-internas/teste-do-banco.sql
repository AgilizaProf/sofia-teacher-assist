-- Teste das contas internas e de teste fora das métricas, na parte que o banco
-- faz: "Quem virou cliente" (admin_conversao), o painel da página de vendas
-- (landing_painel e as três visões) e a lista que as outras telas pedem
-- (admin_contas_internas). Roda num banco local com banco.sql e as migrações
-- (veja subir.sh). Termina com TUDO CERTO.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

-- Pessoas: admin (interna), outra interna, duas de verdade, uma sem e-mail.
insert into auth.users (id, email, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'Dono@Exemplo.com ', now() - interval '200 days'),
  ('a0000000-0000-4000-8000-000000000002', 'equipe@exemplo.com', now() - interval '3 days'),
  ('b0000000-0000-4000-8000-000000000001', 'prof1@escola.com', now() - interval '2 days'),
  ('b0000000-0000-4000-8000-000000000002', 'prof2@escola.com', now() - interval '40 days'),
  ('b0000000-0000-4000-8000-000000000003', null, now() - interval '1 days');
insert into public.user_roles (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'admin');
insert into public.profiles (user_id, email, created_at)
  select id, email, created_at from auth.users;

-- Visitas ao app (page_visits).
insert into public.page_visits (session_id, user_id, is_login_page, device_type, browser, user_agent) values
  -- s1: visitante de verdade, só olhou o login
  ('s1', null, true, 'mobile', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile'),
  -- s2: professora de verdade, entrou
  ('s2', null, true, 'desktop', 'Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0'),
  ('s2', 'b0000000-0000-4000-8000-000000000001', false, 'desktop', 'Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0'),
  -- s3: o dono: abriu o login sem conta e depois entrou (a sessão inteira é dele)
  ('s3', null, true, 'desktop', 'Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0'),
  ('s3', 'a0000000-0000-4000-8000-000000000001', false, 'desktop', 'Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0'),
  ('s3', 'a0000000-0000-4000-8000-000000000001', false, 'desktop', 'Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0'),
  -- "anon": código genérico, dividido por navegadores sem armazenamento.
  -- A linha da equipe sai; a do visitante de verdade fica.
  ('anon', 'a0000000-0000-4000-8000-000000000002', false, 'mobile', 'Safari', 'Mozilla/5.0 (iPhone) Safari/604.1'),
  ('anon', null, true, 'mobile', 'Safari', 'Mozilla/5.0 (iPhone) Safari/604.1'),
  -- "ssr": outro código genérico, aqui só com uma linha da equipe: não sobra ninguém.
  ('ssr', 'a0000000-0000-4000-8000-000000000002', false, 'tablet', 'Safari', 'Mozilla/5.0 (iPad) Safari/604.1'),
  -- robô
  ('s9', null, true, 'desktop', 'Chrome', 'Mozilla/5.0 HeadlessChrome/131.0.0.0');

-- Página de vendas: v1 é visitante de verdade, v2 é o navegador do dono.
insert into public.landing_eventos (visitante, sessao, evento, detalhe, local, valor, pagina, utm_source, dispositivo, navegador) values
  ('v1', 'v1-s1', 'visita', '/', null, 1, '/', 'instagram', 'celular', 'Chrome'),
  ('v1', 'v1-s1', 'secao', 'topo', null, null, '/', 'instagram', 'celular', 'Chrome'),
  ('v1', 'v1-s1', 'clique', 'cadastro', 'topo', null, '/', 'instagram', 'celular', 'Chrome'),
  ('v1', 'conta-1', 'conta', 'google', null, null, '/auth', 'instagram', 'celular', 'Chrome'),
  ('v2', 'v2-s1', 'visita', '/', null, 1, '/', null, 'computador', 'Chrome'),
  ('v2', 'v2-s1', 'secao', 'topo', null, null, '/', null, 'computador', 'Chrome'),
  ('v2', 'v2-s1', 'video', 'play', null, 0, '/', null, 'computador', 'Chrome'),
  ('v2', 'v2-s1', 'clique', 'cadastro', 'topo', null, '/', null, 'computador', 'Chrome'),
  ('v2', 'v2-s2', 'visita', '/', null, 0, '/', null, 'computador', 'Chrome'),
  ('v2', 'conta-2', 'conta', 'email', null, null, '/auth', null, 'computador', 'Chrome');

create or replace function pg_temp.confere(o_que text, veio anyelement, esperado anyelement) returns void language plpgsql as $$
begin
  if veio is distinct from esperado then
    raise exception 'FALHOU: % (veio %, esperado %)', o_que, veio, esperado;
  end if;
  raise warning 'ok: % = %', o_que, veio;
end $$;

create or replace function pg_temp.como_admin() returns void language sql as $$
  select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false)
$$;

-- ===== 1) Sem lista: tudo conta (é o comportamento de antes) =====
select pg_temp.como_admin();
select pg_temp.confere('sem lista: nenhuma conta interna', public.admin_contas_internas(), '{}'::uuid[]);
select pg_temp.confere('sem lista: pessoas que visitaram o app', (public.admin_conversao(30)->>'siteVisits')::int, 5);
select pg_temp.confere('sem lista: abriram o login', (public.admin_conversao(30)->>'loginVisits')::int, 4);
select pg_temp.confere('sem lista: contas criadas em 30 dias', (public.admin_conversao(30)->>'signups')::int, 3);
select pg_temp.confere('sem lista: robôs', (public.admin_conversao(30)->>'robos')::int, 1);
select pg_temp.confere('sem lista: visitas da página', (public.landing_painel(30)#>>'{totais,visitas}')::int, 3);
select pg_temp.confere('sem lista: visitantes da página', (public.landing_painel(30)#>>'{totais,visitantes}')::int, 2);
select pg_temp.confere('sem lista: contas criadas', (public.landing_painel(30)#>>'{totais,contas_criadas}')::int, 2);

-- ===== 2) Com a lista =====
insert into public.contas_internas (email) values ('dono@exemplo.com'), ('equipe@exemplo.com'), ('ainda-sem-conta@exemplo.com');
insert into public.landing_visitantes_internos (visitante) values ('v2');

select pg_temp.confere('códigos das contas internas (e-mail sem diferenciar maiúsculas nem espaços)',
  public.admin_contas_internas(),
  array['a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002']::uuid[]);

-- Quem virou cliente
select pg_temp.confere('pessoas que visitaram o app, sem as sessões das contas internas', (public.admin_conversao(30)->>'siteVisits')::int, 3);
select pg_temp.confere('abriram o login (o login que o dono abriu antes de entrar sai junto)', (public.admin_conversao(30)->>'loginVisits')::int, 3);
select pg_temp.confere('contas criadas em 30 dias, sem a da equipe', (public.admin_conversao(30)->>'signups')::int, 2);
select pg_temp.confere('contas criadas no ano, sem as internas', (public.admin_conversao(365)->>'signups')::int, 3);
select pg_temp.confere('robôs continuam contados à parte', (public.admin_conversao(30)->>'robos')::int, 1);
select pg_temp.confere('aparelhos só das sessões que contam', public.admin_conversao(30)->'devices', '{"Celular": 2, "Computador": 1}'::jsonb);

-- Página de vendas
select pg_temp.confere('visitas da página sem o navegador interno', (public.landing_painel(30)#>>'{totais,visitas}')::int, 1);
select pg_temp.confere('visitantes da página', (public.landing_painel(30)#>>'{totais,visitantes}')::int, 1);
select pg_temp.confere('clicaram para criar conta', (public.landing_painel(30)#>>'{totais,clicaram_cadastro}')::int, 1);
select pg_temp.confere('deram play', (public.landing_painel(30)#>>'{totais,deram_play}')::int, 0);
select pg_temp.confere('contas criadas', (public.landing_painel(30)#>>'{totais,contas_criadas}')::int, 1);
select pg_temp.confere('contas vindas da página', (public.landing_painel(30)#>>'{totais,contas_da_pagina}')::int, 1);
select pg_temp.confere('seções vistas', public.landing_painel(30)->'secoes', '[{"secao": "topo", "sessoes": 1}]'::jsonb);
select pg_temp.confere('origens', public.landing_painel(30)->'origens', '[{"origem": "instagram", "visitas": 1, "cadastro": 1, "contas": 1}]'::jsonb);
select pg_temp.confere('resumo por dia (visão)', (select sum(visitas)::int from public.landing_resumo_dia), 1);
select pg_temp.confere('contas no resumo por dia (visão)', (select sum(contas_criadas)::int from public.landing_resumo_dia), 1);
select pg_temp.confere('cliques (visão)', (select sum(cliques)::int from public.landing_cliques), 1);
select pg_temp.confere('origens (visão)', (select sum(visitas)::int from public.landing_origens), 1);

-- ===== 3) Quem pode o quê =====
select pg_temp.confere('a lista não é lida pela API (logado)', has_table_privilege('authenticated', 'public.contas_internas', 'select'), false);
select pg_temp.confere('a lista não é lida pela API (visitante)', has_table_privilege('anon', 'public.contas_internas', 'select'), false);
select pg_temp.confere('ninguém de fora grava na lista', has_table_privilege('authenticated', 'public.contas_internas', 'insert'), false);
select pg_temp.confere('visitantes internos: sem leitura pela API', has_table_privilege('authenticated', 'public.landing_visitantes_internos', 'select'), false);
select pg_temp.confere('visitantes internos: sem gravação pela API', has_table_privilege('anon', 'public.landing_visitantes_internos', 'insert'), false);
select pg_temp.confere('a lista tem regra de acesso ligada', (select relrowsecurity from pg_class where oid = 'public.contas_internas'::regclass), true);
select pg_temp.confere('visitantes internos têm regra de acesso ligada', (select relrowsecurity from pg_class where oid = 'public.landing_visitantes_internos'::regclass), true);
select pg_temp.confere('ids_internos não é chamada pela API (logado)', has_function_privilege('authenticated', 'public.ids_internos()', 'execute'), false);
select pg_temp.confere('ids_internos não é chamada pela API (visitante)', has_function_privilege('anon', 'public.ids_internos()', 'execute'), false);
select pg_temp.confere('ids_internos serve ao servidor do app', has_function_privilege('service_role', 'public.ids_internos()', 'execute'), true);
select pg_temp.confere('admin_contas_internas: visitante não chama', has_function_privilege('anon', 'public.admin_contas_internas()', 'execute'), false);
select pg_temp.confere('admin_contas_internas: logado chama (e a função confere se é admin)', has_function_privilege('authenticated', 'public.admin_contas_internas()', 'execute'), true);

-- Quem não é admin não recebe a lista.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', false);
do $$
begin
  perform public.admin_contas_internas();
  raise exception 'FALHOU: quem não é admin recebeu a lista';
exception when others then
  if sqlerrm <> 'apenas admin' then raise; end if;
  raise warning 'ok: quem não é admin não recebe a lista';
end $$;
select set_config('request.jwt.claim.sub', '', false);
do $$
begin
  perform public.admin_contas_internas();
  raise exception 'FALHOU: sem login recebeu a lista';
exception when others then
  if sqlerrm <> 'apenas admin' then raise; end if;
  raise warning 'ok: sem login não recebe a lista';
end $$;

-- E-mail da lista sempre em minúsculas e sem espaços, para a comparação valer.
do $$
begin
  insert into public.contas_internas (email) values ('Maiusculo@Exemplo.com');
  raise exception 'FALHOU: aceitou e-mail com maiúsculas';
exception when check_violation then
  raise warning 'ok: recusa e-mail com maiúsculas';
end $$;
do $$
begin
  insert into public.contas_internas (email) values (' espaco@exemplo.com');
  raise exception 'FALHOU: aceitou e-mail com espaço';
exception when check_violation then
  raise warning 'ok: recusa e-mail com espaço';
end $$;

\echo TUDO CERTO
