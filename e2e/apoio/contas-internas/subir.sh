#!/usr/bin/env bash
# Sobe, tudo local, o que os testes do painel precisam (contas internas e de
# teste fora das métricas, a amostra grátis da página de vendas e o mapa de uso):
#   1. um banco para cada teste de banco (teste-do-banco.sql, teste-da-amostra.sql
#      e teste-do-mapa.sql), que rodam aqui mesmo e têm de terminar com TUDO CERTO;
#   2. um banco com dados.sql e outro com dados-do-mapa.sql, cada um servido por
#      um PostgREST (a mesma API do Supabase), para o teste das telas do painel.
#
# Precisa de um Postgres local (psql, createdb e dropdb no PATH; PGHOST, PGPORT
# e PGUSER dizem onde ele está) e do programa postgrest (https://postgrest.org).
# Nada aqui fala com o banco de verdade.
#
# Depois, com o app rodando (bun run dev), em outro terminal:
#   E2E_POSTGREST=http://127.0.0.1:3111 E2E_POSTGREST_MAPA=http://127.0.0.1:3112 \
#     bunx playwright test e2e/contas-internas.spec.ts
set -euo pipefail
cd "$(dirname "$0")/../../.."

aqui=e2e/apoio/contas-internas
porta="${E2E_POSTGREST_PORTA:-3111}"
porta_mapa="${E2E_POSTGREST_PORTA_MAPA:-3112}"
segredo="${E2E_SEGREDO:-segredo-so-para-os-testes-locais-do-painel}"
migracoes=(
  supabase/migrations/20261227140000_landing_eventos.sql
  supabase/migrations/20261227150000_landing_contas_criadas.sql
  supabase/migrations/20261227160000_landing_funil_ate_a_conta.sql
  supabase/migrations/20261228220000_contas_internas_fora_das_metricas.sql
  supabase/migrations/20261229023000_landing_amostra_gratis.sql
  supabase/migrations/20261229113000_mapa_de_uso.sql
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

monta agp_teste_mapa
psql -q -v ON_ERROR_STOP=1 -d agp_teste_mapa -f "$aqui/teste-do-mapa.sql"

monta agp_teste_telas
psql -q -v ON_ERROR_STOP=1 -d agp_teste_telas -f "$aqui/dados.sql"

monta agp_teste_mapa_telas
psql -q -v ON_ERROR_STOP=1 -d agp_teste_mapa_telas -f "$aqui/dados-do-mapa.sql"

export PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$segredo"
export PGRST_SERVER_HOST=127.0.0.1
# serve <banco> <porta>: um PostgREST para aquele banco
serve() {
  PGRST_DB_URI="postgres://authenticator@${PGHOST:-127.0.0.1}:${PGPORT:-5432}/$1" \
    PGRST_SERVER_PORT="$2" "${POSTGREST:-postgrest}" &
}
serve agp_teste_telas "$porta"
serve agp_teste_mapa_telas "$porta_mapa"
trap 'kill $(jobs -p) 2>/dev/null' EXIT INT TERM
echo "PostgREST em http://127.0.0.1:$porta (telas do painel) e http://127.0.0.1:$porta_mapa (mapa de uso). Ctrl+C para parar."
wait
