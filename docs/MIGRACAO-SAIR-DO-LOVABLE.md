# Sair do Lovable: o que este código já suporta

Tudo aqui é **desligado por padrão**. Enquanto nada for configurado, o app
continua exatamente como hoje.

O app fica na **Cloudflare** (worker `agilizaprof`), que já o monta e publica
a cada mudança no GitHub.

## Como cada parte é ligada

| Parte | Como liga | Onde |
|---|---|---|
| Build sem nenhum pacote do Lovable | `BUILD_SEM_LOVABLE=1` no build. Gera a mesma saída (`.output`, cloudflare-module) | Variáveis de build do worker na Cloudflare |
| IA direto no Google (sem o gateway do Lovable) | `AI_PROVIDER=google` + `GOOGLE_API_KEY` | Secrets do worker (chat da Sofia) e segredos das funções no Supabase |
| Login Google/Apple direto pelo Supabase | `VITE_OAUTH_DIRECT=true` no build + provedores ligados no Supabase novo | Variáveis de build do worker |

`avaliar-alfabetizacao`, `processar-curriculo`, `processar-calendario` e as
sugestões da Sofia já usam o Google direto quando `GOOGLE_API_KEY` existe.

## Na virada (Cloudflare)

- Build: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`
  apontando para o Supabase novo, `VITE_OAUTH_DIRECT=true`, `BUILD_SEM_LOVABLE=1`.
  Também `VITE_GOOGLE_CLIENT_ID` (ID público do cliente OAuth do Google): liga o botão oficial
  do Google na própria página, para a tela do Google não mostrar o endereço do Supabase.
  A origem `https://agilizaprof.app.br` já está autorizada no cliente do Google Cloud.
- `wrangler.jsonc`: trocar `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e os `VITE_*` para o projeto novo.
- Secrets do worker: `SUPABASE_SERVICE_ROLE_KEY` (do projeto novo), `AI_PROVIDER=google`,
  `GOOGLE_API_KEY`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `AI_MONTHLY_LIMIT_BRL`,
  `CREDITS_PER_BRL`, `USD_BRL_RATE`.

## Segredos das funções no Supabase novo

`AI_PROVIDER=google`, `GOOGLE_API_KEY`, `AI_MONTHLY_LIMIT_BRL`, `CREDITS_PER_BRL`, `USD_BRL_RATE`.
`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` o Supabase já fornece.

## Login social no Supabase novo

- Authentication → URL Configuration: Site URL `https://agilizaprof.app.br`, e
  `https://agilizaprof.app.br/auth/callback` (mais o endereço de teste) em Redirect URLs.
- Authentication → Providers → Google: Client ID e Secret criados no Google Cloud,
  com o callback `https://<projeto>.supabase.co/auth/v1/callback`.
- Apple: só se for mantido o login com Apple (exige conta Apple Developer).

## Versão de teste (dezembro de 2026)

- O ramo `claude/project-thread-lls3io` monta o app sem Lovable e usa o
  Supabase novo (`gjftrodlmttuyvqnftou`). Quem liga isso é o `vite.config.ts`,
  pela variável `WORKERS_CI_BRANCH` que a Cloudflare define no build.
- Endereço: https://claude-project-thread-lls3io-agilizaprof.pedrojr-ferreiraa.workers.dev
- Chaves só das versões de teste (Cloudflare, Settings, Runtime variables,
  aba "Previews Base"): `SUPABASE_SERVICE_ROLE_KEY` e `GOOGLE_API_KEY`.
- O ramo `main` e o site oficial continuam no Lovable até a troca.
- Banco copiado do Lovable em 08/12/2026 pelo fluxo
  `.github/workflows/migracao-banco.yml` (contagem por tabela bateu).

## Onde paramos (08/12/2026, à noite)

Feito: banco copiado e conferido, 18 funções publicadas, 2 tarefas agendadas,
permissões iguais às do Lovable, versão de teste no ar com as duas chaves.

Falta para a troca:
1. E-mails de senha: o Supabase novo não tem SMTP próprio (configurar Resend
   ou parecido em Authentication, Emails, SMTP Settings).
