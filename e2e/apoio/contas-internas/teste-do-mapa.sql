-- Teste do mapa de uso (admin_mapa_de_uso): o que as professoras abrem, o que
-- pedem para a Sofia, por onde passam e onde mexem. Só números e nomes de
-- telas e ações do próprio app; contas internas e de teste ficam fora.
-- Roda num banco local com banco.sql e as migrações (veja subir.sh), sobre os
-- dados de dados-do-mapa.sql. Termina com TUDO CERTO.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

\ir dados-do-mapa.sql

create or replace function pg_temp.confere(o_que text, veio anyelement, esperado anyelement) returns void language plpgsql as $$
begin
  if veio is distinct from esperado then
    raise exception 'FALHOU: % (veio %, esperado %)', o_que, veio, esperado;
  end if;
  raise warning 'ok: % = %', o_que, veio;
end $$;

-- As telas do app, como o painel manda (a lista de src/lib/admin/nomesUso.ts):
-- só endereço desta lista conta como tela.
create or replace function pg_temp.telas() returns text[] language sql immutable as $$
  select array['/', '/onboarding', '/planejamento', '/relatorios', '/inclusao', '/inclusao/pei',
    '/alfabetizacao', '/agenda', '/questoes', '/jogos', '/assistente', '/confirmar', '/configuracoes',
    '/v/:codigo']
$$;

-- ===== 0) Os nomes que o mapa aceita =====
select pg_temp.confere('tela conhecida fica como está', public.uso_tela('/inclusao/pei'), '/inclusao/pei');
select pg_temp.confere('barra no fim não cria outra tela', public.uso_tela('/inclusao/pei/'), '/inclusao/pei');
select pg_temp.confere('link de vídeo perde o código', public.uso_tela('/v/AbC123'), '/v/:codigo');
select pg_temp.confere('endereço com maiúscula ou texto solto não é tela', public.uso_tela('/Maria-da-Silva'), 'outra');
select pg_temp.confere('endereço fundo demais não é tela', public.uso_tela('/a/b/c/d'), 'outra');
select pg_temp.confere('endereço com parâmetro não é tela', public.uso_tela('/planejamento?turma=3B'), 'outra');
select pg_temp.confere('sem endereço, sem tela', public.uso_tela(null), null::text);
select pg_temp.confere('com a lista das telas, a que está nela fica', public.uso_tela('/agenda/', array['/', '/agenda']), '/agenda');
select pg_temp.confere('com a lista das telas, o link de vídeo fica sem o código', public.uso_tela('/v/AbC123', array['/v/:codigo']), '/v/:codigo');
select pg_temp.confere('com a lista das telas, endereço fora dela não é tela', public.uso_tela('/maria-da-silva', array['/', '/agenda']), 'outra');
select pg_temp.confere('com a lista vazia, nenhum endereço é tela', public.uso_tela('/agenda', '{}'::text[]), 'outra');
select pg_temp.confere('nome de ação do app fica como está', public.uso_nome('plano_de_aula.gerar_de_novo'), 'plano_de_aula.gerar_de_novo');
select pg_temp.confere('texto solto vira outro', public.uso_nome('Maria da Silva'), 'outro');
select pg_temp.confere('sem nome vira outro', public.uso_nome(null), 'outro');

select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false);
create temp table m as select public.admin_mapa_de_uso(0, pg_temp.telas()) r;

