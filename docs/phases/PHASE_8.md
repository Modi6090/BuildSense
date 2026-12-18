# Phase 8 — Intelligent failure investigation

## Entry audit and execution plan (2026-12-18)

Baseline: feature/phase-8-failure-investigation at 13256ad, with a pre-existing malformed analytics import and a 501 route stub. No Phase 8 commit or prior Phase 8 specification was found in the visible refs. Phase 6 and 7 definitions are a planning gap.

| Scope | Initial classification | Evidence / next action |
| --- | --- | --- |
| Phase 1 foundation | NEEDS VERIFICATION | Workspace, health, schema, CI and Compose exist; rerun regression. |
| Phase 2 OAuth/webhooks | NEEDS VERIFICATION | Clerk/gateway authorization, encrypted accounts, PKCE/state, webhook receipt/outbox and tests exist. |
| Phase 3 monitoring | NEEDS VERIFICATION | Retained attempts, job metadata, collection, queue and tests exist. |
| Phase 4 diagnosis | INCOMPLETE | Digest-bound retained results and lifecycle exist; Compose worker does not pass analysis settings. |
| Phase 5 analytics | NEEDS VERIFICATION | Reported 70-test local pass; rerun. Hosted acceptance BLOCKED pending target and administrator/app authorization. |
| Phase 6–7 | NOT DEFINED | No corresponding phase specs found. |
| M1 audit | INCOMPLETE | Existing SQL normalizes roots, extracts codes and selects latest current-digest version; monitoring exposes log metadata. |
| M2–3 detail/attempt API | NOT IMPLEMENTED | 501 stub; validate filters, reuse matching SQL, page distinct stored attempts. |
| M4–7 investigation, comparison, evidence, drill-through | NOT IMPLEMENTED | Dashboard has analytics and workflow history but no investigation. |
| M8 QA | NOT IMPLEMENTED | Add HTTP and browser coverage; disposable DB/Redis regression and release checks. |

## Design and sequence

Follow ADR-013 and existing protected analytics mount. A distinct workflow run means its persisted attempt UUID, including GitHub reruns (consistent with Phase 5). Use the latest version for the current digest before checking completed status. Reuse signature extraction and normalization for summary and detail. Require one active repository, bound date/window/page/signature, select matching attempts in SQL with deterministic ordering, and return matching jobs only. Return redacted retained analysis and log metadata, preserve expiry semantics. Keep the view under the existing Clerk organization-dependent dashboard with accessible drill-through and a return to the applied filters. No schema migration planned.

Verify focused HTTP tests, then full regression, dashboard production/browser, Compose and migration checks. Record external acceptance separately.

## Implemented outcome

M1–M7 implemented, with an actual Next.js /investigation page and shared analytics query. M8 local regression passed with 71 Node tests, two Python smoke cases, no schema changes, twelve migrations and no drift, Chrome checks, typecheck and patched release image builds. See the [milestone report](../03-milestone-reports/P08-M01-M08-INVESTIGATION.md) and [QA and final handoff](PHASE_8_QA_REPORT.md). No Phase 6–7 definitions were invented. Overall release acceptance remains PARTIAL pending hosted acceptance and residual dependency risk review.
