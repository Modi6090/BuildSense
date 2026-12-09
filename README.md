# DevOpsAI

DevOpsAI is a GitHub Actions failure investigation platform. The engineering handbook tracks the current implementation, verification, and remaining work.

## Engineering documentation

Start with the [engineering handbook](docs/README.md), [current status](docs/08-project-memory/CURRENT-STATUS.md), or [Codex context restore guide](docs/08-project-memory/CONTEXT-RESTORE.md).

## Run with Docker Compose

Requires Docker Engine and Docker Compose. Create a local environment file by copying `.env.example` to `.env`, then run:

```sh
docker compose --profile app up --build --wait
curl --fail http://127.0.0.1:4000/health
```

Open the dashboard at http://127.0.0.1:3000. The FastAPI service and worker expose internal Docker health checks. Use `docker compose --profile app down` to stop the stack and retain the database and queue volumes.

## Develop on the host

Requires Node.js 24, pnpm 10, and Python 3.12. With Corepack installed, run `corepack enable` to use the pnpm version pinned in `package.json`. The Compose override publishes the PostgreSQL and Redis ports to loopback.

If either file is missing, copy `.env.example` to `.env` and `packages/database/.env.example` to `packages/database/.env`. In the package file, replace the placeholder with the URL-encoded value of `POSTGRES_PASSWORD` from the root file. Encode the password alone, for example `@` becomes `%40` and `%` becomes `%25`. Prisma loads the package file automatically. An exported `DATABASE_URL` takes precedence.

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml up --wait postgres redis
pnpm install --frozen-lockfile
pnpm run db:validate
pnpm run db:generate
pnpm --filter @devopsai/database exec prisma migrate deploy
pnpm run typecheck
pnpm test
pnpm run build
```

For a disposable local database, `pnpm db:push` can sync the schema without recording a migration. Use the migration command above for the normal workflow. See [database configuration](docs/DATABASE.md) for the Compose-network URL.

Run these commands in separate terminals:

```sh
pnpm --filter @devopsai/dashboard run dev --hostname 127.0.0.1
pnpm --filter @devopsai/api run start
REDIS_URL=redis://127.0.0.1:6379 pnpm --filter @devopsai/worker run start
```

From `apps/ai-engine`:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests
.venv/bin/python -m app
```

See [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), and [task checkpoint](TASK_STATE.md).

## Run Phase 2 event ingestion locally

Configure the [GitHub integration](docs/GITHUB_OAUTH.md), set a Compose-network `DATABASE_URL` in the root `.env`, and set `WORKFLOW_QUEUE_ENABLED=true`. Keep the host migration URL in the database workspace environment. Use the same Compose files for startup and health checks.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml up -d --wait postgres redis
pnpm --filter @devopsai/database exec prisma migrate deploy
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml --profile app up --build --wait
curl --fail http://127.0.0.1:4000/health
docker compose exec -T worker node -e "fetch('http://127.0.0.1:4001/health').then(r => { if (!r.ok) process.exit(1); return r.text() }).then(console.log)"
```

For a host-run worker, configure a loopback database URL and run `REDIS_URL=redis://127.0.0.1:6379 node --env-file=.env apps/worker/src/index.ts`. Keep the Compose and host-run application processes on separate ports if running both. See the [queue and worker guide](docs/01-architecture/QUEUE-AND-WORKER.md) and [QA report](docs/PHASE_2_QA_REPORT.md) for verification and known limits.
