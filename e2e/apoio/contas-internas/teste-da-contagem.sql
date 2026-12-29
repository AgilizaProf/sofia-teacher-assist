-- Teste do início da contagem do painel: a partir dele, as contas recomeçam do
-- zero. O que veio antes continua guardado e só deixa de entrar nas contas;
-- antes de o início chegar, nada muda; tirando o início, o histórico volta.
-- Confere a parte que o banco faz: o mapa de uso (admin_mapa_de_uso), "Quem
-- virou cliente" (admin_conversao) e a página de vendas (landing_painel).
-- Roda num banco local com banco.sql e as migrações, do jeito que a migração
-- deixa (veja subir.sh), sobre os dados de dados-da-contagem.sql.
-- Termina com TUDO CERTO.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

create or replace function pg_temp.confere(o_que text, veio anyelement, esperado anyelement) returns void language plpgsql as $$
begin
  if veio is distinct from esperado then
    raise exception 'FALHOU: % (veio %, esperado %)', o_que, veio, esperado;
  end if;
  raise warning 'ok: % = %', o_que, veio;
end $$;

-- As telas do app, como o painel manda (a lista de src/lib/admin/nomesUso.ts).
create or replace function pg_temp.telas() returns text[] language sql immutable as $$
  select array['/', '/onboarding', '/planejamento', '/relatorios', '/inclusao', '/inclusao/pei',
    '/alfabetizacao', '/agenda', '/questoes', '/jogos', '/assistente', '/confirmar', '/configuracoes',
    '/v/:codigo']
$$;

-- ===== 0) O início que a migração marca: a virada para 1º de janeiro de 2027 =====
select pg_temp.confere('a migração marca um início só', (select count(*)::int from public.inicios_da_contagem), 1);
select pg_temp.confere('é a meia-noite de Brasília da virada para 1º de janeiro de 2027',
  (select inicio from public.inicios_da_contagem), '2027-01-01 00:00:00 America/Sao_Paulo'::timestamptz);
select pg_temp.confere('no horário mundial, 3 da manhã do dia 1º',
  (select to_char(inicio at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS') from public.inicios_da_contagem), '2027-01-01 03:00:00');
-- Vale em qualquer dia em que o teste rodar: antes da virada o início ainda não
-- está em vigor; da virada em diante, está.
select pg_temp.confere('esse início só vale depois que chega',
  public.inicio_da_contagem(),
  case when now() >= '2027-01-01 03:00:00+00'::timestamptz then '2027-01-01 03:00:00+00'::timestamptz end);
-- Daqui para a frente o teste usa os inícios dele, que não dependem do calendário.
delete from public.inicios_da_contagem;

\ir dados-da-contagem.sql

-- O instante exato do início que vale nos dados: a meia-noite de 2 dias atrás.
create or replace function pg_temp.inicio() returns timestamptz language sql stable as $$ select pg_temp.em(2, '00:00') $$;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false);

-- ===== 1) Qual início vale =====
select pg_temp.confere('vale o início mais recente que já chegou (o de 40 dias foi trocado; o futuro ainda não vale)',
  public.inicio_da_contagem(), pg_temp.inicio());
select pg_temp.confere('o painel recebe o mesmo início', public.admin_inicio_da_contagem(), pg_temp.inicio());

-- ===== 2) Mapa de uso, com o início em vigor: só o que veio do início em diante =====
create temp table m as select public.admin_mapa_de_uso(0, pg_temp.telas()) r;
-- Bia (4 visitas: a conta criada à meia-noite, a manhã de 2 dias atrás, ontem à
-- noite e o relatório de agora há pouco) e Ana (ontem cedo). A Carol só usou antes.
select pg_temp.confere('mapa: resumo conta só do início em diante', (select r->'resumo' from m),
  '{"pessoas": 2, "visitas": 5, "passaram_do_inicio": 1, "geraram": 1, "voltaram": 1}'::jsonb);
select pg_temp.confere('mapa: telas só do início em diante', (select r->'telas' from m), '[
  {"tela": "/", "pessoas": 2, "visitas": 3, "aberturas": 4, "saidas": 1, "voltaram": 1},
  {"tela": "/planejamento", "pessoas": 1, "visitas": 2, "aberturas": 2, "saidas": 2, "voltaram": 1},
  {"tela": "/onboarding", "pessoas": 1, "visitas": 1, "aberturas": 1, "saidas": 0, "voltaram": 0}
]'::jsonb);
select pg_temp.confere('mapa: o que a IA gerou antes do início não conta', (select r->'ferramentas' from m),
  '[{"ferramenta": "atividade_plano", "pessoas": 1, "deram_certo": 1, "falharam": 0, "pessoas_com_falha": 0}]'::jsonb);
