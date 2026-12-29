-- Início da contagem do painel.
--
-- A partir de um início, o painel conta de novo, do zero: o mapa de uso, quem
-- virou cliente, a página de vendas e as contas que as outras telas fazem no
-- navegador (visão geral, usuários, o que acontece agora, caminho do usuário,
-- quem volta e os links de indicação). O que veio antes continua guardado, sem
-- nenhuma linha apagada, e só deixa de entrar nas contas. Contas cadastradas,
-- assinaturas, receita, cupons e indicações creditadas não são contagem:
-- continuam como estão.
--
-- Um início só vale depois que chega: antes dele, nada muda. Com mais de um,
-- vale o mais recente que já chegou. Para trazer o histórico de volta, basta
-- tirar a linha do início; para recomeçar outra vez, basta pôr outra linha.
--
-- Tudo aqui pode ser aplicado mais de uma vez.

-- 1) Os inícios. Só o banco lê e grava: a tabela tem regra de acesso ligada e
--    nenhuma permissão para quem chega pela API.
create table if not exists public.inicios_da_contagem (
  inicio timestamptz primary key,
  criado_em timestamptz not null default now()
);

alter table public.inicios_da_contagem enable row level security;
revoke all on public.inicios_da_contagem from anon, authenticated;

-- O primeiro início: a virada para 1º de janeiro de 2027, à meia-noite de Brasília.
insert into public.inicios_da_contagem (inicio)
values ('2027-01-01 00:00:00 America/Sao_Paulo'::timestamptz)
on conflict (inicio) do nothing;

-- 2) O início em vigor: o mais recente que já chegou. Sem nenhum, não devolve
--    nada (e o painel conta desde o primeiro registro).
create or replace function public.inicio_da_contagem()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select max(i.inicio) from public.inicios_da_contagem i where i.inicio <= now()
$$;

revoke all on function public.inicio_da_contagem() from public, anon, authenticated;
grant execute on function public.inicio_da_contagem() to service_role;

-- 3) Para as telas do painel que fazem as contas no navegador: o início em
--    vigor, só para admin.
create or replace function public.admin_inicio_da_contagem()
returns timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'apenas admin';
  end if;
  return public.inicio_da_contagem();
end;
$$;

revoke all on function public.admin_inicio_da_contagem() from public, anon;
grant execute on function public.admin_inicio_da_contagem() to authenticated;

