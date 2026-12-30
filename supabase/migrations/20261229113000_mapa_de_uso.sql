-- Mapa de uso (painel de administração): o que as professoras abrem, o que
-- pedem para a Sofia, por onde passam e onde mexem.
--
-- Regras:
--   * só contagens e nomes de telas e de ações do próprio app: nenhum texto
--     digitado e nenhum código de conta sai daqui;
--   * só vira tela o endereço que está na lista de telas do app, mandada pelo
--     painel: o que alguém digita à mão na barra do navegador não é tela;
--   * as contas da lista `contas_internas` ficam fora de tudo;
--   * só admin chama.

-- Nome de tela a partir do endereço. Vale só endereço do próprio app
-- (minúsculas, até três níveis). Link de vídeo perde o código. O resto vira
-- "outra". Com a lista das telas do app (do_app), endereço fora dela também
-- vira "outra".
create or replace function public.uso_tela(rota text, do_app text[] default null)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when x.nome is null or do_app is null or x.nome = any(do_app) then x.nome
    else 'outra'
  end
  from (select case
    when rota is null or rota = '' then null
    when rota = '/' then '/'
    when rota ~ '^/v/[^/?#]+/?$' then '/v/:codigo'
    when rota ~ '^/[a-z0-9-]+(/[a-z0-9-]+){0,2}/?$' then rtrim(rota, '/')
    else 'outra'
  end nome) x
$$;

-- Nome de ação, de botão ou de ferramenta: só o formato dos nomes dados no
-- código (minúsculas, números e _ . : -). Qualquer outro texto vira "outro".
create or replace function public.uso_nome(nome text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when nome ~ '^[a-z0-9][a-z0-9_.:-]{0,59}$' then nome else 'outro' end
$$;

revoke all on function public.uso_tela(text, text[]) from public, anon, authenticated;
revoke all on function public.uso_nome(text) from public, anon, authenticated;

-- dias > 0: só os últimos N dias. dias <= 0: desde o primeiro registro.
-- telas_do_app: os endereços que são tela do app (o painel manda a lista de
-- src/lib/admin/nomesUso.ts). Só eles viram tela no mapa; sem a lista, nenhum.
create or replace function public.admin_mapa_de_uso(dias integer, telas_do_app text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  desde timestamptz := case when coalesce(dias, 0) > 0
    then now() - make_interval(days => least(dias, 3650)) else '-infinity'::timestamptz end;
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
    'primeiro_registro', (select min(u.created_at) from util u),
    'ultimo_uso', (select max(u.created_at) from util u),
    -- Desde quando o app anota cada tipo de registro (a primeira anotação de
    -- qualquer conta): antes dessa data o quadro correspondente não tem dado.
    'anotado_desde', (select jsonb_object_agg(k.tipo, (select min(e.created_at) from public.activity_events e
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