2. Pedro testar a versão de teste (login Google, Sofia, gerar atividade).
3. Chaves do Mercado Pago na Cloudflare (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`).
4. Copiar os PDFs dos buckets `documentos-professor` e `cadernos`.
5. No dia da troca: manutenção, nova exportação do Lovable (uma a cada 24h),
   restaurar de novo, pôr as chaves em Production, apontar o domínio.

Depois da troca: apagar o backup no Lovable e os segredos
`LOVABLE_BACKUP_URL` e `RESTORE_DB_PASSWORD` do GitHub, remover o fluxo
`migracao-banco.yml`, tirar os endereços do Lovable e de teste da lista de
Redirect URLs do Supabase.

6. Custo da IA (aviso do PR 49, tabela de créditos com teto de R$ 4,50 por
   assinante por mês): nas chamadas diretas ao Google (`sofia-router.ts`,
   `gerar-atividade`, chat), desligar o raciocínio do modelo
   (`thinkingBudget: 0` ou equivalente), senão o custo pode passar do teto.
   O chat passou a usar `gemini-2.5-flash-lite` por padrão. Conferir as 18
   funções já publicadas no Supabase novo antes da troca.

## Conferência de 13/12/2026

O que foi olhado e como estava:

- Site no ar: `agilizaprof.app.br` tem o DNS na Cloudflare, mas o endereço
  ainda aponta para o Lovable (185.158.133.1). O projeto no Lovable segue
  publicado. O domínio `.app.br` não tem registro de e-mail (sem MX e sem SPF).
- Supabase novo: 95 contas, 54 migrações registradas e a estrutura das
  migrações de novembro conferida (tabelas, gatilho, índices e regras do
  bucket `cadernos` presentes). 2 tarefas agendadas rodando sem falha.
  As 18 funções são de 09/12, anteriores ao PR 49 (tabela de créditos).
  Nenhum uso de IA na versão de teste ainda.
- Código: `main` foi juntado a este ramo em 13/12 (sem conflito, tipos ok).
  Falta republicar as funções no Supabase novo depois do ajuste do item 6.
- Locaweb: plano "Hospedagem Compartilhada I Linux" ativo para
  `agilizaprof.com.br` (outro domínio). O DNS do `.com.br` fica na Locaweb,
  com e-mail (MX e SPF) da Locaweb, e o site do `.com.br` aponta para a
  Vercel. Não há caixa de e-mail criada. Dá para criar uma caixa (por
  exemplo `nao-responda@agilizaprof.com.br`) e usar o SMTP da Locaweb no
  Supabase novo, sem contratar Resend (item 1).
- Cloudflare: a sessão no Chrome estava deslogada neste dia, então as chaves
  de Production e o domínio do worker não foram reconferidos.

Ainda em 13/12: funções republicadas no Supabase novo com o raciocínio do
modelo desligado (fluxo `publicar-funcoes-novo.yml`, disparado ao mudar
`.github/migracao/publicar.txt`). Caixa `contato@agilizaprof.com.br` criada
na Locaweb e SMTP próprio ligado no Supabase novo (servidor
`email-ssl.com.br`, porta 465). Falta provar o envio com um "esqueci minha
senha" na versão de teste. Cloudflare reconferida: sem domínio próprio e sem
chaves secretas em Production, como esperado antes da troca.

## Decisões de 14/12/2026

- PDFs dos professores (bucket `documentos-professor`: 4 currículos, 14 MB,
  mais calendários): Pedro decidiu NÃO copiar. Os dados já lidos ficam no
  banco; quem precisar reenvia o arquivo. Depois da troca, a tela do
  currículo e a da agenda podem mostrar que não há arquivo enviado.
- Bucket `cadernos`: nada foi enviado ainda; Pedro envia direto no sistema
  novo depois da troca (Admin, Cadernos).
- Cloudflare, Production: formulário preparado para as 4 chaves secretas
  (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`,
  `GOOGLE_API_KEY`); Pedro cola os valores.
- Cloudflare, Production (14/12): salvos como secretos `MP_ACCESS_TOKEN`,
  `SUPABASE_SERVICE_ROLE_KEY` e `GOOGLE_API_KEY`. `MP_WEBHOOK_SECRET` ficou
  de fora: o Mercado Pago não tem Webhook configurado (as 95 assinaturas são
  `admin_grant`). Configurar o Webhook depois da troca, antes de vender.
- A chave service_role usada é a "legacy"; o Supabase avisa que as legacy
  acabam no início de 2027. Trocar pelas chaves novas depois da troca.
- Cadernos (14/12): Pedro enviou os 142 PDFs pelo Admin para o bucket
  `cadernos` do Supabase novo (562.866.677 bytes). Nomes e tamanhos conferidos
  um a um contra `catalogo.json`; em 6 PDFs de amostra, 109 fichas com título
  e código BNCC na página indicada. Não precisa reenviar na troca. Lembrete:
  professores só abrem a partir de 13/03/2027 (regra do bucket e do app).

### Cadernos: abrir só a ficha (14/12/2026)

- O botão de cada ficha chama a função `abrir-ficha`, que recorta as páginas na hora e devolve um PDF só com a ficha. Testado no Supabase novo: caderno de 12,7 MB vira ficha de 1,4 MB em 2 a 4 segundos.
- Guardar as fichas já separadas ocuparia cerca de 900 MB (60% a mais que os 563 MB dos cadernos), o que não cabe no plano gratuito. Rever quando passar para o plano pago.
- O botão "Abrir PDF" do caderno inteiro continua igual (link temporário do Storage). Se o Pedro quiser que a professora só consiga fichas, falta trocar a regra de leitura do bucket para só admin.
- Quando o catálogo mudar: `node scripts/gerar-indice-fichas.mjs` e publicar as funções de novo.
