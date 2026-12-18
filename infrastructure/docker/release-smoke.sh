#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d /tmp/buildsense-compose-smoke-XXXXXX)
project=buildsense-phase8-smoke-$$
cat > "$scratch/override.yaml" <<'YAML'
services:
  api:
    ports: !reset []
  dashboard:
    ports: !reset []
YAML
cat > "$scratch/fixture.env" <<'ENV'
POSTGRES_PASSWORD=fixture
DATABASE_URL=postgresql://devopsai:fixture@postgres:5432/devopsai
WORKFLOW_QUEUE_ENABLED=true
ENV
compose=(env -i PATH="$PATH" HOME="$HOME" docker compose -p "$project" --env-file .env.example --env-file "$scratch/fixture.env" -f compose.yaml -f "$scratch/override.yaml" --profile app)
cleanup() {
  "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$scratch"
}
trap cleanup EXIT
"${compose[@]}" config --quiet
"${compose[@]}" build
"${compose[@]}" up -d --wait --wait-timeout 90 postgres redis
"${compose[@]}" run --rm --no-deps api pnpm --filter @devopsai/database exec prisma migrate deploy
"${compose[@]}" up -d --wait --wait-timeout 180
"${compose[@]}" ps --format json | python3 -c 'import json,sys; data=sys.stdin.read(); rows=json.loads(data) if data.lstrip().startswith(chr(91)) else [json.loads(line) for line in data.splitlines()]; assert len(rows)==6, rows; print([(r["Service"],r["Health"]) for r in rows]); assert all(r["Health"]=="healthy" for r in rows)'
"${compose[@]}" exec -T api node -e 'fetch("http://127.0.0.1:4000/health").then(r=>{if(!r.ok)process.exit(1);console.log("API health",r.status)})'
"${compose[@]}" exec -T dashboard node -e 'Promise.all(["/","/investigation"].map(p=>fetch("http://127.0.0.1:3000"+p).then(r=>{if(!r.ok)process.exit(1);console.log(p,r.status)})))'
