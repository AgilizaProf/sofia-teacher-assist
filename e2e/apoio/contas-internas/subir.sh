#!/usr/bin/env bash
# Sobe, tudo local, o que os testes do painel precisam (contas internas e de
# teste fora das métricas, e a amostra grátis da página de vendas):
#   1. um banco para teste-do-banco.sql e outro para teste-da-amostra.sql, que
#      rodam aqui mesmo e têm de terminar com TUDO CERTO;
#   2. um banco com dados.sql, servido pelo PostgREST (a mesma API do Supabase),
#      para o teste das telas do painel.
#
# Precisa de um Postgres local (psql, createdb e dropdb no PATH; PGHOST, PGPORT
# e PGUSER dizem onde ele está) e do programa postgrest (https://postgrest.org).
# Nada aqui fala com o banco de verdade.
#
# Depois, com o app rodando (bun run dev), em outro terminal:
#   E2E_POSTGREST=http://127.0.0.1:3111 bunx playwright test e2e/contas-internas.spec.ts
set -euo pipefail
cd "$(dirname "$0")/../../.."

aqui=e2e/apoio/contas-internas
porta="${E2E_POSTGREST_PORTA:-3111}"
segredo="${E2E_SEGREDO:-segredo-so-para-os-testes-locais-do-painel}"
migracoes=(
  supabase/migrations/20261227140000_landing_eventos.sql
  supabase/migrations/20261227150000_landing_contas_criadas.sql
  supabase/migrations/20261227160000_landing_funil_ate_a_conta.sql
  supabase/migrations/20261228220000_contas_internas_fora_das_metricas.sql
  supabase/migrations/20261229023000_landing_amostra_gratis.sql
)
export PGOPTIONS="-c client_min_messages=warning"

# monta <banco>: recria o banco com a base e as migrações
monta() {
  dropdb --if-exists "$1"
  createdb "$1"
  psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$aqui/banco.sql"
  for m in "${migracoes[@]}"; do psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$m"; done
}

monta agp_teste_banco
psql -q -v ON_ERROR_STOP=1 -d agp_teste_banco -f "$aqui/teste-do-banco.sql"

monta agp_teste_amostra
psql -q -v ON_ERROR_STOP=1 -d agp_teste_amostra -f "$aqui/teste-da-amostra.sql"

monta agp_teste_telas
psql -q -v ON_ERROR_STOP=1 -d agp_teste_telas -f "$aqui/dados.sql"

export PGRST_DB_URI="postgres://authenticator@${PGHOST:-127.0.0.1}:${PGPORT:-5432}/agp_teste_telas"
export PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$segredo"
export PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$porta"
echo "PostgREST em http://127.0.0.1:$porta (Ctrl+C para parar)"
exec "${POSTGREST:-postgrest}"
