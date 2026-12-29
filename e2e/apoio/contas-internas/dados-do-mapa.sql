-- Dados do mapa de uso, para teste-do-mapa.sql (as contas do banco) e para
-- e2e/contas-internas.spec.ts (a tela /admin/mapa): quatro professoras, o dono
-- e uma conta de teste. Só as quatro professoras podem aparecer no mapa.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- a…1 dono (admin, conta interna) · a…2 conta de teste · b…1 Ana · b…2 Bia · b…3 Carol · b…4 Dani
insert into auth.users (id, email, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'dono@exemplo.com', now() - interval '200 days'),
  ('a0000000-0000-4000-8000-000000000002', 'conta-de-teste@exemplo.com', now() - interval '30 days'),
  ('b0000000-0000-4000-8000-000000000001', 'ana@exemplo.com', now() - interval '20 days'),
  ('b0000000-0000-4000-8000-000000000002', 'bia@exemplo.com', now() - interval '20 days'),
  ('b0000000-0000-4000-8000-000000000003', 'carol@exemplo.com', now() - interval '20 days'),
  ('b0000000-0000-4000-8000-000000000004', 'dani@exemplo.com', now() - interval '20 days');
insert into public.user_roles (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'admin');
insert into public.contas_internas (email) values ('dono@exemplo.com'), ('conta-de-teste@exemplo.com');
-- O dono já passou pelo primeiro acesso (nome e celular), como quem usa o app.
insert into public.profiles (user_id, email, display_name, telefone, onboarding_concluido) values
  ('a0000000-0000-4000-8000-000000000001', 'dono@exemplo.com', 'Dono do App', '(11) 91234-5678', true);

-- Horário de Brasília, sempre em dias já passados: o teste dá o mesmo resultado
-- a qualquer hora em que rodar.
create or replace function pg_temp.em(dias_atras int, hora time) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date - dias_atras) + hora) at time zone 'America/Sao_Paulo'
$$;

-- ===== Telas abertas =====
insert into public.page_visits (session_id, user_id, route, created_at) values
  -- Ana, 10 dias atrás, de manhã: começo, cadastro inicial, começo, Planejar (gravado duas vezes seguidas) e Agenda
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/', pg_temp.em(10, '10:00')),
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/onboarding', pg_temp.em(10, '10:01')),
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/', pg_temp.em(10, '10:03')),
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/planejamento', pg_temp.em(10, '10:05')),
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/planejamento', pg_temp.em(10, '10:05:10')),
  ('n1', 'b0000000-0000-4000-8000-000000000001', '/agenda', pg_temp.em(10, '10:10')),
  -- Ana, no mesmo dia à tarde (outra visita): começo e Sofia
  ('n2', 'b0000000-0000-4000-8000-000000000001', '/', pg_temp.em(10, '15:00')),
  ('n2', 'b0000000-0000-4000-8000-000000000001', '/assistente', pg_temp.em(10, '15:02')),
  -- Ana, 2 dias atrás: começo e Planejar
  ('n3', 'b0000000-0000-4000-8000-000000000001', '/', pg_temp.em(2, '09:00')),
  ('n3', 'b0000000-0000-4000-8000-000000000001', '/planejamento', pg_temp.em(2, '09:01')),
  -- Bia, 9 dias atrás: só o começo e o cadastro inicial
  ('n4', 'b0000000-0000-4000-8000-000000000002', '/', pg_temp.em(9, '11:00')),
  ('n4', 'b0000000-0000-4000-8000-000000000002', '/onboarding', pg_temp.em(9, '11:01')),
  ('n4', 'b0000000-0000-4000-8000-000000000002', '/', pg_temp.em(9, '11:02')),
  -- Bia, 3 dias atrás: começo, Inclusão, PEI e um vídeo aberto por link. A tela de
  -- entrada e os endereços que não são tela do app (digitados à mão, um deles
  -- com jeito de endereço do app) não entram no mapa.
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/', pg_temp.em(3, '11:00')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/inclusao', pg_temp.em(3, '11:00:30')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/inclusao/pei', pg_temp.em(3, '11:05')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/v/AbC123', pg_temp.em(3, '11:07')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/auth', pg_temp.em(3, '11:08')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/Maria-da-Silva', pg_temp.em(3, '11:09')),
  ('n5', 'b0000000-0000-4000-8000-000000000002', '/maria-da-silva', pg_temp.em(3, '11:09:30')),
  -- Carol, ontem à noite: Planejar e Pareceres; mais tarde, começo e Sofia
  ('n6', 'b0000000-0000-4000-8000-000000000003', '/planejamento', pg_temp.em(1, '20:00')),
  ('n6', 'b0000000-0000-4000-8000-000000000003', '/relatorios', pg_temp.em(1, '20:01')),
  ('n7', 'b0000000-0000-4000-8000-000000000003', '/', pg_temp.em(1, '22:00')),
  ('n7', 'b0000000-0000-4000-8000-000000000003', '/assistente', pg_temp.em(1, '22:01')),
  -- Dani, 5 dias atrás: não passou do começo
  ('n8', 'b0000000-0000-4000-8000-000000000004', '/', pg_temp.em(5, '08:00')),
  ('n8', 'b0000000-0000-4000-8000-000000000004', '/onboarding', pg_temp.em(5, '08:01')),
  -- Dono e conta de teste usam muito: nada disso conta. Visita sem conta também não.
  ('n9', 'a0000000-0000-4000-8000-000000000001', '/', pg_temp.em(1, '12:00')),
  ('n9', 'a0000000-0000-4000-8000-000000000001', '/planejamento', pg_temp.em(1, '12:01')),
  ('n9', 'a0000000-0000-4000-8000-000000000001', '/admin', pg_temp.em(1, '12:02')),
  ('n9', 'a0000000-0000-4000-8000-000000000001', '/jogos', pg_temp.em(1, '12:03')),
  ('n10', 'a0000000-0000-4000-8000-000000000002', '/', pg_temp.em(4, '12:00')),
  ('n10', 'a0000000-0000-4000-8000-000000000002', '/questoes', pg_temp.em(4, '12:01')),
  ('n11', null, '/auth', pg_temp.em(1, '13:00')),
  ('n11', null, '/', pg_temp.em(1, '13:01'));

