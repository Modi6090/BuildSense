#!/usr/bin/env bash
set -euo pipefail
tag="buildsense-phase8-qa-$$"
pg="$tag-pg"
redis="$tag-redis"
cleanup() {
  docker rm -f "$pg" "$redis" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker run -d --rm --name "$pg" -e POSTGRES_USER=fixture -e POSTGRES_PASSWORD=fixture -e POSTGRES_DB=fixture -p 127.0.0.1::5432 postgres:17-bookworm >/dev/null
docker run -d --rm --name "$redis" -p 127.0.0.1::6379 redis:7-bookworm >/dev/null
for i in $(seq 1 60); do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U fixture -d fixture >/dev/null && docker exec "$redis" redis-cli ping | grep -q PONG; then break; fi
  sleep 1
done
pgport=$(docker port "$pg" 5432/tcp | cut -d: -f2)
redisport=$(docker port "$redis" 6379/tcp | cut -d: -f2)
export DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:$pgport/fixture"
export DEVOPSAI_OAUTH_TEST_DATABASE_URL="$DATABASE_URL"
export DEVOPSAI_REPOSITORY_TEST_DATABASE_URL="$DATABASE_URL"
export DEVOPSAI_WEBHOOK_TEST_DATABASE_URL="$DATABASE_URL"
export DEVOPSAI_QUEUE_TEST_DATABASE_URL="$DATABASE_URL"
export DEVOPSAI_QUEUE_TEST_REDIS_URL="redis://127.0.0.1:$redisport"
pnpm db:validate
pnpm db:generate
pnpm --filter @devopsai/database exec prisma migrate deploy
pnpm --filter @devopsai/database exec prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
if [[ "${1:-full}" == focused ]]; then
  node --test --test-isolation=none apps/api/src/analytics.test.ts apps/api/src/monitoring.test.ts
else
  node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts apps/worker/src/*.test.ts
fi
