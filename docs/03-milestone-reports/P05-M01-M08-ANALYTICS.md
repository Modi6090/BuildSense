# P05-M01 through M08 — Intelligent Failure Insights & Analytics

## Objective and revision

Connect the authorized dashboard to read-only historical analytics. Work is based on `66a653b` on `feature/phase-2-github-integration`, with local changes.

## Completion criteria

- [x] Audit Phase 3 and 4 with real disposable PostgreSQL and Redis.
- [x] Aggregate attempts, timestamps, success rates, duration samples, categories and recurring signatures.
- [x] Document the health calculation and surface its components and analysis coverage.
- [x] Route six reads through the established organization authorization and proxy.
- [x] Render repository and date filters, metrics, charts, recurrence and advisory insights.
- [x] Add regression coverage for aggregate correctness, authorization, empty data, bad filters and the query plan.

## Work and files

| Responsibility | Files |
| --- | --- |
| Authorization and API | [analytics router](../../apps/api/src/analytics.ts), [existing authorization mount](../../apps/api/src/repositories.ts), [Clerk middleware scope](../../apps/api/src/app.ts) |
| Query and metrics | [SQL aggregates](../../apps/api/src/analytics-queries.ts), [filters and health](../../apps/api/src/analytics-metrics.ts), [shared response types](../../packages/shared/src/analytics.ts) |
| Database | [Concurrent expression index](../../packages/database/prisma/migrations/20261215000000_analytics_attempt_window/migration.sql) |
| Dashboard | [analytics view](../../apps/dashboard/app/analytics-dashboard.tsx), [organization shell](../../apps/dashboard/app/account-controls.tsx), [home](../../apps/dashboard/app/page.tsx), [rewrites](../../apps/dashboard/next.config.mjs), [Docker stage](../../infrastructure/docker/node.Dockerfile) |
| Tests | [unit, HTTP, aggregation and query plan](../../apps/api/src/analytics.test.ts) |
| Engineering records | [phase](../phases/PHASE_5.md), [readiness](../phases/PHASE_5_READINESS.md), [QA](../phases/PHASE_5_QA_REPORT.md), [ADR](../05-technical-decisions/ADR-013-READ-ONLY-ANALYTICS.md), [session](../04-engineering-journal/sessions/SES-019-PHASE-5-ANALYTICS.md), [checkpoint](../../TASK_STATE.md) |
| Earlier kickoff carried in the working tree | [workflow history](../../apps/dashboard/app/workflow-history.tsx), [repository card integration](../../apps/dashboard/app/webhook-controls.tsx) |

## Verification and follow-up

See the [readiness report](../phases/PHASE_5_READINESS.md), [QA report](../phases/PHASE_5_QA_REPORT.md), and [next phase recommendations](../phases/PHASE_5.md#next-phase-recommendations). Keep pre-existing workflow-history changes in a separate review commit if retained.
