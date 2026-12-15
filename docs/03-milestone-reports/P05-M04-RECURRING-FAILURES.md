# P05-M04 — Recurring failure detection

**PASS in disposable PostgreSQL 17.** Verified the organization-authorized `GET /api/analytics/recurring-failures` endpoint. A recurring pattern requires at least two distinct failed attempts within one repository, category and signature. A rerun can count separately. Multiple matching jobs or repeated mentions of a code within one attempt count once for that signature.

## Work and verification

The [analytics query](../../apps/api/src/analytics-queries.ts) folds whitespace before grouping root causes and extracts every distinct recognized error code from each retained diagnosis. Previously the SQL substring expression returned only the first match, so two diagnoses with different first codes could hide a shared later code. The existing response shape and prevention guidance apply to the new matches. Root and code rows are separate groups.

The [HTTP regression](../../apps/api/src/analytics.test.ts) exercises repeated causes across reruns, varied case and whitespace, a common secondary code, duplicate jobs, older versions and stale digests, repository and tenant isolation, and retention. An expired log with a retained diagnosis kept its pattern. Removing the analysis or changing its job digest removed the affected occurrence.

- Seven analytics and monitoring tests passed with zero failures and skips on disposable PostgreSQL 17.
- All 12 migrations applied to the fixture. Workspace type checking and Git diff checks passed.

## Next step

For M5, verify repository health across successful, failed, recurring, partially analyzed and empty histories. Reconcile the score and its components with the documented formula through the authorized HTTP route.

[API contract](../API.md#phase-5-analytics) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
