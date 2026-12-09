# SES-006 — Webhooks, durable dispatch and Phase 2 acceptance

| Record | Value |
| --- | --- |
| Date | 2026-12-09 |
| Phase | 02 |
| Milestones | P02-M04, P02-M05, P02-M06 |
| Git branch | `feature/phase-2-github-integration` |

## Objective

Complete verified GitHub workflow ingestion, durable dispatch and Phase 2 QA.

## Work completed

Added repository-scoped signature verification, transactional receipt and run projection, PostgreSQL-backed leased dispatch, and a BullMQ consumer with retry and durable outcomes. Added integration tests and a CI fixture step. Patched Next.js and Zod in response to verified dependency advisories.

## Files created or modified

See the inventory below. Major entry points are the [webhook router](../../../apps/api/src/github-webhook.ts), [workflow projection](../../../packages/database/src/workflow-run.ts), [queue processing](../../../apps/worker/src/workflow-queue.ts), and [CI workflow](../../../.github/workflows/ci.yml).

## Commands executed

Used the isolated QA harness at `/tmp/devopsai-phase2-qa.sh`, `pnpm test`, direct Node test execution, `pnpm typecheck`, `pnpm db:generate`, `pnpm db:validate`, Prisma migration deployment and drift comparison, Python unittest discovery, Compose configuration checks, and a production npm audit. The [test strategy](../../06-testing-and-quality/TEST-STRATEGY.md#full-phase-2-regression) lists repeatable commands.

## Errors encountered and solutions

Docker access and Python test sockets required an approved runtime. Registry DNS required approved package installation and audit requests. Awaiting Redis readiness fixed the initial fixture ping race. Separate Redis databases fixed the [repeated stalled-check timing failure](../bugs/BUG-012-BULLMQ-QA-TIMER.md). Updated direct dependencies to address the [audit findings](../bugs/BUG-013-NODE-DEPENDENCY-ADVISORIES.md).

## Testing

See the [Phase 2 QA matrix](../../PHASE_2_QA_REPORT.md#current-phase-2-verification) for local runs, failure-injection boundaries, migrations, Python and the audit.

## Git activity

Worked over `7051930` with no new commit or remote push. Verified `main` remained at `0ba1488`.

## Pending tasks and resume

Set up the designated non-production OAuth app, gateway, repository, and public webhook route. Run actual workflow delivery and redelivery, record counts and outcomes, and review the remaining dependency findings before Phase 3.

## File inventory

### Created

- `apps/api/src/github-webhook.test.ts`
- `apps/api/src/github-webhook.ts`
- `apps/worker/src/workflow-queue.test.ts`
- `apps/worker/src/workflow-queue.ts`
- `docs/01-architecture/QUEUE-AND-WORKER.md`
- `docs/01-architecture/WEBHOOK-ARCHITECTURE.md`
- `docs/03-milestone-reports/P02-M04-WEBHOOK-INGESTION.md`
- `docs/03-milestone-reports/P02-M05-DURABLE-DISPATCH.md`
- `docs/03-milestone-reports/P02-M06-PHASE-ACCEPTANCE.md`
- `docs/04-engineering-journal/bugs/BUG-012-BULLMQ-QA-TIMER.md`
- `docs/04-engineering-journal/bugs/BUG-013-NODE-DEPENDENCY-ADVISORIES.md`
- `docs/04-engineering-journal/sessions/SES-006-PHASE-2-ACCEPTANCE.md`
- `docs/05-technical-decisions/ADR-008-GITHUB-INGESTION-OUTBOX.md`
- `packages/database/prisma/migrations/20261208000300_workflow_event_metadata/migration.sql`
- `packages/database/prisma/migrations/20261208000400_webhook_outbox/migration.sql`
- `packages/database/src/workflow-run.ts`

### Modified

- `.env.example`
- `.github/workflows/ci.yml`
- `README.md`
- `TASK_STATE.md`
- `apps/api/src/app.ts`
- `apps/api/src/github-repository-client.ts`
- `apps/api/src/repositories.ts`
- `apps/api/src/server.ts`
- `apps/dashboard/package.json`
- `apps/worker/package.json`
- `apps/worker/src/index.ts`
- `compose.yaml`
- `docs/00-project-foundation/PRODUCT-REQUIREMENTS.md`
- `docs/00-project-foundation/PROJECT-OVERVIEW.md`
- `docs/00-project-foundation/PROJECT-SCOPE.md`
- `docs/01-architecture/ARCHITECTURE-DIAGRAMS.md`
- `docs/01-architecture/BACKEND-ARCHITECTURE.md`
- `docs/01-architecture/SYSTEM-ARCHITECTURE.md`
- `docs/02-development-phases/PHASE-02-GITHUB-INTEGRATION.md`
- `docs/02-development-phases/PHASE-INDEX.md`
- `docs/03-milestone-reports/MILESTONE-INDEX.md`
- `docs/04-engineering-journal/BUGS-AND-FIXES.md`
- `docs/04-engineering-journal/DEVELOPMENT-LOG.md`
- `docs/05-technical-decisions/ADR-INDEX.md`
- `docs/06-testing-and-quality/KNOWN-ISSUES.md`
- `docs/06-testing-and-quality/TEST-RESULTS.md`
- `docs/06-testing-and-quality/TEST-STRATEGY.md`
- `docs/07-infrastructure-and-deployment/ENVIRONMENT-CONFIGURATION.md`
- `docs/08-project-memory/ACTIVE-TASKS.md`
- `docs/08-project-memory/CURRENT-STATUS.md`
- `docs/08-project-memory/NEXT-STEPS.md`
- `docs/08-project-memory/PROJECT-TIMELINE.md`
- `docs/08-project-memory/SESSION-CHECKPOINT.md`
- `docs/API.md`
- `docs/DATABASE.md`
- `docs/GITHUB_OAUTH.md`
- `docs/PHASE_2_QA_REPORT.md`
- `packages/config/package.json`
- `packages/config/src/env.ts`
- `packages/database/prisma/schema.prisma`
- `packages/database/src/client.ts`
- `pnpm-lock.yaml`
