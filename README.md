# DevOpsAI

DevOpsAI is a GitHub Actions failure investigation platform in development. The current implementation connects GitHub accounts and repositories, records workflow runs from signed webhooks, and processes those events through a durable queue. [Phase 3](docs/phases/PHASE_3.md) adds opt-in Actions monitoring, job history and encrypted log excerpts. [Phase 4](docs/phases/PHASE_4.md) adds opt-in failure analysis with local model providers and tenant-scoped results.

## What works today

- **GitHub account connection.** The Express API uses OAuth with PKCE, one-time browser-bound state, and encrypted access tokens. Clerk or a trusted membership-aware gateway authorizes organization access.
- **Repository management.** Authorized callers can list accessible repositories, connect them, and disconnect or reconnect them while preserving workflow history.
- **Managed webhooks.** [Set a stable HTTPS origin](docs/GITHUB_OAUTH.md#automatic-setup) to provision, verify, retry and remove repository hooks from the dashboard.
- **Workflow ingestion.** The API verifies webhook signatures and stores each GitHub delivery and its workflow run attempt in PostgreSQL. Duplicate delivery IDs reuse the existing receipt.
- **Durable processing.** The worker dispatches persisted receipts to BullMQ on Redis and records processing outcomes. It supports retries, recovery after interruptions, and graceful shutdown.
- **Failure analysis.** Opt-in collection and analysis retain encrypted job excerpts, redacted evidence, current-digest diagnosis versions and advisory remediation.
- **Pipeline analytics.** [Phase 5](docs/phases/PHASE_5.md) provides pipeline outcomes, failure trends, recurrence, repository health and prior-period comparison.
- **Recurring failure investigation.** [Phase 8](docs/phases/PHASE_8.md) links recurring signatures to affected workflow attempts, matching jobs, retained diagnosis and redacted evidence, with filters and pagination. See the [QA handoff](docs/phases/PHASE_8_QA_REPORT.md) for local verification and outstanding hosted acceptance.

Phase 2 has passed local verification with mocked GitHub responses, signed fixtures, PostgreSQL, and Redis. Live signed delivery and redelivery passed. [Monitoring activation](docs/phases/PHASE_3.md#activation) requires a migration, an independent storage key and an account authorized to read job logs. The connected OAuth app passed live staging acceptance against a failed Actions job. See the [Phase 2 QA report](docs/PHASE_2_QA_REPORT.md#current-phase-2-verification).

## Repository layout

| Path | Role |
| --- | --- |
| [apps/dashboard](apps/dashboard) | Next.js dashboard shell |
| [apps/api](apps/api) | Express API for OAuth, repository management, and webhook ingestion |
| [apps/worker](apps/worker) | BullMQ dispatch and workflow processing |
| [apps/ai-engine](apps/ai-engine) | FastAPI service scaffold with health checks |
| [packages](packages) | Prisma schema and migrations, shared types, and environment validation |
| [infrastructure/docker](infrastructure/docker) | Docker builds and host-development Compose override |

## Quick start with Docker Compose

Requires Docker Engine and Docker Compose. If `.env` is missing, copy `.env.example` to `.env`. The default settings start the dashboard, API, worker, AI engine, PostgreSQL 17, and Redis 7 with GitHub integration and workflow processing disabled.

```sh
docker compose --profile app up -d --build --wait
curl --fail http://127.0.0.1:4000/health
```

Open the dashboard at <http://127.0.0.1:3000>. The worker and AI engine have internal Compose health checks. Use `docker compose --profile app down` to stop the stack while retaining its named volumes. See the [Docker guide](docs/07-infrastructure-and-deployment/DOCKER-GUIDE.md) for troubleshooting.

## Develop on the host

Use Node.js 24, pnpm 10.34.9, and Python 3.12 for the AI engine. If Corepack is installed, run `corepack enable` to use the pnpm version pinned in [package.json](package.json).

If missing, copy `.env.example` to `.env` and `packages/database/.env.example` to `packages/database/.env`. In the database workspace file, replace the password placeholder with the URL-encoded value of `POSTGRES_PASSWORD` from the root file. Encode the password alone. Prisma loads the database workspace file automatically, and an exported `DATABASE_URL` takes precedence.

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml up -d --wait postgres redis
pnpm install --frozen-lockfile
pnpm db:validate
pnpm db:generate
pnpm --filter @devopsai/database exec prisma migrate deploy
```

The Compose override publishes PostgreSQL and Redis on loopback. Use migrations for the normal workflow and reserve `pnpm db:push` for disposable local development databases. See the [database guide](docs/DATABASE.md).

Run each Node.js service in a separate terminal from the repository root.

```sh
pnpm --filter @devopsai/dashboard run dev --hostname 127.0.0.1
pnpm --filter @devopsai/api run start
REDIS_URL=redis://127.0.0.1:6379 pnpm --filter @devopsai/worker run start
```

From `apps/ai-engine`, create the Python environment, run the tests, and start the service.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests
.venv/bin/python -m app
```

## Enable GitHub integration and workflow processing

To enable dashboard sign-in, follow the [Clerk setup](docs/GITHUB_OAUTH.md#use-clerk-for-devopsai-sign-in) and link a Clerk organization to a DevOpsAI tenant. Use the dashboard origin for the GitHub OAuth callback in Clerk mode.

Use the [GitHub setup guide](docs/GITHUB_OAUTH.md) to configure the non-production OAuth App and trusted gateway. Set the OAuth credentials, gateway and encryption keys, and webhook master key in the API environment. Create or select the organization used by the gateway and connect an authorized repository through the [API](docs/API.md).

For Compose, set `DATABASE_URL` in the root `.env` with the host `postgres:5432` and set `WORKFLOW_QUEUE_ENABLED=true`. Keep the host migration URL in `packages/database/.env` pointed at loopback. Apply the migrations using the host setup above, then start the full stack with the same override.

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml --profile app up -d --build --wait
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml --profile app ps
curl --fail http://127.0.0.1:4000/health
```

Configure the [repository webhook](docs/GITHUB_OAUTH.md#configure-a-repository-webhook) to send GitHub `workflow_run` events to the public HTTPS endpoint. The API stores the signed delivery and workflow run snapshot before the worker queues it. Redelivering the same delivery ID should leave one receipt and one logical job. See the [queue and worker guide](docs/01-architecture/QUEUE-AND-WORKER.md).

For host-run integration, load the API and worker settings with Node's `--env-file` flag and use loopback PostgreSQL and Redis URLs. Use separate ports when running host and Compose applications concurrently.

## Verification

Run the isolated PostgreSQL and Redis regression with `bash infrastructure/docker/verify-local.sh full` from the repository root. Use `bash infrastructure/docker/release-smoke.sh` for a disposable six-service Compose health check. Run `node apps/dashboard/tests/investigation-browser.mjs` with Chrome installed for the local browser regression.

```sh
pnpm typecheck
pnpm test
pnpm build
```

The default Node test run skips integration cases whose PostgreSQL or Redis fixture URLs are unset. The [CI workflow](.github/workflows/ci.yml) shows how to run these cases with a disposable migrated PostgreSQL database and Redis.

## Documentation

- [Engineering handbook](docs/README.md)
- [Architecture](docs/ARCHITECTURE.md) and [Phase 2 report](docs/02-development-phases/PHASE-02-GITHUB-INTEGRATION.md)
- [Current status](docs/08-project-memory/CURRENT-STATUS.md), [known issues](docs/06-testing-and-quality/KNOWN-ISSUES.md), and [roadmap](docs/ROADMAP.md)
- [Task checkpoint](TASK_STATE.md) and [Codex context restore guide](docs/08-project-memory/CONTEXT-RESTORE.md)
