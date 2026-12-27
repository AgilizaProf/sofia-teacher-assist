-- Painel da landing: conta também as contas criadas no app por quem veio
-- da página (o app grava metadata.origem no evento auth_signup).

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

  with e as (select * from public.landing_eventos where criado_em >= desde),
  vis as (select * from e where evento = 'visita'),
  cad as (select distinct sessao from e where evento = 'clique' and detalhe = 'cadastro'),
  ent as (select distinct sessao from e where evento = 'clique' and detalhe = 'entrar'),
  tempo as (select sessao, max(valor) s from e where evento = 'tempo' group by sessao),
  rol as (select sessao, max(valor) p from e where evento = 'rolagem' group by sessao),
  -- Contas criadas no app por quem veio da landing (o app guarda o código lp).
  sig as (
    select a.metadata->'origem' o,
      (select coalesce(nullif(v.utm_source,''), nullif(v.referencia,''), 'direto')
         from public.landing_eventos v
        where v.evento = 'visita' and v.visitante = a.metadata->'origem'->>'lp'
        order by v.criado_em limit 1) origem_visita
    from public.activity_events a
    where a.event_type = 'auth_signup' and a.created_at >= desde
      and coalesce(a.metadata->'origem'->>'lp', a.metadata->'origem'->>'utm_source') is not null
  ),
  contas as (
    select coalesce(o->>'utm_source', origem_visita, 'direto') origem,
           nullif(concat_ws(' / ', o->>'utm_source', o->>'utm_medium', o->>'utm_campaign', o->>'utm_content'), '') campanha
    from sig
  )
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'visitas', (select count(*) from vis),
      'visitantes', (select count(distinct visitante) from vis),
      'novos', (select count(*) from vis where valor = 1),
      'clicaram_cadastro', (select count(*) from cad),
      'clicaram_entrar', (select count(*) from ent),
      'deram_play', (select count(distinct sessao) from e where evento = 'video' and detalhe = 'play'),
      'tempo_mediano_s', (select percentile_cont(0.5) within group (order by s) from tempo),
      'contas_criadas', (select count(*) from contas),
      'rolagem_media', (select round(avg(coalesce(p,0))) from vis left join rol using (sessao))
    ),
    'por_dia', coalesce((
      select jsonb_agg(d order by d->>'dia') from (
        select jsonb_build_object(
          'dia', to_char(date_trunc('day', v.criado_em at time zone 'America/Sao_Paulo'), 'YYYY-MM-DD'),
          'visitas', count(*),
          'visitantes', count(distinct v.visitante),
          'cadastro', count(*) filter (where v.sessao in (select sessao from cad))
        ) d
        from vis v group by date_trunc('day', v.criado_em at time zone 'America/Sao_Paulo')
      ) x), '[]'::jsonb),
    'secoes', coalesce((
      select jsonb_agg(jsonb_build_object('secao', detalhe, 'sessoes', n) order by n desc)
      from (select detalhe, count(distinct sessao) n from e where evento = 'secao' group by detalhe) x), '[]'::jsonb),
    'rolagem', coalesce((
      select jsonb_agg(jsonb_build_object('ate', valor, 'sessoes', n) order by valor)
      from (select valor, count(distinct sessao) n from e where evento = 'rolagem' group by valor) x), '[]'::jsonb),
    'cliques', coalesce((
      select jsonb_agg(jsonb_build_object('destino', detalhe, 'local', local, 'cliques', n, 'pessoas', p) order by n desc)
      from (select detalhe, local, count(*) n, count(distinct visitante) p from e where evento = 'clique' group by detalhe, local) x), '[]'::jsonb),
    'video', coalesce((
      select jsonb_agg(jsonb_build_object('etapa', etapa, 'sessoes', n) order by ordem)
      from (
        select 'play' etapa, 0 ordem, count(distinct sessao) n from e where evento = 'video' and detalhe = 'play'
        union all
        select valor || '%', valor, count(distinct sessao) from e where evento = 'video' and detalhe = 'assistiu' group by valor
      ) x), '[]'::jsonb),
    'faq', coalesce((
      select jsonb_agg(jsonb_build_object('pergunta', detalhe, 'aberturas', n) order by n desc)
      from (select detalhe, count(*) n from e where evento = 'faq' group by detalhe) x), '[]'::jsonb),
    'origens', coalesce((
      select jsonb_agg(jsonb_build_object('origem', o, 'visitas', n, 'cadastro', c) order by n desc)
      from (
        select coalesce(nullif(utm_source,''), nullif(referencia,''), 'direto') o, count(*) n,
               count(*) filter (where sessao in (select sessao from cad)) c
        from vis group by 1 order by 2 desc limit 30
      ) x), '[]'::jsonb),
    'campanhas', coalesce((
      select jsonb_agg(jsonb_build_object('campanha', c, 'visitas', n, 'cadastro', k) order by n desc)
      from (
        select concat_ws(' / ', utm_source, utm_medium, utm_campaign, utm_content) c, count(*) n,
               count(*) filter (where sessao in (select sessao from cad)) k
        from vis where utm_source is not null or utm_campaign is not null group by 1 order by 2 desc limit 30
      ) x), '[]'::jsonb),
    'contas', coalesce((
      select jsonb_agg(jsonb_build_object('origem', origem, 'campanha', campanha, 'contas', n) order by n desc)
      from (select origem, campanha, count(*) n from contas group by 1, 2) x), '[]'::jsonb),
    'dispositivos', coalesce((
      select jsonb_agg(jsonb_build_object('dispositivo', dispositivo, 'visitas', n, 'cadastro', c) order by n desc)
      from (
        select coalesce(dispositivo,'?') dispositivo, count(*) n,
               count(*) filter (where sessao in (select sessao from cad)) c
        from vis group by 1
      ) x), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;

revoke all on function public.landing_painel(integer) from public, anon;
grant execute on function public.landing_painel(integer) to authenticated;
