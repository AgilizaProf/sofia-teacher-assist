-- Contas internas e de teste ficam fora de todas as métricas.
--
-- As contas do dono, da equipe e as contas de teste entram no app o tempo todo
-- e distorcem os números: pessoas cadastradas, quem usou, quem virou cliente,
-- de onde vieram as contas. Aqui ficam a lista dessas contas (por e-mail) e as
-- funções que o painel usa para deixá-las de fora. As linhas da lista NÃO
-- ficam neste arquivo: o repositório é público e a lista é gravada direto no
-- banco.
--
-- O mesmo vale para a página de vendas: o navegador do dono pode ser marcado
-- como visitante interno e sai do painel da página.
--
-- Tudo aqui pode ser aplicado mais de uma vez.

-- 1) As duas listas. Só o banco lê e grava: têm regra de acesso ligada e
--    nenhuma permissão para quem chega pela API.
create table if not exists public.contas_internas (
  email text primary key,
  criado_em timestamptz not null default now(),
  -- Sempre em minúsculas e sem espaços, para a comparação com a conta valer.
  constraint contas_internas_email check (email = lower(btrim(email)) and email like '%_@_%')
);
alter table public.contas_internas enable row level security;
revoke all on public.contas_internas from anon, authenticated;

create table if not exists public.landing_visitantes_internos (
  visitante text primary key,
  criado_em timestamptz not null default now(),
  constraint landing_visitantes_internos_tamanho check (length(visitante) between 1 and 64)
);
alter table public.landing_visitantes_internos enable row level security;
revoke all on public.landing_visitantes_internos from anon, authenticated;

-- 2) Códigos (user_id) das contas cujo e-mail está na lista. Uma conta criada
--    depois com um e-mail da lista já nasce interna.
create or replace function public.ids_internos()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id
  from auth.users u
  join public.contas_internas c on c.email = lower(btrim(u.email))
$$;

revoke all on function public.ids_internos() from public, anon, authenticated;
grant execute on function public.ids_internos() to service_role;

-- 3) Para as telas do painel que fazem as contas no navegador (Visão geral,
--    Usuários, O que acontece agora, Caminho do usuário, Quem volta, Consumo
--    de IA): devolve só os códigos, e só para admin.
create or replace function public.admin_contas_internas()
returns uuid[]
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'apenas admin';
  end if;
  return coalesce((select array_agg(i order by i) from public.ids_internos() i), '{}'::uuid[]);
end;
$$;

revoke all on function public.admin_contas_internas() from public, anon;
grant execute on function public.admin_contas_internas() to authenticated;

-- 4) Painel da página de vendas: igual ao da migração 20261227160000, sem os
--    visitantes internos.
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
      'deram_play', (select count(distinct sessao) from e where evento = 'video' and detalhe = 'play'),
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
        select 'play' etapa, 0 ordem, count(distinct sessao) n from e where evento = 'video' and detalhe = 'play'
        union all
        select valor || '%', valor, count(distinct sessao) from e
        where evento = 'video' and detalhe = 'assistiu' group by valor
      ) x), '[]'::jsonb),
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

-- 5) As visões para olhar direto no Supabase seguem a mesma regra.
create or replace view public.landing_resumo_dia with (security_invoker = true) as
select (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       count(*) filter (where evento = 'visita') as visitas,
       count(distinct visitante) filter (where evento = 'visita') as visitantes,
       count(distinct sessao) filter (where evento = 'video' and detalhe = 'play') as deram_play,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'cadastro') as clicaram_cadastro,
       count(distinct sessao) filter (where evento = 'clique' and detalhe = 'entrar') as clicaram_entrar,
       count(distinct sessao) filter (where evento = 'clique' and detalhe like 'whatsapp%') as clicaram_whatsapp,
       count(distinct sessao) filter (where evento = 'rolagem' and valor = 100) as chegaram_ao_fim,
       count(distinct visitante) filter (where evento = 'conta') as contas_criadas
from public.landing_eventos
where visitante not in (select visitante from public.landing_visitantes_internos)
group by 1 order by 1 desc;