-- 4) Painel da página de vendas: igual ao da migração 20261229023000, com o
--    período começando, no mínimo, no início da contagem. De onde veio cada
--    conta nova continua saindo da visita da pessoa, mesmo que ela tenha sido
--    antes do início: é um dado da conta, não uma contagem.
create or replace function public.landing_painel(dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- O período pedido, sem passar para antes do início da contagem em vigor.
  desde timestamptz := greatest(now() - make_interval(days => greatest(1, least(coalesce(dias, 30), 365))),
                                public.inicio_da_contagem());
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

-- 5) "Quem virou cliente": igual ao da migração 20261228220000, com o período
--    começando, no mínimo, no início da contagem.
create or replace function public.admin_conversao(dias integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- O período pedido, sem passar para antes do início da contagem em vigor.
  desde timestamptz := greatest(now() - make_interval(days => greatest(1, least(coalesce(dias, 30), 365))),
                                public.inicio_da_contagem());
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

-- 6) Mapa de uso: igual ao da migração 20261229113000, contando do início da
--    contagem em diante. "Desde o início" (dias <= 0) passa a ser desde o
--    início da contagem; sem início em vigor, desde o primeiro registro.
create or replace function public.admin_mapa_de_uso(dias integer, telas_do_app text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- O início da contagem em vigor; sem início, vale desde sempre.
  contando_desde constant timestamptz := coalesce(public.inicio_da_contagem(), '-infinity'::timestamptz);
  -- O período pedido, sem passar para antes do início da contagem.
  desde timestamptz := greatest(
    case when coalesce(dias, 0) > 0
      then now() - make_interval(days => least(dias, 3650)) else '-infinity'::timestamptz end,
    contando_desde);
  fuso constant text := 'America/Sao_Paulo';
  pausa constant interval := interval '30 minutes';
  lista constant text[] := coalesce(telas_do_app, '{}'::text[]);
  -- Telas de entrada: não são uso do app, mas têm nome onde aparecem (erros e botões).
  entrada constant text[] := array['/auth', '/auth/callback', '/reset-password'];
  r jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'apenas admin';
  end if;

  with interna as (select public.ids_internos() id),
  -- Tudo o que as professoras fizeram, numa linha do tempo só: telas abertas,
  -- ações anotadas pelo app e o que a IA gerou (anotado pelo servidor).
  linha as (
    select v.user_id, v.created_at, 'tela'::text tipo, public.uso_tela(v.route, lista) nome, null::jsonb meta
    from public.page_visits v
    where v.user_id is not null and v.user_id not in (select id from interna)
    union all
    select e.user_id, e.created_at, 'acao', public.uso_nome(e.event_type),
           (case when jsonb_typeof(e.metadata) = 'object' then e.metadata else '{}'::jsonb end)
             || jsonb_build_object('_tela', public.uso_tela(e.route, lista || entrada))
    from public.activity_events e
    where e.user_id is not null and e.user_id not in (select id from interna)
    union all
    select a.user_id, a.created_at, 'ia', public.uso_nome(a.task), null
    from public.ai_usage a
    where a.user_id not in (select id from interna)
  ),
  -- Fora do mapa: telas de entrada e de administração, e endereço que não é tela.
  util as (
    select * from linha l
    where l.nome is not null
      and not (l.tipo = 'tela' and (l.nome = 'outra' or l.nome like '/admin%' or l.nome = any(entrada)))
  ),
  -- Aberturas de endereços que não são tela do app (digitados à mão, links
  -- antigos): ficam fora do mapa e são só contadas. As telas de entrada e de
  -- administração não entram nesta conta.
  fora as (
    select count(*) aberturas, count(distinct v.user_id) pessoas
    from public.page_visits v
    where v.user_id is not null and v.user_id not in (select id from interna)
      and v.created_at >= desde
      and public.uso_tela(v.route, lista) = 'outra'
      and public.uso_tela(v.route) not like '/admin%'
      and public.uso_tela(v.route) <> all(entrada)
  ),
  -- No período, com o número da visita: 30 minutos sem nada começa outra.
  passo as (
    select x.user_id, x.created_at, x.tipo, x.nome, x.meta,
           sum(x.nova) over (partition by x.user_id order by x.created_at, x.tipo, x.nome) visita
    from (
      select u.*, case when lag(u.created_at) over w is null then 1
                       when u.created_at - lag(u.created_at) over w > pausa then 1 else 0 end nova
      from util u
      where u.created_at >= desde
      window w as (partition by u.user_id order by u.created_at, u.tipo, u.nome)
    ) x
  ),
  sessao as (
    select p.user_id, p.visita, min(p.created_at) inicio, max(p.created_at) fim_em
    from passo p group by p.user_id, p.visita
  ),
  -- Telas de cada visita, sem a mesma tela repetida em seguida (recarga da página).
  tela as (
    select y.user_id, y.visita, y.created_at, y.nome,
           row_number() over (partition by y.user_id, y.visita order by y.created_at, y.nome collate "C") ordem
    from (
      select p.user_id, p.visita, p.created_at, p.nome,
             lag(p.nome) over (partition by p.user_id, p.visita order by p.created_at, p.nome collate "C") anterior
      from passo p where p.tipo = 'tela'
    ) y
    where y.anterior is distinct from y.nome
  ),
  fim as (
    select distinct on (t.user_id, t.visita) t.user_id, t.visita, t.nome
    from tela t order by t.user_id, t.visita, t.ordem desc
  ),
  dias_tela as (
    select t.nome, t.user_id from tela t group by t.nome, t.user_id
    having count(distinct (t.created_at at time zone fuso)::date) >= 2
  ),
  telas as (
    select t.nome tela, count(distinct t.user_id) pessoas, count(distinct (t.user_id, t.visita)) visitas,
           count(*) aberturas,
           (select count(*) from fim f where f.nome = t.nome) saidas,
           (select count(*) from dias_tela d where d.nome = t.nome) voltaram
    from tela t group by t.nome
  ),
  -- Caminhos: a primeira tela depois do começo, as trocas de tela e as
  -- primeiras telas de cada visita.
  primeira as (
    select distinct on (t.user_id) t.user_id, t.nome
    from tela t where t.nome not in ('/', '/onboarding')
    order by t.user_id, t.created_at, t.nome collate "C"
  ),
  troca as (
    select t.user_id, t.nome de, lead(t.nome) over (partition by t.user_id, t.visita order by t.ordem) para
    from tela t
  ),
  seq as (
    select t.user_id, t.visita, array_agg(t.nome order by t.ordem) filter (where t.ordem <= 5) caminho, count(*) n
    from tela t group by t.user_id, t.visita
  ),
  -- O que pediram para a IA. O servidor anota o que gerou; o app anota o
  -- resultado de cada pedido (deu certo ou falhou) e as mensagens do chat.
  ia_srv as (select p.nome ferramenta, p.user_id, p.created_at from passo p where p.tipo = 'ia'),
  ia_app as (
    select public.uso_nome(p.meta->>'ferramenta') ferramenta, p.user_id, p.created_at,
           coalesce(p.meta->>'ok', '') = 'true' ok, public.uso_nome(p.meta->>'erro') erro
    from passo p where p.tipo = 'acao' and p.nome = 'ia_resultado'
    union all
    select 'chat_sofia', p.user_id, p.created_at, true, null
    from passo p where p.tipo = 'acao' and p.nome = 'sofia_chat_mensagem'
  ),
  -- O mesmo pedido pode estar nas duas anotações: vale a maior contagem, sem somar.
  ferramentas as (
    select k.ferramenta,
           (select count(distinct z.user_id) from (
              select s.user_id from ia_srv s where s.ferramenta = k.ferramenta
              union all
              select c.user_id from ia_app c where c.ferramenta = k.ferramenta) z) pessoas,
           greatest((select count(*) from ia_srv s where s.ferramenta = k.ferramenta),
                    (select count(*) from ia_app c where c.ferramenta = k.ferramenta and c.ok)) deram_certo,
           (select count(*) from ia_app c where c.ferramenta = k.ferramenta and not c.ok) falharam,
           (select count(distinct c.user_id) from ia_app c
             where c.ferramenta = k.ferramenta and not c.ok) pessoas_com_falha
    from (select s.ferramenta from ia_srv s union select c.ferramenta from ia_app c) k
  ),
  falhas as (
    select c.ferramenta, c.erro, count(*) vezes, count(distinct c.user_id) pessoas
    from ia_app c where not c.ok group by c.ferramenta, c.erro
  ),
  -- As outras ações anotadas pelo app (entrar e sair não são uso; o que tem
  -- quadro próprio fica no seu quadro).
  acoes as (
    select p.nome acao, count(distinct p.user_id) pessoas, count(*) vezes
    from passo p
    where p.tipo = 'acao'
      and p.nome not in ('outro', 'auth_signup', 'auth_login', 'auth_logout', 'ia_resultado', 'uso_clique',
                         'uso_parte', 'documento_exportado', 'ajuste', 'sofia_chat_mensagem')
      and p.nome not like 'admin\_%'
    group by p.nome
  ),
  saidas as (
    select public.uso_nome(p.meta->>'formato') formato, public.uso_nome(p.meta->>'o_que') o_que,
           count(distinct p.user_id) pessoas, count(*) vezes
    from passo p where p.tipo = 'acao' and p.nome = 'documento_exportado' group by 1, 2
  ),
  -- A parte da tela que estava aberta (aba ou módulo), anotada pelo app.
  partes as (
    select public.uso_nome(p.meta->>'parte') parte, count(distinct p.user_id) pessoas,
           count(distinct (p.user_id, p.visita)) visitas, count(*) vezes
    from passo p where p.tipo = 'acao' and p.nome = 'uso_parte' group by 1
  ),
  toques as (
    select coalesce(p.meta->>'_tela', 'outra') tela, public.uso_nome(p.meta->>'alvo') alvo,
           count(distinct p.user_id) pessoas, count(*) vezes
    from passo p where p.tipo = 'acao' and p.nome = 'uso_clique' group by 1, 2
  ),
  ajustes as (
    select public.uso_nome(p.meta->>'o_que') o_que, count(distinct p.user_id) pessoas, count(*) vezes
    from passo p where p.tipo = 'acao' and p.nome = 'ajuste' group by 1
  ),
  erros as (
    select coalesce(public.uso_tela(e.route, lista || entrada), 'outra') tela, count(*) erros, count(distinct e.user_id) pessoas
    from public.platform_errors e
    where e.created_at >= desde and e.user_id is not null and e.user_id not in (select id from interna)
    group by 1
  ),
  -- Passos das visitas de exemplo: telas e partes abertas, o que a IA fez, o que
  -- saiu do app, ajustes e as outras ações. Sem entrar e sair, e sem os toques.
  jp as (
    select t.user_id, t.visita, t.created_at, 'tela'::text t, t.nome n from tela t
    union all
    select p.user_id, p.visita, p.created_at, 'ia', p.nome
    from passo p
    where p.tipo = 'ia' and p.nome <> 'chat_sofia'
      and not exists (  -- o mesmo pedido, já anotado pelo app
        select 1 from ia_app c
        where c.user_id = p.user_id and c.ferramenta = p.nome and c.ok
          and c.created_at between p.created_at - interval '3 minutes' and p.created_at + interval '3 minutes')
    union all
    select p.user_id, p.visita, p.created_at,
           case p.nome when 'ia_resultado' then (case when coalesce(p.meta->>'ok', '') = 'true' then 'ia' else 'falha' end)
                       when 'sofia_chat_mensagem' then 'ia'
                       when 'documento_exportado' then 'saida'
                       when 'ajuste' then 'ajuste'
                       when 'uso_parte' then 'parte'
                       else 'acao' end,
           case p.nome when 'ia_resultado' then public.uso_nome(p.meta->>'ferramenta')
                       when 'sofia_chat_mensagem' then 'chat_sofia'
                       when 'documento_exportado' then public.uso_nome(p.meta->>'formato')
                       when 'ajuste' then public.uso_nome(p.meta->>'o_que')
                       when 'uso_parte' then public.uso_nome(p.meta->>'parte')
                       else p.nome end
    from passo p
    where p.tipo = 'acao'
      and p.nome not in ('outro', 'auth_signup', 'auth_login', 'auth_logout', 'uso_clique')
      and p.nome not like 'admin\_%'
  ),
  jornada as (
    select s.inicio,
           ((now() at time zone fuso)::date - (s.inicio at time zone fuso)::date) ha_dias,
           ceil(extract(epoch from s.fim_em - s.inicio) / 60)::int minutos,
           (select count(*) from jp j where j.user_id = s.user_id and j.visita = s.visita) n,
           (select jsonb_agg(jsonb_build_object('t', q.t, 'n', q.n) order by q.created_at, q.t, q.n collate "C")
            from (select j.created_at, j.t, j.n from jp j
                  where j.user_id = s.user_id and j.visita = s.visita
                  order by j.created_at, j.t, j.n collate "C" limit 30) q) passos
    from sessao s
  )
  select jsonb_build_object(
    'dias', greatest(coalesce(dias, 0), 0),
    'primeiro_registro', (select min(u.created_at) from util u where u.created_at >= contando_desde),
    'ultimo_uso', (select max(u.created_at) from util u where u.created_at >= contando_desde),
    -- Desde quando o app anota cada tipo de registro (a primeira anotação de
    -- qualquer conta): antes dessa data o quadro correspondente não tem dado.
    -- O que já era anotado antes do início da contagem vale desde o início.
    'anotado_desde', (select jsonb_object_agg(k.tipo, (select case when min(e.created_at) is not null
                                                                    then greatest(min(e.created_at), contando_desde) end
                                                        from public.activity_events e
                                                        where e.event_type = k.tipo))
                      from unnest(array['ia_resultado', 'documento_exportado', 'uso_parte', 'uso_clique', 'ajuste']) k(tipo)),
    'resumo', jsonb_build_object(
      'pessoas', (select count(distinct p.user_id) from passo p),
      'visitas', (select count(*) from sessao),
      'passaram_do_inicio', (select count(*) from primeira),
      'geraram', (select count(distinct z.user_id) from (
                    select s.user_id from ia_srv s union all select c.user_id from ia_app c where c.ok) z),
      'voltaram', (select count(*) from (
                    select p.user_id from passo p group by p.user_id
                    having count(distinct (p.created_at at time zone fuso)::date) >= 2) z)),
    'telas', coalesce((select jsonb_agg(to_jsonb(t) order by t.pessoas desc, t.aberturas desc, t.tela collate "C")
                       from telas t), '[]'::jsonb),
    'fora_do_mapa', (select to_jsonb(f) from fora f),
    'primeira_tela', coalesce((select jsonb_agg(to_jsonb(q) order by q.pessoas desc, q.tela collate "C") from (
        select p.nome tela, count(*) pessoas from primeira p group by p.nome) q), '[]'::jsonb),
    'passos', coalesce((select jsonb_agg(to_jsonb(q) order by q.vezes desc, q.pessoas desc, q.de collate "C", q.para collate "C") from (
        select t.de, t.para, count(*) vezes, count(distinct t.user_id) pessoas
        from troca t where t.para is not null group by t.de, t.para
        order by count(*) desc, count(distinct t.user_id) desc, t.de collate "C", t.para collate "C" limit 30) q), '[]'::jsonb),
    'sequencias', coalesce((select jsonb_agg(jsonb_build_object('caminho', to_jsonb(q.caminho), 'visitas', q.visitas, 'pessoas', q.pessoas)
                                             order by q.visitas desc, q.pessoas desc, q.chave collate "C") from (
        select s.caminho, array_to_string(s.caminho, ' > ') chave, count(*) visitas, count(distinct s.user_id) pessoas
        from seq s where s.n >= 2 group by s.caminho
        order by count(*) desc, count(distinct s.user_id) desc, array_to_string(s.caminho, ' > ') collate "C" limit 15) q), '[]'::jsonb),
    'ferramentas', coalesce((select jsonb_agg(to_jsonb(f) order by f.pessoas desc, f.deram_certo desc, f.ferramenta collate "C")
                             from ferramentas f), '[]'::jsonb),
    'falhas_ia', coalesce((select jsonb_agg(to_jsonb(f) order by f.vezes desc, f.ferramenta collate "C", f.erro collate "C")
                           from falhas f), '[]'::jsonb),
    'acoes', coalesce((select jsonb_agg(to_jsonb(a) order by a.pessoas desc, a.vezes desc, a.acao collate "C")
                       from acoes a), '[]'::jsonb),
    'saidas', coalesce((select jsonb_agg(to_jsonb(s) order by s.vezes desc, s.pessoas desc, s.formato collate "C", s.o_que collate "C")
                        from saidas s), '[]'::jsonb),
    'partes', coalesce((select jsonb_agg(to_jsonb(p) order by p.pessoas desc, p.vezes desc, p.parte collate "C")
                        from partes p), '[]'::jsonb),
    'toques', coalesce((select jsonb_agg(to_jsonb(q) order by q.vezes desc, q.pessoas desc, q.tela collate "C", q.alvo collate "C") from (
        select t.* from toques t
        order by t.vezes desc, t.pessoas desc, t.tela collate "C", t.alvo collate "C" limit 80) q), '[]'::jsonb),
    'ajustes', coalesce((select jsonb_agg(to_jsonb(a) order by a.vezes desc, a.pessoas desc, a.o_que collate "C")
                         from ajustes a), '[]'::jsonb),
    'erros', coalesce((select jsonb_agg(to_jsonb(e) order by e.erros desc, e.tela collate "C") from erros e), '[]'::jsonb),
    'jornadas', coalesce((select jsonb_agg(jsonb_build_object('ha_dias', q.ha_dias, 'minutos', q.minutos, 'passos', q.passos)
                                           order by q.inicio desc) from (
        select j.* from jornada j where j.n >= 3 order by j.inicio desc limit 12) q), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;

revoke all on function public.admin_mapa_de_uso(integer, text[]) from public, anon;
grant execute on function public.admin_mapa_de_uso(integer, text[]) to authenticated;
