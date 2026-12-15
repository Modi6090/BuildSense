# Phase 5 QA — Intelligent Failure Insights & Analytics

**Scope.** Working tree based on `66a653b`, disposable PostgreSQL 17 and Redis 7, synthetic webhook, OAuth and analysis fixtures. The [readiness report](PHASE_5_READINESS.md) records the separate preimplementation run.

| Check | Result | Evidence |
| --- | --- | --- |
| Phase 3 and 4 gate | PASS | 61 Node tests with zero failures and zero skips before implementation, including discovery, encrypted log collection, analysis and retention. |
| Combined Node suite | PASS | 64 passed, zero failed, zero skipped. Includes three Phase 5 unit and HTTP tests. |
| Authorization and tenant isolation | PASS | Existing Clerk resolver enforces admin role. All six analytics endpoints rejected unauthenticated and foreign-repository access. Also verified cross-site gateway refusal, disconnected repository and invalid filter rejection, same-tenant success, no-store and omission of protected fixture fields. |
| Analytics and empty data | PASS | Verified attempt and rerun identity, stable daily buckets, success denominators, duration exclusions and P95, zero-filled days, null rates, latest version and current digest selection, overlap across categories and deduplication across jobs. |
| Database | PASS | Prisma validation, all 12 migrations on a fresh database and zero reported Prisma drift. PostgreSQL used the concurrent expression index in the seeded date predicate explain plan. |
| Populated 11-to-12 migration upgrade | PASS | 192,000 attempts on PostgreSQL 17. Six table fingerprints and five pipeline result sets matched. The new index was ready and valid, and the 7-day organization query used it. [M1 report](../03-milestone-reports/P05-M01-ANALYTICS-DATABASE.md) |
| Performance fixture | PASS | One seven-day HTTP overview request returned in 115 ms with 12,000 additional historical attempts on the test host. This is a scoped smoke measurement. |
| M2 pipeline statistics HTTP regression | PASS | Five tests, no skips, on disposable PostgreSQL 17. Verified outcome buckets, date attribution, duration sample coverage, empty ranges and tenant scope. [M2 report](../03-milestone-reports/P05-M02-PIPELINE-STATISTICS.md) |
| M3 failure trends HTTP regression | PASS | Six tests on disposable PostgreSQL 17, no skips. Daily failures matched pipeline totals and analysis coverage reflected current retained results. [M3 report](../03-milestone-reports/P05-M03-FAILURE-TRENDS.md) |
| M4 recurring-failure HTTP regression | PASS | Seven tests on disposable PostgreSQL 17, no skips. Verified deduplication, secondary codes, tenant and repository scope, and retained versions and digests. [M4 report](../03-milestone-reports/P05-M04-RECURRING-FAILURES.md) |
| M5 repository-health HTTP regression | PASS | Eight tests on disposable PostgreSQL 17, no skips. Verified scoring, recent-window and workflow components, incomplete analysis coverage and empty states. [M5 report](../03-milestone-reports/P05-M05-REPOSITORY-HEALTH.md) |
| Type check | PASS | Workspace and dashboard `pnpm run typecheck` completed. |
| Next.js production build | PASS | `NEXT_TELEMETRY_DISABLED=1 pnpm build` compiled, type-checked and generated production routes. |
| Dashboard Docker build | PASS | Buildx built the dashboard stage with the shared response types. The output was build cache only. |
| Analytics browser checks | PASS | Headless Chrome at 390 px through the Next.js rewrite against a fixture API. Verified charts, health, 403 retry, dates and repository filters, empty data and escaped diagnosis text. Earlier workflow history also passed lazy loading, pagination and log metadata checks. |
| M6 dashboard browser regression | PASS | Headless Chrome at 1440, 390 and 320 px. Verified chart layout and keyboard access, insight rendering, health, filter errors and recovery, and empty data against an isolated API fixture. [M6 report](../03-milestone-reports/P05-M06-ANALYTICS-DASHBOARD.md) |
| FastAPI smoke | PASS | Two tests passed in a temporary virtual environment after the sandboxed client timed out. |
| M7–M8 final verification | PASS | Full Node regression 70/70, Python 2/2, comparison browser checks, typecheck, Next.js and Docker builds, and Compose validation. [M8 report](../03-milestone-reports/P05-M08-INTEGRATION-AND-QA.md) |
| Retained live GitHub replay | PASS | Three retained GitHub attempts matched staging totals, with one success and two failures. Both failed-job logs were collected and analyzed. The prior period was empty and unauthorized and cross-tenant requests returned 403 and 404. |
| Hosted Clerk, app OAuth and target-host load | BLOCKED | Hosted acceptance remains open. See the M8 isolated live replay result. |

## Reproduction

Run the Node suite with disposable fixture URLs for the four database test groups and the queue Redis URL, as recorded in the [CI workflow](../../.github/workflows/ci.yml). Use the repository directory for these checks.

```bash
pnpm db:validate
pnpm --filter @devopsai/database exec prisma migrate deploy
pnpm --filter @devopsai/database exec prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts apps/worker/src/*.test.ts
pnpm run typecheck
NEXT_TELEMETRY_DISABLED=1 pnpm build
docker compose --profile app config --quiet
docker buildx build --target dashboard --output type=cacheonly -f infrastructure/docker/node.Dockerfile .
```

The first scratch browser run lacked the workspace's root TypeScript dependencies and timed out during Next.js dependency installation. The retry linked the local workspace dependencies and passed. The temporary browser fixture bypasses the Clerk widget and exercises the Next.js proxy and application components against an isolated API fixture.
