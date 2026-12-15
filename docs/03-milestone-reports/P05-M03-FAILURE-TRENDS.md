# P05-M03 — Failure trends

**PASS in disposable PostgreSQL 17.** The organization-authorized `GET /api/analytics/failure-trends` endpoint exposes two totals alongside the existing daily series and category breakdown. `failedAttempts` is the pipeline's failed-attempt total. `analyzedFailedAttempts` counts distinct failed attempts represented by a completed retained analysis for a job's current digest.

The [router](../../apps/api/src/analytics.ts) reuses the pipeline failure total and the retained-analysis coverage computed for repository health. Both reads share the same organization, repository, UTC filters and repeatable-read snapshot. A run can contribute to multiple categories while contributing only once to the analyzed total. The organization-wide route also skips a redundant repository-list query.

## Verification

- The [HTTP regression](../../apps/api/src/analytics.test.ts) verified daily alignment with pipeline statistics, zero-filled dates, reruns, repository and tenant scope, and empty data.
- Verified four failed attempts with two analyzed, including an overlapping category and a pending newest result. Removing retained results lowered analyzed coverage without changing the failure series.
- `pnpm run typecheck`, `git diff --check`, and all 12 Prisma migrations passed on the scoped fixture where applicable.
- `node --test --test-isolation=none apps/api/src/analytics.test.ts apps/api/src/monitoring.test.ts` passed six tests with zero failures and skips.

## Next step

For M4, verify `GET /api/analytics/recurring-failures` with shared root causes and error codes across repeat attempts. Add direct checks for repository boundaries and deduplication across jobs, versions and expired results.

[API contract](../API.md#phase-5-analytics) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
