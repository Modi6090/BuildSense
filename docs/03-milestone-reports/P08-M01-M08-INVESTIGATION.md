# P08-M01–M08 — Recurring failure investigation

## Objective and implementation

Extend the existing Phase 5 recurring analytics with tenant-scoped investigation, measured occurrence summaries and retained evidence.

| Milestone | Implementation and verification |
| --- | --- |
| M1 audit | VERIFIED source and historical evidence for Phases 1–5. Shared analytics SQL maintains category, date, digest and attempt semantics. No Phase 6–7 specs in visible refs. |
| M2 detail API | Implemented in [analytics router](../../apps/api/src/analytics.ts), [filters](../../apps/api/src/analytics-metrics.ts) and [query](../../apps/api/src/analytics-queries.ts). |
| M3 affected attempts | SQL selects exact matching jobs, requires two distinct attempt UUIDs and paginates deterministic results with global dates/count. |
| M4 investigation route | [Next.js page](../../apps/dashboard/app/investigation/page.tsx) uses the existing Clerk organization shell; [component](../../apps/dashboard/app/failure-investigation.tsx) renders metadata, diagnosis, evidence, remediation and GitHub attempt links. |
| M5 comparisons | Side-by-side retained diagnoses and suggested fixes, first/latest occurrence and total affected attempts. No inferred semantic grouping. |
| M6 retained evidence | Current-digest version, log status/truncation and retained redacted evidence. Independent log expiry and analysis retention remain supported. |
| M7 drill-through | [Analytics dashboard](../../apps/dashboard/app/analytics-dashboard.tsx) links signatures to their selected repository and dates. Return link restores previous filter and comparison. Browser test covers keyboard navigation, responsive widths and errors. |
| M8 QA | See [QA and final handoff](../phases/PHASE_8_QA_REPORT.md) for commands, evidence and external acceptance. |

No migration or storage architecture change. See [ADR-013 extension](../05-technical-decisions/ADR-013-READ-ONLY-ANALYTICS.md#phase-8-extension-2026-12-18), [API contract](../API.md#recurring-failure-investigation-phase-8) and [browser regression](../../apps/dashboard/tests/investigation-browser.mjs).

## Release boundary

The changes are local on feature/phase-8-failure-investigation from commit 13256ad. Hosted verification and production release remain separate approval and environment-dependent gates.
