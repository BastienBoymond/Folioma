#!/bin/sh
# Runs once, on the first start of an empty database volume: creates the restricted
# application role the migrations grant to, then applies them in order.
set -eu

run_psql() {
  psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"
}

run_psql -c "CREATE ROLE folioma_app NOLOGIN" -c "GRANT USAGE ON SCHEMA public TO folioma_app"
while IFS= read -r migration; do
  if [ -n "$migration" ]; then
    echo "Folioma: $migration"
    run_psql -f "/folioma/$migration"
  fi
done < /folioma/migrations.txt
