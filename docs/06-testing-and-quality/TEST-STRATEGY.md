# Test strategy

| Layer | Test implementation | Expected boundary |
| --- | --- | --- |
| Configuration | [Node config tests](../../packages/config/src/env.test.ts) | Defaults, validation and redacted values |
| API contract | [Health](../../apps/api/src/app.test.ts), [OAuth](../../apps/api/src/github-oauth.test.ts), [repositories](../../apps/api/src/repositories.test.ts) | In-process HTTP streams and mocked provider responses |
| Persistence | Opt-in cases in OAuth and repository suites | Real PostgreSQL atomicity, concurrency, tenant scoping and history |
| Python | [FastAPI tests](../../apps/ai-engine/tests/test_service.py) | Liveness response and settings validation |
| Stack | [CI workflow](../../.github/workflows/ci.yml) | Build, container health, migrations and host smoke probes |
| Live provider | Planned non-production OAuth and later webhook run | Actual gateway, provider policy, delivery and replay |

```sh
pnpm test
pnpm typecheck
node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts
```

Set `DEVOPSAI_OAUTH_TEST_DATABASE_URL` and `DEVOPSAI_REPOSITORY_TEST_DATABASE_URL` to a migrated disposable database before invoking tests if PostgreSQL coverage is required. Without them, those cases skip. See [database setup](../07-infrastructure-and-deployment/DATABASE-SETUP.md). Run Python tests in the [development environment](../07-infrastructure-and-deployment/DEVELOPMENT-ENVIRONMENT.md). Record outcomes in [test results](TEST-RESULTS.md).

## Full Phase 2 regression

Use a migrated disposable PostgreSQL and an isolated Redis database. Set all fixture URLs before running the workspace suite.

```sh
export DEVOPSAI_OAUTH_TEST_DATABASE_URL="$PHASE2_TEST_POSTGRES_URL"
export DEVOPSAI_REPOSITORY_TEST_DATABASE_URL="$PHASE2_TEST_POSTGRES_URL"
export DEVOPSAI_WEBHOOK_TEST_DATABASE_URL="$PHASE2_TEST_POSTGRES_URL"
export DEVOPSAI_QUEUE_TEST_DATABASE_URL="$PHASE2_TEST_POSTGRES_URL"
export DEVOPSAI_QUEUE_TEST_REDIS_URL="$PHASE2_TEST_REDIS_URL"
DATABASE_URL="$PHASE2_TEST_POSTGRES_URL" pnpm --filter @devopsai/database exec prisma migrate deploy
pnpm db:generate
pnpm test
pnpm typecheck
docker compose --env-file .env.example --profile app config --quiet
```

Set `PHASE2_TEST_POSTGRES_URL` and `PHASE2_TEST_REDIS_URL` to fixture endpoints beforehand. Give repeated integration runs separate Redis databases or fresh instances. BullMQ keeps a queue-wide stalled-check timer even after a process exits. Running without test URLs skips database-dependent tests. The CI definition runs the opt-in suite after smoke-stack migrations.