-- ===== 1) Resumo, desde o início =====
select pg_temp.confere('professoras que usaram', (select (r#>>'{resumo,pessoas}')::int from m), 4);
select pg_temp.confere('visitas (30 minutos parada começa outra)', (select (r#>>'{resumo,visitas}')::int from m), 8);
select pg_temp.confere('passaram do começo e do cadastro inicial', (select (r#>>'{resumo,passaram_do_inicio}')::int from m), 3);
select pg_temp.confere('geraram algo com a Sofia', (select (r#>>'{resumo,geraram}')::int from m), 2);
select pg_temp.confere('voltaram em outro dia', (select (r#>>'{resumo,voltaram}')::int from m), 2);
select pg_temp.confere('último uso de uma professora', (select (r->>'ultimo_uso')::timestamptz from m), pg_temp.em(1, '22:01'));
select pg_temp.confere('primeiro registro de uma professora', (select (r->>'primeiro_registro')::timestamptz from m), pg_temp.em(10, '10:00'));

-- Desde quando o app anota cada tipo de registro novo (vale o primeiro de qualquer
-- conta: é a data em que a anotação começou, não um número de uso).
select pg_temp.confere('desde quando há resultado de pedido à IA', (select (r#>>'{anotado_desde,ia_resultado}')::timestamptz from m), pg_temp.em(2, '09:02'));
select pg_temp.confere('desde quando há saída de documento', (select (r#>>'{anotado_desde,documento_exportado}')::timestamptz from m), pg_temp.em(4, '12:03'));
select pg_temp.confere('desde quando há parte da tela', (select (r#>>'{anotado_desde,uso_parte}')::timestamptz from m), pg_temp.em(2, '09:01:30'));
select pg_temp.confere('desde quando há toque com nome', (select (r#>>'{anotado_desde,uso_clique}')::timestamptz from m), pg_temp.em(2, '09:04'));
select pg_temp.confere('desde quando há ajuste', (select (r#>>'{anotado_desde,ajuste}')::timestamptz from m), pg_temp.em(2, '09:05'));

-- ===== 2) Telas =====
select pg_temp.confere('telas: pessoas, visitas, aberturas, onde a visita terminou e quem voltou', (select r->'telas' from m), '[
  {"tela": "/", "pessoas": 4, "visitas": 7, "aberturas": 9, "saidas": 1, "voltaram": 2},
  {"tela": "/onboarding", "pessoas": 3, "visitas": 3, "aberturas": 3, "saidas": 1, "voltaram": 0},
  {"tela": "/planejamento", "pessoas": 2, "visitas": 3, "aberturas": 3, "saidas": 1, "voltaram": 1},
  {"tela": "/assistente", "pessoas": 2, "visitas": 2, "aberturas": 2, "saidas": 2, "voltaram": 0},
  {"tela": "/agenda", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 1, "voltaram": 0},
  {"tela": "/inclusao", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 0, "voltaram": 0},
  {"tela": "/inclusao/pei", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 0, "voltaram": 0},
  {"tela": "/relatorios", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 1, "voltaram": 0},
  {"tela": "/v/:codigo", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 1, "voltaram": 0}
]'::jsonb);

-- ===== 3) Caminhos =====
select pg_temp.confere('primeira tela depois do começo', (select r->'primeira_tela' from m), '[
  {"tela": "/planejamento", "pessoas": 2}, {"tela": "/inclusao", "pessoas": 1}
]'::jsonb);
select pg_temp.confere('de onde para onde', (select r->'passos' from m), '[
  {"de": "/", "para": "/onboarding", "vezes": 3, "pessoas": 3},
  {"de": "/", "para": "/assistente", "vezes": 2, "pessoas": 2},
  {"de": "/onboarding", "para": "/", "vezes": 2, "pessoas": 2},
  {"de": "/", "para": "/planejamento", "vezes": 2, "pessoas": 1},
  {"de": "/", "para": "/inclusao", "vezes": 1, "pessoas": 1},
  {"de": "/inclusao", "para": "/inclusao/pei", "vezes": 1, "pessoas": 1},
  {"de": "/inclusao/pei", "para": "/v/:codigo", "vezes": 1, "pessoas": 1},
  {"de": "/planejamento", "para": "/agenda", "vezes": 1, "pessoas": 1},
  {"de": "/planejamento", "para": "/relatorios", "vezes": 1, "pessoas": 1}
]'::jsonb);
select pg_temp.confere('caminhos mais comuns (as 5 primeiras telas de cada visita)', (select r->'sequencias' from m), '[
  {"caminho": ["/", "/assistente"], "visitas": 2, "pessoas": 2},
  {"caminho": ["/", "/inclusao", "/inclusao/pei", "/v/:codigo"], "visitas": 1, "pessoas": 1},
  {"caminho": ["/", "/onboarding"], "visitas": 1, "pessoas": 1},
  {"caminho": ["/", "/onboarding", "/"], "visitas": 1, "pessoas": 1},
  {"caminho": ["/", "/onboarding", "/", "/planejamento", "/agenda"], "visitas": 1, "pessoas": 1},
  {"caminho": ["/", "/planejamento"], "visitas": 1, "pessoas": 1},
  {"caminho": ["/planejamento", "/relatorios"], "visitas": 1, "pessoas": 1}
]'::jsonb);

-- ===== 4) Ferramentas: o que pedem para a Sofia e o que dá certo =====
-- O servidor e o app anotam o mesmo pedido: vale o maior dos dois, sem somar.
select pg_temp.confere('ferramentas', (select r->'ferramentas' from m), '[
  {"ferramenta": "parecer", "pessoas": 2, "deram_certo": 1, "falharam": 1, "pessoas_com_falha": 1},
  {"ferramenta": "atividade_plano", "pessoas": 1, "deram_certo": 2, "falharam": 0, "pessoas_com_falha": 0},
  {"ferramenta": "chat_sofia", "pessoas": 1, "deram_certo": 2, "falharam": 0, "pessoas_com_falha": 0},
  {"ferramenta": "atividade_opcoes", "pessoas": 1, "deram_certo": 1, "falharam": 0, "pessoas_com_falha": 0}
]'::jsonb);
select pg_temp.confere('falhas da IA, por tipo', (select r->'falhas_ia' from m),
  '[{"ferramenta": "parecer", "erro": "incompleta", "vezes": 1, "pessoas": 1}]'::jsonb);

-- ===== 5) Ações, saídas, toques, ajustes e erros =====
select pg_temp.confere('ações (sem entrar, sair e o que já aparece em outro quadro)', (select r->'acoes' from m), '[
  {"acao": "aluno_criado", "pessoas": 1, "vezes": 1}, {"acao": "plano_aula_gerado", "pessoas": 1, "vezes": 1},
  {"acao": "turma_criada", "pessoas": 1, "vezes": 1}
]'::jsonb);
select pg_temp.confere('o que saiu do app (imprimir, baixar, copiar)', (select r->'saidas' from m),
  '[{"formato": "impressao", "o_que": "plano_de_aula", "pessoas": 1, "vezes": 1}]'::jsonb);
select pg_temp.confere('onde tocam (botões e abas com nome)', (select r->'toques' from m), '[
  {"tela": "/planejamento", "alvo": "planejar.aba_semana", "pessoas": 1, "vezes": 1},
  {"tela": "/relatorios", "alvo": "outro", "pessoas": 1, "vezes": 1}
]'::jsonb);
select pg_temp.confere('dentro de cada tela: as partes abertas (abas e módulos)', (select r->'partes' from m), '[
  {"parte": "planejar.m1", "pessoas": 2, "visitas": 2, "vezes": 2},
  {"parte": "planejar.trilhas", "pessoas": 1, "visitas": 1, "vezes": 1}
]'::jsonb);
select pg_temp.confere('o que ajustam', (select r->'ajustes' from m),
  '[{"o_que": "plano_de_aula.gerar_de_novo", "pessoas": 1, "vezes": 1}]'::jsonb);
select pg_temp.confere('erros por tela (só de professora que já entrou; a tela de entrada tem nome, endereço digitado não)',
  (select r->'erros' from m),
  '[{"tela": "/auth", "erros": 1, "pessoas": 1}, {"tela": "/inclusao/pei", "erros": 1, "pessoas": 1},
    {"tela": "outra", "erros": 1, "pessoas": 1}]'::jsonb);

-- ===== 6) Visitas de exemplo, sem nome e sem data: só os passos =====
select pg_temp.confere('visitas de exemplo, da mais recente para a mais antiga', (select r->'jornadas' from m), '[
  {"ha_dias": 1, "minutos": 4, "passos": [
    {"t": "tela", "n": "/planejamento"}, {"t": "parte", "n": "planejar.m1"}, {"t": "tela", "n": "/relatorios"},
    {"t": "ia", "n": "parecer"}, {"t": "acao", "n": "turma_criada"}]},
  {"ha_dias": 2, "minutos": 6, "passos": [
    {"t": "tela", "n": "/"}, {"t": "tela", "n": "/planejamento"}, {"t": "parte", "n": "planejar.m1"},
    {"t": "ia", "n": "atividade_plano"}, {"t": "saida", "n": "impressao"}, {"t": "parte", "n": "planejar.trilhas"},
    {"t": "ajuste", "n": "plano_de_aula.gerar_de_novo"}, {"t": "falha", "n": "parecer"}]},
  {"ha_dias": 3, "minutos": 7, "passos": [
    {"t": "tela", "n": "/"}, {"t": "tela", "n": "/inclusao"}, {"t": "acao", "n": "aluno_criado"},
    {"t": "tela", "n": "/inclusao/pei"}, {"t": "tela", "n": "/v/:codigo"}]},
  {"ha_dias": 9, "minutos": 2, "passos": [
    {"t": "tela", "n": "/"}, {"t": "tela", "n": "/onboarding"}, {"t": "tela", "n": "/"}]},
  {"ha_dias": 10, "minutos": 4, "passos": [
    {"t": "tela", "n": "/"}, {"t": "tela", "n": "/assistente"}, {"t": "ia", "n": "chat_sofia"}, {"t": "ia", "n": "chat_sofia"}]},
  {"ha_dias": 10, "minutos": 10, "passos": [
    {"t": "tela", "n": "/"}, {"t": "tela", "n": "/onboarding"}, {"t": "tela", "n": "/"}, {"t": "tela", "n": "/planejamento"},
    {"t": "ia", "n": "atividade_opcoes"}, {"t": "ia", "n": "atividade_plano"}, {"t": "acao", "n": "plano_aula_gerado"},
    {"t": "tela", "n": "/agenda"}]}
]'::jsonb);

-- ===== 7) Nenhum texto digitado sai no mapa =====
select pg_temp.confere('sem texto digitado nem código de conta em nenhum lugar',
  (select r::text ~* '@|exemplo|maria|ana prof|texto solto|fra[cç][oõ]es|3º b|[0-9a-f]{8}-[0-9a-f]{4}-' from m), false);

-- ===== 8) Período: últimos 7 dias =====
select pg_temp.confere('7 dias: resumo', public.admin_mapa_de_uso(7, pg_temp.telas())->'resumo',
  '{"pessoas": 4, "visitas": 5, "passaram_do_inicio": 3, "geraram": 2, "voltaram": 0}'::jsonb);
select pg_temp.confere('7 dias: a tela do começo',
  (select t from jsonb_array_elements(public.admin_mapa_de_uso(7, pg_temp.telas())->'telas') t where t->>'tela' = '/'),
  '{"tela": "/", "pessoas": 4, "visitas": 4, "aberturas": 4, "saidas": 0, "voltaram": 0}'::jsonb);
select pg_temp.confere('7 dias: o último uso continua sendo o de sempre',
  (public.admin_mapa_de_uso(7, pg_temp.telas())->>'ultimo_uso')::timestamptz, pg_temp.em(1, '22:01'));

-- ===== 8b) "Para confirmar" é tela do app; a de trocar a senha é só entrada =====
insert into public.page_visits (session_id, user_id, route, created_at) values
  ('n12', 'b0000000-0000-4000-8000-000000000004', '/confirmar', pg_temp.em(4, '08:00')),
  ('n12', 'b0000000-0000-4000-8000-000000000004', '/reset-password', pg_temp.em(4, '08:01'));
select pg_temp.confere('a tela Para confirmar entra no mapa',
  (select t from jsonb_array_elements(public.admin_mapa_de_uso(0, pg_temp.telas())->'telas') t where t->>'tela' = '/confirmar'),
  '{"tela": "/confirmar", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 1, "voltaram": 0}'::jsonb);
select pg_temp.confere('a tela de trocar a senha não entra',
  (select count(*)::int from jsonb_array_elements(public.admin_mapa_de_uso(0, pg_temp.telas())->'telas') t where t->>'tela' = '/reset-password'), 0);

-- ===== 8c) Só endereço da lista de telas do app vira tela =====
-- A Bia digitou à mão um endereço com jeito de endereço do app: não é tela.
select pg_temp.confere('endereço digitado à mão não aparece em lugar nenhum',
  (select r::text ~* 'maria' from m), false);
select pg_temp.confere('o que ficou de fora é só contado (2 aberturas, da mesma pessoa)',
  (select r->'fora_do_mapa' from m), '{"aberturas": 2, "pessoas": 1}'::jsonb);
select pg_temp.confere('7 dias: o que ficou de fora',
  public.admin_mapa_de_uso(7, pg_temp.telas())->'fora_do_mapa', '{"aberturas": 2, "pessoas": 1}'::jsonb);
select pg_temp.confere('tela que não está na lista não entra, nem nos caminhos',
  (select (public.admin_mapa_de_uso(0, array['/', '/onboarding', '/planejamento'])->>'telas') ~ 'agenda|assistente|inclusao'
       or (public.admin_mapa_de_uso(0, array['/', '/onboarding', '/planejamento'])->>'passos') ~ 'agenda|assistente|inclusao'
       or (public.admin_mapa_de_uso(0, array['/', '/onboarding', '/planejamento'])->>'jornadas') ~ 'agenda|assistente|inclusao'), false);
select pg_temp.confere('sem a lista das telas, nenhum endereço vira tela',
  public.admin_mapa_de_uso(0, null)->'telas', '[]'::jsonb);
select pg_temp.confere('sem a lista das telas, as ações e a IA continuam contando',
  (public.admin_mapa_de_uso(0, null)#>>'{resumo,geraram}')::int, 2);

-- ===== 9) Só admin =====
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', false);
do $$
begin
  perform public.admin_mapa_de_uso(0, array['/']);
  raise exception 'FALHOU: professora conseguiu abrir o mapa';
exception when others then
  if sqlerrm <> 'apenas admin' then raise; end if;
  raise warning 'ok: professora não abre o mapa (%)', sqlerrm;
end $$;
set role anon;
do $$
begin
  perform public.admin_mapa_de_uso(0, array['/']);
  raise exception 'FALHOU: visitante sem conta conseguiu abrir o mapa';
exception when insufficient_privilege then
  raise warning 'ok: visitante sem conta não abre o mapa';
end $$;
reset role;
set role authenticated;
do $$
begin
  perform public.uso_tela('/');
  raise exception 'FALHOU: as funções de apoio ficaram abertas';
exception when insufficient_privilege then
  raise warning 'ok: as funções de apoio não ficam abertas na API';
end $$;
reset role;

-- ===== 10) Sem uso nenhum, o mapa vem vazio (e não quebra) =====
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false);
delete from public.page_visits where user_id::text like 'b%';
delete from public.activity_events where user_id::text like 'b%';
delete from public.ai_usage where user_id::text like 'b%';
delete from public.platform_errors where user_id::text like 'b%';
select pg_temp.confere('vazio: resumo', public.admin_mapa_de_uso(0, pg_temp.telas())->'resumo',
  '{"pessoas": 0, "visitas": 0, "passaram_do_inicio": 0, "geraram": 0, "voltaram": 0}'::jsonb);
select pg_temp.confere('vazio: listas', (select jsonb_agg(public.admin_mapa_de_uso(0, pg_temp.telas())->k order by k) from unnest(array[
  'telas','primeira_tela','passos','sequencias','ferramentas','falhas_ia','acoes','saidas','partes','toques','ajustes','erros','jornadas']) k),
  '[[],[],[],[],[],[],[],[],[],[],[],[],[]]'::jsonb);
select pg_temp.confere('vazio: sem último uso', public.admin_mapa_de_uso(0, pg_temp.telas())->'ultimo_uso', 'null'::jsonb);
select pg_temp.confere('vazio: o que nunca foi anotado vem sem data', public.admin_mapa_de_uso(0, pg_temp.telas())#>'{anotado_desde,ajuste}', 'null'::jsonb);

\echo TUDO CERTO