-- ===== O que a IA gerou (anotado pelo servidor) =====
insert into public.ai_usage (user_id, provider, model, task, created_at) values
  ('b0000000-0000-4000-8000-000000000001', 'google', 'm', 'atividade_opcoes', pg_temp.em(10, '10:06')),
  ('b0000000-0000-4000-8000-000000000001', 'google', 'm', 'atividade_plano', pg_temp.em(10, '10:08')),
  -- o mesmo pedido que o app anotou às 09:02 (não pode aparecer duas vezes no caminho)
  ('b0000000-0000-4000-8000-000000000001', 'google', 'm', 'atividade_plano', pg_temp.em(2, '09:02:01')),
  ('b0000000-0000-4000-8000-000000000003', 'google', 'm', 'parecer', pg_temp.em(1, '20:02')),
  ('a0000000-0000-4000-8000-000000000001', 'google', 'm', 'jogo_conteudo', pg_temp.em(1, '12:04')),
  ('a0000000-0000-4000-8000-000000000002', 'google', 'm', 'pei', pg_temp.em(4, '12:02'));

-- ===== Ações anotadas pelo app =====
-- Os detalhes com texto digitado estão aqui de propósito: nada disso pode
-- sair no mapa.
insert into public.activity_events (user_id, event_type, route, metadata, created_at) values
  ('b0000000-0000-4000-8000-000000000001', 'auth_signup', '/', '{"email": "ana@exemplo.com", "display_name": "Ana Professora"}', pg_temp.em(10, '10:00:01')),
  ('b0000000-0000-4000-8000-000000000001', 'plano_aula_gerado', '/planejamento', '{"titulo": "Frações com a Maria", "turma": "3º B"}', pg_temp.em(10, '10:09')),
  ('b0000000-0000-4000-8000-000000000001', 'sofia_chat_mensagem', '/assistente', '{"origin": "manual"}', pg_temp.em(10, '15:03')),
  ('b0000000-0000-4000-8000-000000000001', 'sofia_chat_mensagem', '/assistente', '{"origin": "manual"}', pg_temp.em(10, '15:04')),
  ('b0000000-0000-4000-8000-000000000001', 'ia_resultado', '/planejamento', '{"ferramenta": "atividade_plano", "ok": true, "ms": 5000}', pg_temp.em(2, '09:02')),
  ('b0000000-0000-4000-8000-000000000001', 'documento_exportado', '/planejamento', '{"formato": "impressao", "o_que": "plano_de_aula"}', pg_temp.em(2, '09:03')),
  ('b0000000-0000-4000-8000-000000000001', 'uso_clique', '/planejamento', '{"alvo": "planejar.aba_semana"}', pg_temp.em(2, '09:04')),
  -- a parte da tela que estava aberta (aba ou módulo)
  ('b0000000-0000-4000-8000-000000000001', 'uso_parte', '/planejamento', '{"parte": "planejar.m1"}', pg_temp.em(2, '09:01:30')),
  ('b0000000-0000-4000-8000-000000000001', 'uso_parte', '/planejamento', '{"parte": "planejar.trilhas"}', pg_temp.em(2, '09:04:30')),
  ('b0000000-0000-4000-8000-000000000003', 'uso_parte', '/planejamento', '{"parte": "planejar.m1"}', pg_temp.em(1, '20:00:30')),
  ('b0000000-0000-4000-8000-000000000001', 'ajuste', '/planejamento', '{"o_que": "plano_de_aula.gerar_de_novo"}', pg_temp.em(2, '09:05')),
  ('b0000000-0000-4000-8000-000000000001', 'ia_resultado', '/planejamento', '{"ferramenta": "parecer", "ok": false, "erro": "incompleta", "ms": 9000}', pg_temp.em(2, '09:06')),
  ('b0000000-0000-4000-8000-000000000002', 'aluno_criado', '/inclusao', '{"anotacao": "Texto Solto", "turma": "3º B"}', pg_temp.em(3, '11:02')),
  -- nome de ação e de botão fora do padrão (texto solto): viram "outro"
  ('b0000000-0000-4000-8000-000000000003', 'Nome Estranho Com Espaço', '/relatorios', '{}', pg_temp.em(1, '20:03')),
  ('b0000000-0000-4000-8000-000000000003', 'uso_clique', '/relatorios', '{"alvo": "Maria da Silva"}', pg_temp.em(1, '20:04')),
  -- detalhe gravado como texto solto, e não como campos: a ação conta e o mapa não quebra
  ('b0000000-0000-4000-8000-000000000003', 'turma_criada', '/relatorios', '"Turma da Maria"', pg_temp.em(1, '20:03:30')),
  -- contas internas e saída do app (gravada sem conta)
  ('a0000000-0000-4000-8000-000000000001', 'turma_criada', '/', '{}', pg_temp.em(1, '12:05')),
  ('a0000000-0000-4000-8000-000000000001', 'ia_resultado', '/jogos', '{"ferramenta": "jogo_conteudo", "ok": false, "erro": "servidor"}', pg_temp.em(1, '12:06')),
  ('a0000000-0000-4000-8000-000000000001', 'uso_clique', '/jogos', '{"alvo": "jogos.novo"}', pg_temp.em(1, '12:07')),
  ('a0000000-0000-4000-8000-000000000001', 'uso_parte', '/planejamento', '{"parte": "planejar.m6"}', pg_temp.em(1, '12:01:30')),
  ('a0000000-0000-4000-8000-000000000002', 'documento_exportado', '/questoes', '{"formato": "word", "o_que": "questoes"}', pg_temp.em(4, '12:03')),
  (null, 'auth_logout', '/', '{"user_id": "b0000000-0000-4000-8000-000000000001"}', pg_temp.em(2, '09:30'));

-- ===== Erros do app =====
insert into public.platform_errors (user_id, route, message, created_at) values
  ('b0000000-0000-4000-8000-000000000002', '/inclusao/pei', 'Falhou ao salvar o PEI da Maria', pg_temp.em(3, '11:06')),
  -- erro na tela de entrada (tem nome no quadro de erros) e num endereço digitado à mão (não tem)
  ('b0000000-0000-4000-8000-000000000003', '/auth', 'Senha errada', pg_temp.em(1, '19:59')),
  ('b0000000-0000-4000-8000-000000000002', '/maria-da-silva', 'erro num endereço digitado', pg_temp.em(3, '11:09:40')),
  ('a0000000-0000-4000-8000-000000000001', '/jogos', 'erro de conta interna', pg_temp.em(1, '12:08')),
  (null, '/auth', 'erro de quem ainda não entrou', pg_temp.em(1, '13:02'));
