-- Teste da amostra grátis da página de vendas (um PDF para baixar e um
-- documentário), na parte que o banco faz: o painel (landing_painel) e a visão
-- landing_resumo_dia. O vídeo de apresentação conta só ele; a amostra aparece à
-- parte. Roda num banco local com banco.sql e as migrações (veja subir.sh).
-- Termina com TUDO CERTO.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, email, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'dono@exemplo.com', now() - interval '200 days');
insert into public.user_roles (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'admin');

-- Cinco visitas de verdade e uma do navegador do dono (v6, que não conta):
--   s1: só o vídeo de apresentação (lugar "video"), até a metade
--   s2: o vídeo de apresentação gravado sem lugar, como nas visitas antigas
--   s3: só a amostra: baixou o PDF duas vezes, assistiu ao documentário até 75%
--       e clicou em criar conta
--   s4: os dois vídeos: o de apresentação até 25% e o documentário só no play
--   s5: baixou o PDF e não viu vídeo nenhum
--   s6: navegador do dono: baixou o PDF e deu play nos dois vídeos
insert into public.landing_eventos (visitante, sessao, evento, detalhe, local, valor, pagina, dispositivo, navegador) values
  ('v1', 's1', 'visita', '/', null, 1, '/', 'celular', 'Chrome'),
  ('v1', 's1', 'video', 'play', 'video', 0, '/', 'celular', 'Chrome'),
  ('v1', 's1', 'video', 'assistiu', 'video', 25, '/', 'celular', 'Chrome'),
  ('v1', 's1', 'video', 'assistiu', 'video', 50, '/', 'celular', 'Chrome'),
  ('v2', 's2', 'visita', '/', null, 1, '/', 'celular', 'Chrome'),
  ('v2', 's2', 'video', 'play', null, 0, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'visita', '/', null, 1, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'clique', 'amostra-pdf', 'amostra', null, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'clique', 'amostra-pdf', 'amostra', null, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'video', 'play', 'amostra', 0, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'video', 'assistiu', 'amostra', 25, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'video', 'assistiu', 'amostra', 50, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'video', 'assistiu', 'amostra', 75, '/', 'celular', 'Chrome'),
  ('v3', 's3', 'clique', 'cadastro', 'amostra', null, '/', 'celular', 'Chrome'),
  ('v4', 's4', 'visita', '/', null, 1, '/', 'computador', 'Chrome'),
  ('v4', 's4', 'video', 'play', 'video', 0, '/', 'computador', 'Chrome'),
  ('v4', 's4', 'video', 'assistiu', 'video', 25, '/', 'computador', 'Chrome'),
  ('v4', 's4', 'video', 'play', 'amostra', 0, '/', 'computador', 'Chrome'),
  ('v5', 's5', 'visita', '/', null, 1, '/', 'computador', 'Chrome'),
  ('v5', 's5', 'clique', 'amostra-pdf', 'amostra', null, '/', 'computador', 'Chrome'),
  ('v6', 's6', 'visita', '/', null, 1, '/', 'computador', 'Chrome'),
  ('v6', 's6', 'clique', 'amostra-pdf', 'amostra', null, '/', 'computador', 'Chrome'),
  ('v6', 's6', 'video', 'play', 'video', 0, '/', 'computador', 'Chrome'),
  ('v6', 's6', 'video', 'play', 'amostra', 0, '/', 'computador', 'Chrome');
insert into public.landing_visitantes_internos (visitante) values ('v6');

create or replace function pg_temp.confere(o_que text, veio anyelement, esperado anyelement) returns void language plpgsql as $$
begin
  if veio is distinct from esperado then
    raise exception 'FALHOU: % (veio %, esperado %)', o_que, veio, esperado;
  end if;
  raise warning 'ok: % = %', o_que, veio;
end $$;

select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', false);

-- ===== 1) O vídeo de apresentação conta só ele =====
select pg_temp.confere('visitas', (public.landing_painel(30)#>>'{totais,visitas}')::int, 5);
select pg_temp.confere('deram play no vídeo de apresentação (com lugar "video" ou sem lugar)',
  (public.landing_painel(30)#>>'{totais,deram_play}')::int, 3);
select pg_temp.confere('quanto assistiram do vídeo de apresentação', public.landing_painel(30)->'video',
  '[{"etapa": "play", "sessoes": 3}, {"etapa": "25%", "sessoes": 2}, {"etapa": "50%", "sessoes": 1}]'::jsonb);

-- ===== 2) A amostra aparece à parte =====
select pg_temp.confere('visitas em que usaram a amostra (PDF ou documentário)',
  (public.landing_painel(30)#>>'{amostra,usaram}')::int, 3);
select pg_temp.confere('visitas em que baixaram o PDF (dois cliques na mesma visita contam uma vez)',
  (public.landing_painel(30)#>>'{amostra,baixaram_pdf}')::int, 2);
select pg_temp.confere('usaram a amostra e clicaram para criar conta na mesma visita',
  (public.landing_painel(30)#>>'{amostra,clicaram_cadastro}')::int, 1);
select pg_temp.confere('quanto assistiram do documentário', public.landing_painel(30)#>'{amostra,video}',
  '[{"etapa": "play", "sessoes": 2}, {"etapa": "25%", "sessoes": 1}, {"etapa": "50%", "sessoes": 1}, {"etapa": "75%", "sessoes": 1}]'::jsonb);
select pg_temp.confere('o clique no PDF continua na lista de cliques, com o seu nome e o seu lugar',
  (select c from jsonb_array_elements(public.landing_painel(30)->'cliques') c where c->>'destino' = 'amostra-pdf'),
  '{"destino": "amostra-pdf", "local": "amostra", "cliques": 3, "pessoas": 2}'::jsonb);

-- ===== 3) A visão para olhar direto no Supabase segue a mesma regra =====
select pg_temp.confere('visão por dia: deram play no vídeo de apresentação',
  (select sum(deram_play)::int from public.landing_resumo_dia), 3);
select pg_temp.confere('visão por dia: baixaram a amostra',
  (select sum(baixaram_amostra)::int from public.landing_resumo_dia), 2);
select pg_temp.confere('visão por dia: deram play no documentário',
  (select sum(deram_play_amostra)::int from public.landing_resumo_dia), 2);

-- ===== 4) Sem amostra no período, o bloco vem zerado =====
delete from public.landing_eventos where local = 'amostra';
select pg_temp.confere('sem amostra: bloco zerado', public.landing_painel(30)->'amostra',
  '{"usaram": 0, "baixaram_pdf": 0, "clicaram_cadastro": 0, "video": [{"etapa": "play", "sessoes": 0}]}'::jsonb);
select pg_temp.confere('sem amostra: o vídeo de apresentação não muda',
  (public.landing_painel(30)#>>'{totais,deram_play}')::int, 3);

\echo TUDO CERTO
