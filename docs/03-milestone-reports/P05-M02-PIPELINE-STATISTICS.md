# P05-M02 — Pipeline statistics API

**PASS in disposable PostgreSQL 17.** Reviewed the existing `GET /api/analytics/pipelines` contract against Phase 5 definitions and verified it through the authorized Express entry point. The response contains the applied filter, aggregate metrics and daily UTC statistics.

| Metric | Verified behavior |
| --- | --- |
| Attempt counts | Distinct reruns contribute separately. Provider start has priority for date bucketing, then provider creation, then local creation. Running attempts contribute to volume. |
| Outcomes | Success, failure, timeout and startup failure contribute to the decisive denominator. Cancelled attempts are other completions. Daily and aggregate rates are null without a decisive sample. |
| Duration | Mean and interpolated P95 use elapsed time from provider start to provider update for completed attempts. Missing or inverted times are excluded from the duration sample. The API reports the sample size. |
| Scope | Organization-wide and repository-specific results use authorized active repository connections. Foreign and disconnected scopes are rejected. Empty ranges retain zero-filled days. |

## Work and verification

The [router](../../apps/api/src/analytics.ts) reuses the existing set-based attempt query. An organization-wide pipeline request skips the separate repository-list lookup because the SQL already enforces tenant scope and active connection status. Repository-filtered requests continue to validate the selected connection. The API contract and schema stay the same.

Expanded the [HTTP fixture](../../apps/api/src/analytics.test.ts) to check full response parity with overview, rerun date attribution, zero-filled days, fallback timestamps, timeouts, startup failures, cancellation, active attempts, missing and negative durations, P95, invalid filters and tenant isolation.

- `pnpm run typecheck` passed.
- `prisma migrate deploy` applied all 12 migrations to the disposable database.
- `node --test --test-isolation=none apps/api/src/analytics.test.ts apps/api/src/monitoring.test.ts` passed five tests with zero failures and zero skips. The run includes the existing broader analytics and monitoring regression.
- `git diff --check` passed. Live providers and deployment were outside this check.

## Next step

For M3, review `GET /api/analytics/failure-trends` against the pipeline failure series and retained analysis categories. Add direct HTTP assertions for zero-filled days and an analyzed subset smaller than the total failure count.

[API contract](../API.md#phase-5-analytics) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
