# Phase 5 — Intelligent Failure Insights & Analytics

Phase 5 adds a read-only dashboard for observed GitHub Actions attempts, recurrent job diagnoses, and repository health. The [readiness audit](PHASE_5_READINESS.md) records the source, migration, build and integration checks that gated implementation.

## Milestones

| Milestone | Deliverable | Status |
| --- | --- | --- |
| Repository audit | Phase 3 and 4 source inspection and disposable service regression | Passed local gate |
| [M2. Execution analytics](../03-milestone-reports/P05-M02-PIPELINE-STATISTICS.md) | Attempt outcome counts, historical UTC series, repository filters, mean and P95 duration | Verified against disposable PostgreSQL |
| [M3. Failure trends](../03-milestone-reports/P05-M03-FAILURE-TRENDS.md) | Daily failures, distinct retained-analysis coverage and category totals | Verified against disposable PostgreSQL |
| [M4. Failure intelligence](../03-milestone-reports/P05-M04-RECURRING-FAILURES.md) | Category counts, root-cause frequencies, recurring error codes and preventive guidance | Verified against disposable PostgreSQL |
| [M5. Repository health](../03-milestone-reports/P05-M05-REPOSITORY-HEALTH.md) | Deterministic scoring with visible components and analysis coverage | Verified through the HTTP API |
| API | Six organization-admin GET endpoints through the existing Next.js proxy | Implemented |
| [M6. Dashboard](../03-milestone-reports/P05-M06-ANALYTICS-DASHBOARD.md) | Overview cards, two charts, health, categories, recurring failures, stored insights and date/repository filters | Verified in desktop and mobile Chrome |
| [M7. Filters and comparisons](../03-milestone-reports/P05-M07-PERIOD-COMPARISON.md) | Previous equal-length UTC period with the same repository | Verified through the API and Chrome |
| [M8. Integration and QA](../03-milestone-reports/P05-M08-INTEGRATION-AND-QA.md) | Fixture regression, browser, build and live GitHub replay | Local gates and isolated live replay passed. Hosted acceptance remains open. |
| Engineering documentation | [Architecture decision](../05-technical-decisions/ADR-013-READ-ONLY-ANALYTICS.md), [API contract](../API.md#phase-5-analytics), [persistence](../DATABASE.md#phase-5-analytics) and [limitations](../06-testing-and-quality/KNOWN-ISSUES.md#phase-5-analytics) | Recorded |

## Architecture

The dashboard uses Clerk organization-admin context or the deployment's trusted gateway through the same API authorization used for monitoring. The API reads existing PostgreSQL tables in a repeatable-read transaction. The worker and AI providers continue to write their established records. Phase 5 does not schedule jobs or persist derived results. See the [milestone report](../03-milestone-reports/P05-M01-M08-ANALYTICS.md) for the file inventory.

```mermaid
flowchart LR
  A[Next.js analytics dashboard] --> B[Organization-authorized Express API]
  B --> C[PostgreSQL attempt, job and analysis queries]
  D[Existing monitoring worker] --> C
  E[Existing failure-analysis worker] --> C
  C --> B
  B --> A
```

## Metrics

An attempt is a stored repository/run-ID/attempt-number tuple. The UTC bucket uses the provider start time, then provider creation, then local ingestion time. A retry can fall on a different day from its original attempt. Running attempts contribute to total volume. A decisive attempt is completed with `success`, `failure`, `timed_out`, or `startup_failure`. The latter three count as failures. Completed attempts with other conclusions are shown separately. Success rate is successes divided by decisive attempts. Empty denominators return null.

Mean and P95 duration use completed attempts with a usable provider start and update timestamp. Duration is the elapsed time between those timestamps, rounded to seconds. The update timestamp is an approximation of completion. The API returns the number of duration samples.

The analytics query uses the highest-version result for the job's current excerpt digest and includes it when its status is completed. Grouping counts distinct failed attempts within each category or signature, so two matching jobs and multiple analyzer versions cannot inflate the same group. Categories can overlap. Recurrent signatures match at least two distinct attempts in the same repository and category. Root-cause text matches case and whitespace normalization. Each distinct recognized error code in a stored diagnosis contributes its own signature. The UI shows advisory diagnoses and preventive guidance for human review.

## Repository health formula

Each component ranges from 0 to 1. The score is `round(100 × sum(weight × component) / sum(available weights))`.

| Weight | Component |
| ---: | --- |
| 45 | Success rate over decisive attempts in the selected window |
| 25 | One minus the failure rate over decisive attempts in the final seven UTC days of that window, clipped to its start |
| 20 | One minus the share of analyzed failed attempts that match a recurring signature, with a value of 1 when there are successes and no failures |
| 10 | Average success rate across workflows with decisive attempts, weighting each workflow equally |

The score is shown only when the selected window contains a decisive attempt. Components without a sample are omitted and the remaining weights are normalized. Repository health includes the analyzed and recurring attempt counts. The score is descriptive and deterministic.

## Next phase recommendations

First verify a representative live organization in staging with multiple repositories, reruns and recurring failures. Compare dashboard values against the raw attempt IDs, verify coverage after retention, and capture timings for the expected tenant size. For a subsequent phase, prioritize drill-through from a recurring signature to its affected attempts. Add durable daily rollups only if measured query latency exceeds the target and define how rollups respect analysis expiration before persisting them.
