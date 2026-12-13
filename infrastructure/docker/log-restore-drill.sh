#!/usr/bin/env bash
set -euo pipefail

# Starts only disposable services. Run from any directory in a checkout.
cd "$(dirname -- "$0")/../.."
source_container=
target_container=
cleanup() {
  if [[ -n "$source_container" ]]; then docker stop "$source_container" >/dev/null; fi
  if [[ -n "$target_container" ]]; then docker stop "$target_container" >/dev/null; fi
}
trap cleanup EXIT

start_db() {
  docker run -d --rm -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_PASSWORD="$1" postgres:17-bookworm
}

wait_for_postgres() {
  for attempt in $(seq 1 60); do
    if docker exec "$1" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then return; fi
    sleep 1
  done
  return 1
}

source_password=$(openssl rand -hex 24)
target_password=$(openssl rand -hex 24)
source_container=$(start_db "$source_password")
target_container=$(start_db "$target_password")
wait_for_postgres "$source_container"
wait_for_postgres "$target_container"

export DEVOPSAI_DRILL_SOURCE_CONTAINER="$source_container"
export DEVOPSAI_DRILL_TARGET_CONTAINER="$target_container"
export DEVOPSAI_DRILL_SOURCE_URL="postgresql://postgres:$source_password@$(docker port "$source_container" 5432)/postgres"
export DEVOPSAI_DRILL_TARGET_URL="postgresql://postgres:$target_password@$(docker port "$target_container" 5432)/postgres"
DATABASE_URL="$DEVOPSAI_DRILL_SOURCE_URL" pnpm --filter @devopsai/database exec prisma migrate deploy
node --test --test-isolation=none apps/worker/src/log-restore-drill.ts