select pg_temp.confere('mapa: a saída de antes (impressão) não conta; a de depois (cópia) conta', (select r->'saidas' from m),
  '[{"formato": "copia", "o_que": "plano_de_aula", "pessoas": 1, "vezes": 1}]'::jsonb);
select pg_temp.confere('mapa: o toque de antes não conta; o de depois conta', (select r->'toques' from m),
  '[{"tela": "/", "alvo": "inicio.planejamento", "pessoas": 1, "vezes": 1}]'::jsonb);
select pg_temp.confere('mapa: o erro de antes do início não conta', (select r->'erros' from m), '[]'::jsonb);
select pg_temp.confere('mapa: a turma criada antes do início não aparece nas ações',
  (select jsonb_agg(a->>'acao' order by a->>'acao') from m, jsonb_array_elements(r->'acoes') a),
  '["plano_aula_gerado", "relatorio_gerado"]'::jsonb);
-- A conta criada no instante exato do início conta; a tela aberta um segundo antes, não.
select pg_temp.confere('mapa: o primeiro registro é o do instante do início', (select (r->>'primeiro_registro')::timestamptz from m), pg_temp.inicio());
select pg_temp.confere('mapa: o último uso é o de agora há pouco', (select (r->>'ultimo_uso')::timestamptz from m),
  (select created_at from public.activity_events where event_type = 'relatorio_gerado'));
