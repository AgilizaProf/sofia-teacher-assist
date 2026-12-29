-- Dados do teste do início da contagem, para teste-da-contagem.sql (as contas
-- do banco) e para o bloco "Início da contagem" de e2e/contas-internas.spec.ts
-- (as telas do painel): o dono, três professoras e uso antes e depois de um
-- início que já chegou. Tudo o que o painel conta tem de sair só do que veio
-- do início em diante; o que veio antes continua guardado.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Horário de Brasília, sempre em dias já passados: o teste dá o mesmo resultado
-- a qualquer hora em que rodar.
create or replace function pg_temp.em(dias_atras int, hora time) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date - dias_atras) + hora) at time zone 'America/Sao_Paulo'
$$;

-- ===== Os inícios =====
-- Vale o mais recente que já chegou: a meia-noite de Brasília de 2 dias atrás.
-- O de 40 dias atrás já foi trocado por ele e o de daqui a 30 dias ainda não vale.
insert into public.inicios_da_contagem (inicio) values
  (pg_temp.em(40, '00:00')),
  (pg_temp.em(2, '00:00')),
  (now() + interval '30 days');

-- a…1 dono (admin, conta interna) · b…1 Ana (usou antes e depois) · b…2 Bia (só depois) · b…3 Carol (só antes)
insert into auth.users (id, email, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'dono@exemplo.com', now() - interval '200 days'),
  ('b0000000-0000-4000-8000-000000000001', 'ana@exemplo.com', pg_temp.em(20, '09:00')),
  ('b0000000-0000-4000-8000-000000000002', 'bia@exemplo.com', pg_temp.em(2, '00:00')),
  ('b0000000-0000-4000-8000-000000000003', 'carol@exemplo.com', pg_temp.em(10, '09:00'));
insert into public.user_roles (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'admin');
insert into public.contas_internas (email) values ('dono@exemplo.com');
-- A conta da Bia nasceu no instante exato do início: já entra na contagem nova.
insert into public.profiles (user_id, email, display_name, created_at, telefone, onboarding_concluido)
  select u.id, u.email, n.nome, u.created_at, '(11) 91234-5678', true
  from auth.users u
  join (values
    ('dono@exemplo.com', 'Dono do App'), ('ana@exemplo.com', 'Ana Professora'),
    ('bia@exemplo.com', 'Bia Professora'), ('carol@exemplo.com', 'Carol Professora')
  ) n(email, nome) on n.email = u.email;

-- Contas e assinaturas não são contagem: continuam como estão.
insert into public.subscriptions (user_id, plano, ciclo, status) values
  ('a0000000-0000-4000-8000-000000000001', 'pro', 'anual', 'active'),
  ('b0000000-0000-4000-8000-000000000001', 'pro', 'mensal', 'active'),
  ('b0000000-0000-4000-8000-000000000002', 'free', null, 'active'),
  ('b0000000-0000-4000-8000-000000000003', 'pro', 'cortesia', 'active');

