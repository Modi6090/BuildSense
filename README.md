# DevOpsAI

DevOpsAI is a GitHub Actions failure investigation platform. Phase 1 establishes its service boundaries and local development stack.

## Run with Docker Compose

Requires Docker Engine and Docker Compose. Create a local environment file by copying `.env.example` to `.env`, then run:

```sh
docker compose --profile app up --build --wait
curl --fail http://127.0.0.1:4000/health
```

Open the dashboard at http://127.0.0.1:3000. The FastAPI service and worker expose internal Docker health checks. Use `docker compose --profile app down` to stop the stack and retain the database and queue volumes.

## Develop on the host

Requires Node.js 24 and Python 3.12. The Compose override publishes the PostgreSQL and Redis ports to loopback.

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml up --wait postgres redis
npm install
export DATABASE_URL=postgresql://devopsai:devopsai-local@127.0.0.1:5432/devopsai
npm run db:validate
npm run db:generate
npm exec -w @devopsai/database -- prisma migrate deploy
npm run typecheck
npm test
npm run build
```

Use the PostgreSQL password from your local environment file in `DATABASE_URL` and URL-encode it if needed. Run these commands in separate terminals:

```sh
npm run dev -w @devopsai/dashboard -- --hostname 127.0.0.1
npm run start -w @devopsai/api
REDIS_URL=redis://127.0.0.1:6379 npm run start -w @devopsai/worker
```

From `apps/ai-engine`:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests
.venv/bin/python -m app
```

See [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), and [task checkpoint](TASK_STATE.md).