-- "Contado desde": o que o app já anotava antes do início passa a ser contado
-- desde o início; o que nunca foi anotado continua sem data.
select pg_temp.confere('mapa: saídas contadas desde o início', (select (r#>>'{anotado_desde,documento_exportado}')::timestamptz from m), pg_temp.inicio());
select pg_temp.confere('mapa: toques contados desde o início', (select (r#>>'{anotado_desde,uso_clique}')::timestamptz from m), pg_temp.inicio());
select pg_temp.confere('mapa: o que nunca foi anotado segue sem data', (select r#>'{anotado_desde,ajuste}' from m), 'null'::jsonb);
-- O período continua valendo junto: 30 dias atrás é antes do início, então dá na mesma.
select pg_temp.confere('mapa: período maior que a contagem não traz o que veio antes',
  public.admin_mapa_de_uso(30, pg_temp.telas())->'resumo', (select r->'resumo' from m));

-- ===== 3) Quem virou cliente, com o início em vigor =====
create temp table c as select public.admin_conversao(30) r;
-- Depois do início: as duas visitas da Bia, a da Ana e a de quem só olhou a
-- entrada. As três de antes (uma delas um segundo antes) e a do dono não contam.
select pg_temp.confere('conversão: visitas ao app só do início em diante', (select (r->>'siteVisits')::int from c), 4);
select pg_temp.confere('conversão: quem abriu a tela de entrada', (select (r->>'loginVisits')::int from c), 2);
select pg_temp.confere('conversão: contas criadas (a da Bia, no instante do início)', (select (r->>'signups')::int from c), 1);
select pg_temp.confere('conversão: aparelhos', (select r->'devices' from c), '{"Celular": 4}'::jsonb);

-- ===== 4) Página de vendas, com o início em vigor =====
create temp table l as select public.landing_painel(30) r;
select pg_temp.confere('página: visitas só do início em diante', (select (r#>>'{totais,visitas}')::int from l), 1);
select pg_temp.confere('página: visitantes', (select (r#>>'{totais,visitantes}')::int from l), 1);
select pg_temp.confere('página: cliques em criar conta', (select (r#>>'{totais,clicaram_cadastro}')::int from l), 1);
select pg_temp.confere('página: deram play', (select (r#>>'{totais,deram_play}')::int from l), 1);
-- A conta criada depois do início conta, mesmo que a visita da pessoa tenha sido
-- antes; de onde ela veio continua valendo (é um dado da conta, não uma contagem).
select pg_temp.confere('página: contas criadas', (select (r#>>'{totais,contas_criadas}')::int from l), 1);
select pg_temp.confere('página: contas que vieram da página', (select (r#>>'{totais,contas_da_pagina}')::int from l), 1);
select pg_temp.confere('página: a conta nova fica na origem de onde a pessoa veio',
  (select jsonb_agg(jsonb_build_object('visitas', o->'visitas', 'contas', o->'contas') order by o->>'origem')
   from l, jsonb_array_elements(r->'origens') o
   where o->>'origem' = public.landing_origem('facebook', null)),
  '[{"visitas": 0, "contas": 1}]'::jsonb);
select pg_temp.confere('página: por dia, só dias do início em diante',
  (select bool_and((d->>'dia')::date >= (pg_temp.inicio() at time zone 'America/Sao_Paulo')::date)
   from l, jsonb_array_elements(r->'por_dia') d), true);

-- ===== 5) Dois inícios em vigor: vale o mais recente =====
insert into public.inicios_da_contagem (inicio) values (pg_temp.em(1, '12:15'));
select pg_temp.confere('início novo: passa a valer o mais recente', public.inicio_da_contagem(), pg_temp.em(1, '12:15'));
-- De ontem ao meio-dia e quinze em diante: a Bia (à noite e agora há pouco).
-- "Voltaram" fica de fora: depende de o "agora há pouco" já ser outro dia.
select pg_temp.confere('início novo: o mapa recomeça de novo',
  (public.admin_mapa_de_uso(0, pg_temp.telas())->'resumo') - 'voltaram',
  '{"pessoas": 1, "visitas": 2, "passaram_do_inicio": 1, "geraram": 1}'::jsonb);
select pg_temp.confere('início novo: a conversão recomeça de novo', (public.admin_conversao(30)->>'siteVisits')::int, 1);
select pg_temp.confere('início novo: a página recomeça de novo', (public.landing_painel(30)#>>'{totais,visitas}')::int, 0);
select pg_temp.confere('início novo: a conta criada depois dele continua contando', (public.landing_painel(30)#>>'{totais,contas_criadas}')::int, 1);
delete from public.inicios_da_contagem where inicio = pg_temp.em(1, '12:15');
select pg_temp.confere('tirando o início novo, volta a valer o anterior', public.inicio_da_contagem(), pg_temp.inicio());
select pg_temp.confere('e as contas voltam a ser as do início anterior',
  public.admin_mapa_de_uso(0, pg_temp.telas())->'resumo', (select r->'resumo' from m));

-- ===== 6) Só um início futuro: antes de ele chegar, nada muda =====
delete from public.inicios_da_contagem where inicio <= now();
select pg_temp.confere('sobrou só o início futuro', (select count(*)::int from public.inicios_da_contagem), 1);
select pg_temp.confere('início futuro: nenhum início em vigor', public.inicio_da_contagem(), null::timestamptz);
select pg_temp.confere('início futuro: o painel recebe "sem início"', public.admin_inicio_da_contagem(), null::timestamptz);
create temp table antes as
  select public.admin_mapa_de_uso(0, pg_temp.telas()) mapa, public.admin_conversao(30) conversao, public.landing_painel(30) pagina;
-- O histórico inteiro: as três professoras, com tudo o que fizeram.
select pg_temp.confere('início futuro: o mapa conta o histórico todo', (select mapa->'resumo' from antes),
  '{"pessoas": 3, "visitas": 10, "passaram_do_inicio": 3, "geraram": 2, "voltaram": 3}'::jsonb);
select pg_temp.confere('início futuro: o primeiro registro é o primeiro de todos', (select (mapa->>'primeiro_registro')::timestamptz from antes), pg_temp.em(20, '09:00'));
select pg_temp.confere('início futuro: saídas contadas desde a primeira anotação', (select (mapa#>>'{anotado_desde,documento_exportado}')::timestamptz from antes), pg_temp.em(5, '10:05'));
select pg_temp.confere('início futuro: o erro aparece', (select jsonb_array_length(mapa->'erros') from antes), 1);
select pg_temp.confere('início futuro: a conversão conta o histórico todo',
  (select jsonb_build_object('visitas', conversao->'siteVisits', 'login', conversao->'loginVisits', 'contas', conversao->'signups') from antes),
  '{"visitas": 7, "login": 4, "contas": 3}'::jsonb);
select pg_temp.confere('início futuro: a página conta o histórico todo',
  (select jsonb_build_object('visitas', pagina#>'{totais,visitas}', 'contas', pagina#>'{totais,contas_criadas}',
                             'cadastro', pagina#>'{totais,clicaram_cadastro}') from antes),
  '{"visitas": 3, "contas": 2, "cadastro": 2}'::jsonb);

-- ===== 7) Sem início nenhum: igual (tirar o início traz o histórico de volta) =====
delete from public.inicios_da_contagem;
select pg_temp.confere('sem início: nenhum início em vigor', public.inicio_da_contagem(), null::timestamptz);
-- As visitas de exemplo dizem "há quantos dias": ficam de fora para o teste não
-- depender de a meia-noite passar entre uma conta e outra.
select pg_temp.confere('sem início: o mapa é o mesmo de antes de o início chegar',
  public.admin_mapa_de_uso(0, pg_temp.telas()) - 'jornadas', (select mapa - 'jornadas' from antes));
select pg_temp.confere('sem início: a conversão é a mesma', public.admin_conversao(30), (select conversao from antes));
select pg_temp.confere('sem início: a página é a mesma', public.landing_painel(30), (select pagina from antes));

-- ===== 8) Um início mais antigo que o período não muda o período =====
insert into public.inicios_da_contagem (inicio) values (pg_temp.em(40, '00:00'));
select pg_temp.confere('início antigo: 30 dias continuam sendo 30 dias na conversão', public.admin_conversao(30), (select conversao from antes));
select pg_temp.confere('início antigo: 30 dias continuam sendo 30 dias na página', public.landing_painel(30), (select pagina from antes));
-- No mapa, "desde o início" passa a ser desde o início da contagem: aqui, antes de todo o uso.
select pg_temp.confere('início antigo: o mapa traz tudo o que veio depois dele',
  public.admin_mapa_de_uso(0, pg_temp.telas())->'resumo', (select mapa->'resumo' from antes));
delete from public.inicios_da_contagem;
insert into public.inicios_da_contagem (inicio) values (pg_temp.inicio());

-- ===== 9) Quem pode ver e mexer =====
-- A lista de inícios não é lida nem gravada pela API, nem pelo dono do app.
set role authenticated;
do $$
begin
  perform 1 from public.inicios_da_contagem;
  raise exception 'FALHOU: a lista de inícios ficou legível pela API';
exception when insufficient_privilege then
  raise warning 'ok: a lista de inícios não é lida pela API';
end $$;
do $$
begin
  insert into public.inicios_da_contagem (inicio) values (now());
  raise exception 'FALHOU: deu para gravar um início pela API';
exception when insufficient_privilege then
  raise warning 'ok: ninguém grava um início pela API';
end $$;
do $$
begin
  perform public.inicio_da_contagem();
  raise exception 'FALHOU: a função de apoio ficou aberta';
exception when insufficient_privilege then
  raise warning 'ok: a função de apoio não fica aberta na API';
end $$;
-- Professora (conta comum) não lê o início do painel.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', false);
do $$
begin
  perform public.admin_inicio_da_contagem();
  raise exception 'FALHOU: conta comum leu o início da contagem';
exception when others then
  if sqlerrm <> 'apenas admin' then raise; end if;
  raise warning 'ok: conta comum não lê o início da contagem';
end $$;
-- O dono lê, pela função do painel.
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false);
select pg_temp.confere('o dono lê o início pela função do painel', public.admin_inicio_da_contagem(), pg_temp.inicio());
reset role;
set role anon;
do $$
begin
  perform public.admin_inicio_da_contagem();
  raise exception 'FALHOU: visitante sem conta leu o início da contagem';
exception when insufficient_privilege then
  raise warning 'ok: visitante sem conta não lê o início da contagem';
end $$;
do $$
begin
  perform 1 from public.inicios_da_contagem;
  raise exception 'FALHOU: visitante sem conta leu a lista de inícios';
exception when insufficient_privilege then
  raise warning 'ok: visitante sem conta não lê a lista de inícios';
end $$;
reset role;
-- O servidor do app (chave de serviço) lê o início em vigor.
set role service_role;
select pg_temp.confere('o servidor do app lê o início em vigor', public.inicio_da_contagem(), pg_temp.inicio());
reset role;

\echo TUDO CERTO
