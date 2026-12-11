#!/usr/bin/env bash
# Reconstrói o schema num Postgres vazio com o stub do Supabase, na ordem única de aplicação:
#   1) supabase/migrations/*.sql
#   2) base da fábrica (crm_products, factory_*), que só existe como script manual em scripts/producao
#      (ver "Lacuna conhecida" em docs/migracoes.md); é idempotente (IF NOT EXISTS)
#   3) drizzle/migrations/*.sql (CRM, fábrica, iFood, estoque...)
# Falha na primeira migração que der erro. Uso: replay-migrations.sh [psql args], ex.: -h localhost -U postgres
# O banco alvo vem de PGDATABASE (padrão: replay) e é recriado a cada execução.
set -euo pipefail
cd "$(dirname "$0")/../.."
db="${PGDATABASE:-replay}"
run() { psql "$@" -d "$db" -q -v ON_ERROR_STOP=1 -f "$FILE" >/dev/null; }
psql "$@" -d postgres -qc "drop database if exists \"$db\"" -c "create database \"$db\""
FILE=scripts/testes-sql/stubs-supabase.sql run "$@"
for FILE in $(ls supabase/migrations/*.sql | sort); do
  echo "aplicando $FILE"
  run "$@"
done
FILE=scripts/producao/14-crm-fabrica/14d-fabrica-base.sql
echo "aplicando $FILE (base da fábrica)"
run "$@"
for FILE in $(ls drizzle/migrations/*.sql | sort); do
  echo "aplicando $FILE"
  run "$@"
done
echo "OK: $(ls supabase/migrations/*.sql | wc -l) migrações supabase + $(ls drizzle/migrations/*.sql | wc -l) drizzle aplicadas em banco vazio"