create or replace view public.landing_cliques with (security_invoker = true) as
select detalhe as destino, local as onde, count(*) as cliques, count(distinct visitante) as pessoas,
       max(criado_em) as ultimo
from public.landing_eventos
where evento = 'clique'
  and visitante not in (select visitante from public.landing_visitantes_internos)
group by 1, 2 order by 3 desc;

create or replace view public.landing_origens with (security_invoker = true) as
select public.landing_origem(utm_source, referencia) as origem,
       public.landing_campanha(utm_source, utm_medium, utm_campaign, utm_content) as campanha,
       count(*) as visitas, count(distinct visitante) as visitantes
from public.landing_eventos
where evento = 'visita'
  and visitante not in (select visitante from public.landing_visitantes_internos)
group by 1, 2 order by 3 desc;

revoke all on public.landing_resumo_dia, public.landing_cliques, public.landing_origens from anon, authenticated;

-- 6) "Quem virou cliente": igual ao da migração 20261227160000, sem as sessões
--    e sem os cadastros das contas internas.
create or replace function public.admin_conversao(dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(dias, 30), 365)));
  robo constant text := 'bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|prerender|preview|playwright|puppeteer|curl|python|axios|node-fetch';
  r jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'apenas admin';
  end if;

  with interna as (select public.ids_internos() id),
  -- Sessão em que uma conta interna entrou: sai inteira, inclusive a tela de
  -- login aberta antes de entrar. "anon" e "ssr" são códigos genéricos,
  -- divididos por vários navegadores; neles só saem as linhas da própria conta.
  sessao_interna as (
    select distinct session_id from public.page_visits
    where user_id in (select id from interna) and session_id not in ('anon', 'ssr')
  ),
  v as (
    select session_id, is_login_page, user_agent, device_type, browser,
           (coalesce(user_agent, '') ~* robo) eh_robo
    from public.page_visits
    where created_at >= desde
      and (user_id is null or user_id not in (select id from interna))
      and session_id not in (select session_id from sessao_interna)
  ),
  s as (
    select session_id, bool_or(is_login_page) viu_login, max(user_agent) ua,
           max(device_type) device_type, max(browser) browser
    from v where not eh_robo group by session_id
  ),
  c as (
    select viu_login,
      case device_type when 'mobile' then 'Celular' when 'tablet' then 'Tablet'
                       when 'desktop' then 'Computador' else 'Outro' end aparelho,
      case when ua ~* 'iPhone|iPad|iPod' then 'iPhone ou iPad' when ua ~* 'Android' then 'Android'
           when ua ~* 'Windows' then 'Windows' when ua ~* 'Mac OS X|Macintosh' then 'Mac'
           when ua ~* 'Linux' then 'Linux' else 'Outro' end sistema,
      case when ua ~* 'Instagram' then 'Instagram (dentro do app)'
           when ua ~* 'FBAN|FBAV|FB_IAB' then 'Facebook (dentro do app)'
           else coalesce(nullif(browser, ''), 'Outro') end navegador
    from s
  )
  select jsonb_build_object(
    'siteVisits', (select count(*) from c),
    'loginVisits', (select count(*) from c where viu_login),
    'signups', (select count(*) from public.profiles
                where created_at >= desde and user_id not in (select id from interna)),
    'robos', (select count(distinct session_id) from v where eh_robo),
    'devices', coalesce((select jsonb_object_agg(aparelho, n) from (select aparelho, count(*) n from c group by 1) x), '{}'::jsonb),
    'os', coalesce((select jsonb_object_agg(sistema, n) from (select sistema, count(*) n from c group by 1) x), '{}'::jsonb),
    'browser', coalesce((select jsonb_object_agg(navegador, n) from (select navegador, count(*) n from c group by 1) x), '{}'::jsonb)
  ) into r;
  return r;
end;
$$;

revoke all on function public.admin_conversao(integer) from public, anon;
grant execute on function public.admin_conversao(integer) to authenticated;