-- ===== Telas abertas =====
insert into public.page_visits (session_id, user_id, route, is_login_page, device_type, os, browser, user_agent, created_at) values
  -- ANTES. Ana, 5 dias atrás: entrada, começo e Planejar
  ('c1', null, '/auth', true, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile', pg_temp.em(5, '09:59')),
  ('c1', 'b0000000-0000-4000-8000-000000000001', '/', false, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile', pg_temp.em(5, '10:00')),
  ('c1', 'b0000000-0000-4000-8000-000000000001', '/planejamento', false, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile', pg_temp.em(5, '10:02')),
  -- ANTES. Carol, 4 dias atrás: entrada, começo e Pareceres
  ('c2', null, '/auth', true, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(4, '14:59')),
  ('c2', 'b0000000-0000-4000-8000-000000000003', '/', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(4, '15:00')),
  ('c2', 'b0000000-0000-4000-8000-000000000003', '/relatorios', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(4, '15:01')),
  -- ANTES, por um segundo: a Carol abriu o começo um segundo antes do início
  ('c3', 'b0000000-0000-4000-8000-000000000003', '/', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(3, '23:59:59')),
  -- DEPOIS. Bia, 2 dias atrás de manhã: entrada, começo, cadastro inicial, começo e Planejar
  ('c4', null, '/auth', true, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(2, '07:59')),
  ('c4', 'b0000000-0000-4000-8000-000000000002', '/', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(2, '08:00')),
  ('c4', 'b0000000-0000-4000-8000-000000000002', '/onboarding', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(2, '08:01')),
  ('c4', 'b0000000-0000-4000-8000-000000000002', '/', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(2, '08:03')),
  ('c4', 'b0000000-0000-4000-8000-000000000002', '/planejamento', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(2, '08:05')),
  -- DEPOIS. Bia, ontem à noite: começo e Planejar
  ('c5', 'b0000000-0000-4000-8000-000000000002', '/', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(1, '19:00')),
  ('c5', 'b0000000-0000-4000-8000-000000000002', '/planejamento', false, 'mobile', 'iOS', 'Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1', pg_temp.em(1, '19:01')),
  -- DEPOIS. Ana, ontem cedo: só o começo
  ('c6', 'b0000000-0000-4000-8000-000000000001', '/', false, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile', pg_temp.em(1, '07:00')),
  -- DEPOIS. Uma visitante que só olhou a tela de entrada
  ('c7', null, '/auth', true, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile', pg_temp.em(1, '12:00')),
  -- DEPOIS. O dono: conta interna, não entra em conta nenhuma
  ('c8', 'a0000000-0000-4000-8000-000000000001', '/', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(1, '12:30')),
  ('c8', 'a0000000-0000-4000-8000-000000000001', '/jogos', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0', pg_temp.em(1, '12:31'));

-- ===== O que a IA gerou (anotado pelo servidor) =====
insert into public.ai_usage (user_id, provider, model, task, created_at) values
  ('b0000000-0000-4000-8000-000000000001', 'google', 'm', 'atividade_plano', pg_temp.em(5, '10:03')), -- antes
  ('b0000000-0000-4000-8000-000000000002', 'google', 'm', 'atividade_plano', pg_temp.em(1, '19:04')), -- depois
  ('a0000000-0000-4000-8000-000000000001', 'google', 'm', 'jogo_conteudo', pg_temp.em(1, '12:32')); -- dono

-- ===== Ações anotadas pelo app =====
insert into public.activity_events (user_id, event_type, route, metadata, created_at) values
  -- ANTES. Ana criou a conta há 20 dias e, há 5, entrou, tocou num atalho, gerou e imprimiu
  ('b0000000-0000-4000-8000-000000000001', 'auth_signup', '/', '{}', pg_temp.em(20, '09:00')),
  ('b0000000-0000-4000-8000-000000000001', 'auth_login', '/', '{}', pg_temp.em(5, '10:00')),
  ('b0000000-0000-4000-8000-000000000001', 'uso_clique', '/', '{"alvo": "inicio.planejamento"}', pg_temp.em(5, '10:01')),
  ('b0000000-0000-4000-8000-000000000001', 'plano_aula_gerado', '/planejamento', '{}', pg_temp.em(5, '10:03')),
  ('b0000000-0000-4000-8000-000000000001', 'atividade_gerada', '/planejamento', '{}', pg_temp.em(5, '10:04')),
  ('b0000000-0000-4000-8000-000000000001', 'documento_exportado', '/planejamento', '{"formato": "impressao", "o_que": "plano_de_aula"}', pg_temp.em(5, '10:05')),
  -- ANTES. Carol criou a conta há 10 dias e, há 4, criou uma turma e saiu
  ('b0000000-0000-4000-8000-000000000003', 'auth_signup', '/', '{}', pg_temp.em(10, '09:00')),
  ('b0000000-0000-4000-8000-000000000003', 'turma_criada', '/relatorios', '{}', pg_temp.em(4, '15:05')),
  (null, 'auth_logout', '/', '{"user_id": "b0000000-0000-4000-8000-000000000003"}', pg_temp.em(4, '15:10')),
  -- DEPOIS, no instante exato do início: a Bia criou a conta
  ('b0000000-0000-4000-8000-000000000002', 'auth_signup', '/', '{}', pg_temp.em(2, '00:00')),
  -- DEPOIS. Bia entrou há 2 dias e, ontem, tocou num atalho, gerou um plano e copiou
  ('b0000000-0000-4000-8000-000000000002', 'auth_login', '/', '{}', pg_temp.em(2, '08:00')),
  ('b0000000-0000-4000-8000-000000000002', 'uso_clique', '/', '{"alvo": "inicio.planejamento"}', pg_temp.em(1, '19:00:30')),
  ('b0000000-0000-4000-8000-000000000002', 'plano_aula_gerado', '/planejamento', '{}', pg_temp.em(1, '19:04')),
  ('b0000000-0000-4000-8000-000000000002', 'documento_exportado', '/planejamento', '{"formato": "copia", "o_que": "plano_de_aula"}', pg_temp.em(1, '19:06')),
  -- DEPOIS. Ana entrou ontem cedo
  ('b0000000-0000-4000-8000-000000000001', 'auth_login', '/', '{}', pg_temp.em(1, '07:00')),
  -- DEPOIS, há poucos minutos (para cair no mês em que o teste roda): a Bia gerou um relatório
  ('b0000000-0000-4000-8000-000000000002', 'relatorio_gerado', '/relatorios', '{}', now() - interval '5 minutes'),
  -- DEPOIS. O dono: conta interna, não entra em conta nenhuma
  ('a0000000-0000-4000-8000-000000000001', 'auth_login', '/', '{}', pg_temp.em(1, '12:30')),
  ('a0000000-0000-4000-8000-000000000001', 'turma_criada', '/', '{}', pg_temp.em(1, '12:33')),
  ('a0000000-0000-4000-8000-000000000001', 'upgrade_click', '/', '{}', pg_temp.em(1, '12:34'));

-- ===== Erros do app =====
insert into public.platform_errors (user_id, route, message, created_at) values
  ('b0000000-0000-4000-8000-000000000003', '/relatorios', 'erro de antes do início', pg_temp.em(4, '15:06'));

-- ===== Página de vendas =====
insert into public.landing_eventos (visitante, sessao, evento, detalhe, local, valor, pagina, utm_source, dispositivo, navegador, criado_em) values
  -- ANTES. Uma visitante chegou pelo Instagram, clicou em criar conta e criou a conta
  ('visitante-de-antes', 'p1', 'visita', '/', null, 1, '/', 'instagram', 'celular', 'Chrome', pg_temp.em(5, '09:00')),
  ('visitante-de-antes', 'p1', 'clique', 'cadastro', 'topo', null, '/', 'instagram', 'celular', 'Chrome', pg_temp.em(5, '09:01')),
  ('visitante-de-antes', 'conta-p1', 'conta', 'google', null, null, '/auth', 'instagram', 'celular', 'Chrome', pg_temp.em(5, '09:05')),
  -- ANTES. Outra visitante chegou pelo Facebook e foi embora
  ('visitante-que-voltou', 'p2', 'visita', '/', null, 1, '/', 'facebook', 'computador', 'Edge', pg_temp.em(6, '20:00')),
  -- DEPOIS. Uma visitante nova chegou pelo WhatsApp, deu play no vídeo e clicou em criar conta
  ('visitante-nova', 'p3', 'visita', '/', null, 1, '/', 'whatsapp', 'celular', 'Chrome', pg_temp.em(1, '10:00')),
  ('visitante-nova', 'p3', 'video', 'play', 'video', 0, '/', 'whatsapp', 'celular', 'Chrome', pg_temp.em(1, '10:01')),
  ('visitante-nova', 'p3', 'clique', 'cadastro', 'topo', null, '/', 'whatsapp', 'celular', 'Chrome', pg_temp.em(1, '10:02')),
  -- DEPOIS. A visitante do Facebook criou a conta: a conta é nova e conta; de
  -- onde ela veio continua sendo o Facebook.
  ('visitante-que-voltou', 'conta-p2', 'conta', 'email', null, null, '/auth', null, 'computador', 'Edge', pg_temp.em(1, '21:00'));
