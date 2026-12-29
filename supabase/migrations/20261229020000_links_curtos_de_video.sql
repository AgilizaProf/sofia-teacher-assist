-- Links curtos dos vídeos mandados pelo WhatsApp (agilizaprof.app.br/v/<codigo>).
-- O link longo do R2 fica escondido: a página /v pede à função abrir-video,
-- que confere aqui se o código ainda vale e devolve o vídeo.
-- Só as funções (service role) leem e escrevem: sem políticas de RLS.
create table if not exists public.video_links (
  codigo text primary key,
  chave text not null,
  user_id uuid references auth.users (id) on delete cascade,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);

create index if not exists video_links_expira_em_idx on public.video_links (expira_em);

alter table public.video_links enable row level security;
