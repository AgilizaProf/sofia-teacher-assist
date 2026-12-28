-- Medição da landing page (agilizaprof.com.br).
-- A página grava eventos anônimos aqui com a chave pública (só INSERT).
-- Ninguém lê pela API: os números saem pela função landing_painel (só admin)
-- e pelas visões landing_* (Supabase, Table Editor / SQL Editor).
-- Nada de nome, e-mail ou IP: só um código aleatório do navegador.

create table if not exists public.landing_eventos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  visitante text not null,         -- código aleatório guardado no navegador
  sessao text not null,            -- muda a cada vez que a página é aberta
  evento text not null,            -- visita, secao, rolagem, clique, video, faq, tempo
  detalhe text,                    -- ex.: nome da seção, destino do clique, pergunta
  local text,                      -- seção onde o clique aconteceu
  valor integer,                   -- ex.: % rolada, % do vídeo, segundos na página
  pagina text,
  referencia text,                 -- site de onde a pessoa veio
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  dispositivo text, sistema text, navegador text,
  largura integer,
  constraint landing_eventos_evento check (evento in ('visita','secao','rolagem','clique','video','faq','tempo')),
  constraint landing_eventos_tamanhos check (
    length(visitante) <= 64 and length(sessao) <= 64
    and coalesce(length(detalhe),0) <= 200 and coalesce(length(local),0) <= 60
    and coalesce(length(pagina),0) <= 300 and coalesce(length(referencia),0) <= 300
    and coalesce(length(utm_source),0) <= 120 and coalesce(length(utm_medium),0) <= 120
    and coalesce(length(utm_campaign),0) <= 200 and coalesce(length(utm_content),0) <= 200
    and coalesce(length(utm_term),0) <= 200
    and coalesce(length(dispositivo),0) <= 20 and coalesce(length(sistema),0) <= 20
    and coalesce(length(navegador),0) <= 20
    and (valor is null or valor between 0 and 86400)
    and (largura is null or largura between 0 and 10000)
  )
);

create index if not exists landing_eventos_criado_em on public.landing_eventos (criado_em desc);
create index if not exists landing_eventos_evento on public.landing_eventos (evento, criado_em desc);

alter table public.landing_eventos enable row level security;

revoke all on public.landing_eventos from anon, authenticated;
grant insert on public.landing_eventos to anon, authenticated;

drop policy if exists "landing grava eventos" on public.landing_eventos;
create policy "landing grava eventos" on public.landing_eventos
  for insert to anon, authenticated
  with check (criado_em > now() - interval '5 minutes' and criado_em < now() + interval '5 minutes');

drop policy if exists "admin le eventos da landing" on public.landing_eventos;
create policy "admin le eventos da landing" on public.landing_eventos
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
grant select on public.landing_eventos to authenticated;

-- Painel: um JSON com tudo o que a tela "Landing page" do admin mostra.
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
  rol as (select sessao, max(valor) p from e where evento = 'rolagem' group by sessao)
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'visitas', (select count(*) from vis),
      'visitantes', (select count(distinct visitante) from vis),
      'novos', (select count(*) from vis where valor = 1),
      'clicaram_cadastro', (select count(*) from cad),
      'clicaram_entrar', (select count(*) from ent),
      'deram_play', (select count(distinct sessao) from e where evento = 'video' and detalhe = 'play'),
      'tempo_mediano_s', (select percentile_cont(0.5) within group (order by s) from tempo),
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

-- Visões para olhar direto no Supabase (Table Editor). Não ficam expostas na API.
create or replace view public.landing_resumo_dia with (security_invoker = true) as
select (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       count(*) filter (where evento = 'visita') as visitas,
       count(distinct visitante) filter (where evento = 'visita') as visitantes,
       count(distinct sessao) filter (where evento = 'video' and detalhe = 'play') as deram_play,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'cadastro') as clicaram_cadastro,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'entrar') as clicaram_entrar,
       count(distinct sessao) filter (where evento = 'clique' and detalhe like 'whatsapp%') as clicaram_whatsapp,
       count(distinct sessao) filter (where evento = 'rolagem' and valor = 100) as chegaram_ao_fim
from public.landing_eventos group by 1 order by 1 desc;

create or replace view public.landing_cliques with (security_invoker = true) as
select detalhe as destino, local as onde, count(*) as cliques, count(distinct visitante) as pessoas,
       max(criado_em) as ultimo
from public.landing_eventos where evento = 'clique' group by 1, 2 order by 3 desc;

create or replace view public.landing_origens with (security_invoker = true) as
select coalesce(nullif(utm_source,''), nullif(referencia,''), 'direto') as origem,
       utm_medium, utm_campaign, count(*) as visitas, count(distinct visitante) as visitantes
from public.landing_eventos where evento = 'visita' group by 1, 2, 3 order by 4 desc;

revoke all on public.landing_resumo_dia, public.landing_cliques, public.landing_origens from anon, authenticated;
