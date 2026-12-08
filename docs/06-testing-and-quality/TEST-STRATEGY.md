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
