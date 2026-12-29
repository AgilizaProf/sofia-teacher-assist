-- Amostra grátis da página de vendas: um PDF para baixar e um documentário.
--
-- A página (medicao.js) grava o documentário no lugar "amostra" e o clique no
-- PDF como "amostra-pdf". Sem esta mudança, o painel somava qualquer vídeo da
-- página em "deram play" e no funil do vídeo, e o documentário entraria na
-- conta do vídeo de apresentação.
--
-- 1) landing_painel: "deram_play" e "video" passam a contar só o vídeo de
--    apresentação (lugar "video", ou sem lugar nas visitas antigas). A amostra
--    ganha um bloco próprio, "amostra": visitas em que a pessoa usou a amostra,
--    quantas baixaram o PDF, quantas dessas visitas clicaram para criar conta e
--    até onde assistiram ao documentário. O resto da função é igual ao da
--    migração 20261228220000.
-- 2) landing_resumo_dia (para olhar direto no Supabase): "deram_play" segue a
--    mesma regra e a visão ganha duas colunas no fim, "baixaram_amostra" e
--    "deram_play_amostra".

create or replace function public.landing_painel(dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(dias, 30), 365)));
  r jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'apenas admin';
  end if;

  with e as (
    select * from public.landing_eventos
    where criado_em >= desde
      and visitante not in (select visitante from public.landing_visitantes_internos)
  ),
  vis as (
    select *, public.landing_origem(utm_source, referencia) origem,
           public.landing_campanha(utm_source, utm_medium, utm_campaign, utm_content) campanha
    from e where evento = 'visita'
  ),
  cad as (select distinct sessao from e where evento = 'clique' and detalhe = 'cadastro'),
  ent as (select distinct sessao from e where evento = 'clique' and detalhe = 'entrar'),
  tempo as (select sessao, max(valor) s from e where evento = 'tempo' group by sessao),
  rol as (select sessao, max(valor) p from e where evento = 'rolagem' group by sessao),
  -- Vídeo de apresentação: fica na seção "video" (as visitas antigas vieram sem
  -- lugar). Vídeo em outro lugar da página é outro vídeo, e não entra nesta conta.
  vid as (select * from e where evento = 'video' and coalesce(nullif(local, ''), 'video') = 'video'),
  -- Amostra grátis: o documentário fica no lugar "amostra" e o PDF é o clique "amostra-pdf".
  vid_am as (select * from e where evento = 'video' and local = 'amostra'),
  pdf_am as (select distinct sessao from e where evento = 'clique' and detalhe = 'amostra-pdf'),
  -- Visitas em que a pessoa usou a amostra: baixou o PDF ou deu play no documentário.
  am as (
    select sessao from pdf_am
    union
    select sessao from vid_am where detalhe = 'play'
  ),
  -- Contas criadas no app no período (uma por visitante).
  contas as (
    select distinct on (c.visitante) c.visitante, c.criado_em, c.detalhe provedor,
           c.utm_source, c.utm_medium, c.utm_campaign, c.utm_content, c.dispositivo, c.navegador
    from e c
    where c.evento = 'conta'
    order by c.visitante, c.criado_em
  ),
  -- Cada conta herda a origem da última visita "com origem" daquela pessoa
  -- (anúncio, post, outro site), mesmo que ela tenha voltado depois direto.
  -- Quem criou a conta sem passar pela página fica como "direto no app".
  contas_f as (
    select c.visitante, c.provedor, c.criado_em, (v.visitante is not null) veio_da_pagina,
           case when v.visitante is not null then v.origem
                when nullif(btrim(c.utm_source), '') is not null then lower(btrim(c.utm_source))
                else 'direto no app' end origem,
           coalesce(v.campanha, public.landing_campanha(c.utm_source, c.utm_medium, c.utm_campaign, c.utm_content)) campanha,
           coalesce(v.dispositivo, c.dispositivo, '?') dispositivo,
           coalesce(v.navegador, c.navegador, '?') navegador
    from contas c
    left join lateral (
      select vv.visitante, public.landing_origem(vv.utm_source, vv.referencia) origem,
             public.landing_campanha(vv.utm_source, vv.utm_medium, vv.utm_campaign, vv.utm_content) campanha,
             vv.dispositivo, vv.navegador
      from public.landing_eventos vv
      where vv.evento = 'visita' and vv.visitante = c.visitante
        and vv.criado_em <= c.criado_em + interval '5 minutes'
      order by (nullif(vv.utm_source, '') is not null or nullif(vv.referencia, '') is not null) desc,
               vv.criado_em desc
      limit 1
    ) v on true
  )
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'visitas', (select count(*) from vis),
      'visitantes', (select count(distinct visitante) from vis),
      'novos', (select count(*) from vis where valor = 1),
      'clicaram_cadastro', (select count(*) from cad),
      'clicaram_entrar', (select count(*) from ent),
      'deram_play', (select count(distinct sessao) from vid where detalhe = 'play'),
      'tempo_mediano_s', (select percentile_cont(0.5) within group (order by s) from tempo),
      'rolagem_media', (select round(avg(coalesce(p, 0))) from vis left join rol using (sessao)),
      'contas_criadas', (select count(*) from contas_f),
      'contas_da_pagina', (select count(*) from contas_f where veio_da_pagina)
    ),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'visitas', visitas, 'visitantes', visitantes,
                                          'cadastro', cadastro, 'contas', contas) order by dia)
      from (
        select coalesce(a.dia, b.dia) dia, coalesce(a.visitas, 0) visitas, coalesce(a.visitantes, 0) visitantes,
               coalesce(a.cadastro, 0) cadastro, coalesce(b.contas, 0) contas
        from (select to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') dia, count(*) visitas,
                     count(distinct visitante) visitantes,
                     count(*) filter (where sessao in (select sessao from cad)) cadastro
              from vis group by 1) a
        full join (select to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') dia, count(*) contas
                   from contas_f group by 1) b on a.dia = b.dia
      ) x), '[]'::jsonb),
    'secoes', coalesce((
      select jsonb_agg(jsonb_build_object('secao', detalhe, 'sessoes', n) order by n desc)
      from (select detalhe, count(distinct sessao) n from e where evento = 'secao' group by detalhe) x), '[]'::jsonb),
    'rolagem', coalesce((
      select jsonb_agg(jsonb_build_object('ate', valor, 'sessoes', n) order by valor)
      from (select valor, count(distinct sessao) n from e where evento = 'rolagem' group by valor) x), '[]'::jsonb),
    'cliques', coalesce((
      select jsonb_agg(jsonb_build_object('destino', detalhe, 'local', local, 'cliques', n, 'pessoas', p) order by n desc)
      from (select detalhe, local, count(*) n, count(distinct visitante) p
            from e where evento = 'clique' group by detalhe, local) x), '[]'::jsonb),
    'video', coalesce((
      select jsonb_agg(jsonb_build_object('etapa', etapa, 'sessoes', n) order by ordem)
      from (
        select 'play' etapa, 0 ordem, count(distinct sessao) n from vid where detalhe = 'play'
        union all
        select valor || '%', valor, count(distinct sessao) from vid
        where detalhe = 'assistiu' group by valor
      ) x), '[]'::jsonb),
    'amostra', jsonb_build_object(
      'usaram', (select count(*) from am),
      'baixaram_pdf', (select count(*) from pdf_am),
      'clicaram_cadastro', (select count(*) from am where sessao in (select sessao from cad)),
      'video', coalesce((
        select jsonb_agg(jsonb_build_object('etapa', etapa, 'sessoes', n) order by ordem)
        from (
          select 'play' etapa, 0 ordem, count(distinct sessao) n from vid_am where detalhe = 'play'
          union all
          select valor || '%', valor, count(distinct sessao) from vid_am
          where detalhe = 'assistiu' group by valor
        ) x), '[]'::jsonb)
    ),
    'faq', coalesce((
      select jsonb_agg(jsonb_build_object('pergunta', detalhe, 'aberturas', n) order by n desc)
      from (select detalhe, count(*) n from e where evento = 'faq' group by detalhe) x), '[]'::jsonb),
    'origens', coalesce((
      select jsonb_agg(jsonb_build_object('origem', origem, 'visitas', visitas, 'cadastro', cadastro, 'contas', contas)
                       order by visitas desc, contas desc, origem)
      from (
        select coalesce(a.origem, b.origem) origem, coalesce(a.n, 0) visitas, coalesce(a.c, 0) cadastro, coalesce(b.k, 0) contas
        from (select origem, count(*) n, count(*) filter (where sessao in (select sessao from cad)) c from vis group by 1) a
        full join (select origem, count(*) k from contas_f group by 1) b on a.origem = b.origem
        order by 2 desc, 4 desc limit 40
      ) x), '[]'::jsonb),
    'campanhas', coalesce((
      select jsonb_agg(jsonb_build_object('campanha', campanha, 'visitas', visitas, 'cadastro', cadastro, 'contas', contas)
                       order by visitas desc, contas desc, campanha)
      from (
        select coalesce(a.campanha, b.campanha) campanha, coalesce(a.n, 0) visitas, coalesce(a.c, 0) cadastro, coalesce(b.k, 0) contas
        from (select campanha, count(*) n, count(*) filter (where sessao in (select sessao from cad)) c
              from vis where campanha is not null group by 1) a
        full join (select campanha, count(*) k from contas_f where campanha is not null group by 1) b on a.campanha = b.campanha
        order by 2 desc, 4 desc limit 40
      ) x), '[]'::jsonb),
    'dispositivos', coalesce((
      select jsonb_agg(jsonb_build_object('dispositivo', dispositivo, 'visitas', visitas, 'cadastro', cadastro, 'contas', contas)
                       order by visitas desc, contas desc)
      from (
        select coalesce(a.dispositivo, b.dispositivo) dispositivo, coalesce(a.n, 0) visitas, coalesce(a.c, 0) cadastro, coalesce(b.k, 0) contas
        from (select coalesce(dispositivo, '?') dispositivo, count(*) n,
                     count(*) filter (where sessao in (select sessao from cad)) c from vis group by 1) a
        full join (select dispositivo, count(*) k from contas_f where veio_da_pagina group by 1) b on a.dispositivo = b.dispositivo
      ) x), '[]'::jsonb),
    'navegadores', coalesce((
      select jsonb_agg(jsonb_build_object('navegador', navegador, 'visitas', visitas, 'cadastro', cadastro, 'contas', contas)
                       order by visitas desc, contas desc)
      from (
        select coalesce(a.navegador, b.navegador) navegador, coalesce(a.n, 0) visitas, coalesce(a.c, 0) cadastro, coalesce(b.k, 0) contas
        from (select coalesce(navegador, '?') navegador, count(*) n,
                     count(*) filter (where sessao in (select sessao from cad)) c from vis group by 1) a
        full join (select navegador, count(*) k from contas_f where veio_da_pagina group by 1) b on a.navegador = b.navegador
      ) x), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;

revoke all on function public.landing_painel(integer) from public, anon;
grant execute on function public.landing_painel(integer) to authenticated;

create or replace view public.landing_resumo_dia with (security_invoker = true) as
select (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       count(*) filter (where evento = 'visita') as visitas,
       count(distinct visitante) filter (where evento = 'visita') as visitantes,
       count(distinct sessao) filter (where evento = 'video' and detalhe = 'play'
                                        and coalesce(nullif(local, ''), 'video') = 'video') as deram_play,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'cadastro') as clicaram_cadastro,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'entrar') as clicaram_entrar,
       count(distinct sessao) filter (where evento = 'clique' and detalhe like 'whatsapp%') as clicaram_whatsapp,
       count(distinct sessao) filter (where evento = 'rolagem' and valor = 100) as chegaram_ao_fim,
       count(distinct visitante) filter (where evento = 'conta') as contas_criadas,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'amostra-pdf') as baixaram_amostra,
       count(distinct sessao) filter (where evento = 'video' and detalhe = 'play'
                                        and local = 'amostra') as deram_play_amostra
from public.landing_eventos
where visitante not in (select visitante from public.landing_visitantes_internos)
group by 1 order by 1 desc;
