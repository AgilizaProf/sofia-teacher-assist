-- Dados do teste das telas do painel (e2e/contas-internas.spec.ts): quatro
-- contas internas ou de teste e três professoras de verdade. Tudo o que as
-- telas mostram tem de sair só das três professoras.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- a…1 dono (admin) · a…2 equipe · a…3 e a…4 contas de teste · b…1 Ana · b…2 Bia · b…3 Carol
insert into auth.users (id, email, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'dono@example.com', now() - interval '200 days'),
  ('a0000000-0000-4000-8000-000000000002', 'equipe@example.com', now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000003', 'conta-de-teste@example.com', now() - interval '9 days'),
  ('a0000000-0000-4000-8000-000000000004', 'outra-conta-de-teste@example.com', now() - interval '5 days'),
  ('b0000000-0000-4000-8000-000000000001', 'ana@example.com', now() - interval '16 days'),
  ('b0000000-0000-4000-8000-000000000002', 'bia@example.com', now() - interval '9 days'),
  ('b0000000-0000-4000-8000-000000000003', 'carol@example.com', now() - interval '2 days');
insert into public.user_roles (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'admin');
-- Todas já passaram pelo primeiro acesso (nome e celular), como quem usa o app.
insert into public.profiles (user_id, email, display_name, created_at, telefone, onboarding_concluido)
  select u.id, u.email, n.nome, u.created_at, '(11) 91234-5678', true
  from auth.users u
  join (values
    ('dono@example.com', 'Dono do App'), ('equipe@example.com', 'Pessoa da Equipe'),
    ('conta-de-teste@example.com', 'Conta de Teste'),
    ('outra-conta-de-teste@example.com', 'Outra Conta de Teste'), ('ana@example.com', 'Ana Professora'),
    ('bia@example.com', 'Bia Professora'), ('carol@example.com', 'Carol Professora')
  ) n(email, nome) on n.email = u.email;

-- A lista: as quatro contas que não contam, e o navegador do dono na página de vendas.
insert into public.contas_internas (email) values
  ('dono@example.com'), ('equipe@example.com'), ('conta-de-teste@example.com'),
  ('outra-conta-de-teste@example.com');
insert into public.landing_visitantes_internos (visitante) values ('navegador-do-dono');

-- Um início da contagem marcado para daqui a 30 dias: enquanto não chega, não
-- pode mudar nenhum número das telas.
insert into public.inicios_da_contagem (inicio) values (now() + interval '30 days');

insert into public.subscriptions (user_id, plano, ciclo, status) values
  ('a0000000-0000-4000-8000-000000000001', 'pro', 'anual', 'active'),
  ('a0000000-0000-4000-8000-000000000002', 'pro', 'anual', 'active'),
  ('a0000000-0000-4000-8000-000000000003', 'pro', 'mensal', 'active'),
  ('a0000000-0000-4000-8000-000000000004', 'pro', 'mensal', 'active'),
  ('b0000000-0000-4000-8000-000000000001', 'pro', 'mensal', 'active'),
  ('b0000000-0000-4000-8000-000000000002', 'free', null, 'active'),
  ('b0000000-0000-4000-8000-000000000003', 'pro', 'cortesia', 'active');

-- Registro de uso. Tudo de poucos minutos atrás, para cair no mês e nos 7 dias.
insert into public.activity_events (user_id, event_type, metadata, created_at) values
  -- Ana: 6 ações, 2 delas documentos
  ('b0000000-0000-4000-8000-000000000001', 'auth_signup', '{}', now() - interval '9 minutes'),
  ('b0000000-0000-4000-8000-000000000001', 'auth_login', '{}', now() - interval '8 minutes'),
  ('b0000000-0000-4000-8000-000000000001', 'plano_aula_gerado', '{}', now() - interval '7 minutes'),
  ('b0000000-0000-4000-8000-000000000001', 'atividade_gerada', '{}', now() - interval '6 minutes'),
  ('b0000000-0000-4000-8000-000000000001', 'relatorio_gerado', '{}', now() - interval '5 minutes'),
  ('b0000000-0000-4000-8000-000000000001', 'documento_exportado', '{}', now() - interval '4 minutes'),
  -- Bia: 2 ações, 1 documento
  ('b0000000-0000-4000-8000-000000000002', 'auth_signup', '{}', now() - interval '9 minutes'),
  ('b0000000-0000-4000-8000-000000000002', 'atividade_gerada', '{}', now() - interval '3 minutes'),
  -- Carol: só abriu uma aba, tocou num botão, teve um pedido que não deu certo e
  -- fez um ajuste. São detalhes do Mapa de uso: nas outras telas ela segue sem uso.
  ('b0000000-0000-4000-8000-000000000003', 'uso_parte', '{"parte": "planejar.atv"}', now() - interval '6 minutes'),
  ('b0000000-0000-4000-8000-000000000003', 'uso_clique', '{"alvo": "planejar.gerar"}', now() - interval '5 minutes'),
  ('b0000000-0000-4000-8000-000000000003', 'ia_resultado', '{"ferramenta": "atividade_plano", "ok": false, "erro": "servidor", "ms": 900}', now() - interval '4 minutes'),
  ('b0000000-0000-4000-8000-000000000003', 'ajuste', '{"o_que": "plano_de_aula.gerar_de_novo"}', now() - interval '3 minutes'),
  -- Dono: usa muito, e é o único que criou turma, gerou trilha e clicou em upgrade
  ('a0000000-0000-4000-8000-000000000001', 'auth_login', '{}', now() - interval '9 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'auth_login', '{}', now() - interval '8 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'turma_criada', '{}', now() - interval '7 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'atividade_gerada', '{}', now() - interval '6 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'atividade_gerada', '{}', now() - interval '5 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'atividade_gerada', '{}', now() - interval '4 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'atividade_gerada', '{}', now() - interval '3 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'trilha_gerada', '{}', now() - interval '2 minutes'),
  ('a0000000-0000-4000-8000-000000000001', 'upgrade_click', '{}', now() - interval '1 minutes'),
  -- Equipe e conta de teste
  ('a0000000-0000-4000-8000-000000000002', 'auth_signup', '{}', now() - interval '9 minutes'),
  ('a0000000-0000-4000-8000-000000000002', 'auth_login', '{}', now() - interval '8 minutes'),
  ('a0000000-0000-4000-8000-000000000002', 'plano_aula_gerado', '{}', now() - interval '7 minutes'),
  ('a0000000-0000-4000-8000-000000000003', 'auth_signup', '{}', now() - interval '9 minutes'),
  ('a0000000-0000-4000-8000-000000000003', 'atividade_gerada', '{}', now() - interval '6 minutes'),
  -- Saídas do app: são gravadas sem conta. Quem saiu fica em metadata.user_id.
  (null, 'auth_logout', '{"user_id": "a0000000-0000-4000-8000-000000000001"}', now() - interval '2 minutes'), -- do dono: não conta
  (null, 'auth_logout', '{"user_id": "b0000000-0000-4000-8000-000000000001"}', now() - interval '2 minutes'), -- da Ana: conta
  (null, 'auth_logout', '{"user_id": null}', now() - interval '2 minutes'), -- antiga, sem ninguém anotado: não conta
  (null, 'auth_logout', '{"user_id": null}', now() - interval '1 minutes');

-- Uso de IA no mês: R$ 0,35 das professoras e R$ 3,50 das contas internas.
insert into public.ai_usage (user_id, provider, model, input_tokens, output_tokens, cost_brl) values
  ('b0000000-0000-4000-8000-000000000001', 'google', 'modelo-das-professoras', 100, 200, 0.10),
  ('b0000000-0000-4000-8000-000000000001', 'google', 'modelo-das-professoras', 100, 200, 0.20),
  ('b0000000-0000-4000-8000-000000000002', 'google', 'modelo-das-professoras', 100, 200, 0.05),
  ('a0000000-0000-4000-8000-000000000001', 'google', 'modelo-so-do-dono', 1000, 2000, 1.00),
  ('a0000000-0000-4000-8000-000000000001', 'google', 'modelo-so-do-dono', 1000, 2000, 1.00),
  ('a0000000-0000-4000-8000-000000000001', 'google', 'modelo-das-professoras', 1000, 2000, 1.00),
  ('a0000000-0000-4000-8000-000000000003', 'google', 'modelo-das-professoras', 500, 500, 0.50);

-- Visitas ao app: uma visitante que só olhou o login, a Ana, o dono e um robô.
insert into public.page_visits (session_id, user_id, is_login_page, device_type, os, browser, user_agent) values
  ('visitante', null, true, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile'),
  ('ana', null, true, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile'),
  ('ana', 'b0000000-0000-4000-8000-000000000001', false, 'mobile', 'Android', 'Chrome', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile'),
  ('dono', null, true, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0'),
  ('dono', 'a0000000-0000-4000-8000-000000000001', false, 'desktop', 'Windows', 'Edge', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Edg/131.0'),
  ('robo', null, true, 'desktop', 'Linux', 'Chrome', 'Mozilla/5.0 HeadlessChrome/131.0.0.0');

-- Página de vendas: uma visitante de verdade (chegou pelo Instagram e criou
-- conta) e o navegador do dono, que abriu a página duas vezes.
insert into public.landing_eventos (visitante, sessao, evento, detalhe, local, valor, pagina, utm_source, dispositivo, navegador) values
  ('visitante-de-verdade', 'v1', 'visita', '/', null, 1, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'secao', 'topo', null, null, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'clique', 'cadastro', 'topo', null, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'conta-1', 'conta', 'google', null, null, '/auth', 'instagram', 'celular', 'Chrome'),
  ('navegador-do-dono', 'd1', 'visita', '/', null, 1, '/', null, 'computador', 'Edge'),
  ('navegador-do-dono', 'd1', 'secao', 'topo', null, null, '/', null, 'computador', 'Edge'),
  ('navegador-do-dono', 'd1', 'video', 'play', null, 0, '/', null, 'computador', 'Edge'),
  ('navegador-do-dono', 'd2', 'visita', '/', null, 0, '/', null, 'computador', 'Edge');

-- A mesma visitante usou a amostra grátis da página: viu o vídeo de
-- apresentação até 25%, baixou o PDF e assistiu ao documentário até a metade.
-- O navegador do dono também baixou e deu play, e não conta.
insert into public.landing_eventos (visitante, sessao, evento, detalhe, local, valor, pagina, utm_source, dispositivo, navegador) values
  ('visitante-de-verdade', 'v1', 'video', 'play', 'video', 0, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'video', 'assistiu', 'video', 25, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'clique', 'amostra-pdf', 'amostra', null, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'video', 'play', 'amostra', 0, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'video', 'assistiu', 'amostra', 25, '/', 'instagram', 'celular', 'Chrome'),
  ('visitante-de-verdade', 'v1', 'video', 'assistiu', 'amostra', 50, '/', 'instagram', 'celular', 'Chrome'),
  ('navegador-do-dono', 'd1', 'clique', 'amostra-pdf', 'amostra', null, '/', null, 'computador', 'Edge'),
  ('navegador-do-dono', 'd1', 'video', 'play', 'amostra', 0, '/', null, 'computador', 'Edge');
