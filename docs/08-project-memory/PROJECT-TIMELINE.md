# Project timeline

| Date | Event | Evidence |
| --- | --- | --- |
| UNKNOWN | Product conception and work before the first Git record | Original detailed planning history unavailable. [Vision](../00-project-foundation/PROJECT-VISION.md) |
| 2026-12-07 | Foundation enters Git | **VERIFIED**, `bf599b4`. |
| 2026-12-07 | pnpm migration and local Prisma configuration | **VERIFIED**, `0ba1488`. |
| 2026-12-08 | Baseline stack worked but Phase 2 acceptance failed on `0ba1488` | **REPORTED**, [QA report](../PHASE_2_QA_REPORT.md). Route absence corroborated by source. |
| 2026-12-08 | Tenant persistence, OAuth and integration workflow fixture appear on the feature branch | **VERIFIED**, `6dfe1f5`. |
| 2026-12-08 | Repository management audited and tested locally | Working-tree implementation and retained 15-test result. [P02-M03](../03-milestone-reports/P02-M03-REPOSITORY-MANAGEMENT.md) |
| 2026-12-08 | Repository-native engineering handbook and maintenance policy created | [SES-005](../04-engineering-journal/sessions/SES-005-DOCUMENTATION.md). |

Git commit dates are distinct from dates encoded in migration filenames.

On 2026-12-09, Milestones 4 and 5 added webhook delivery and durable processing. Milestone 6 reconciled the baseline report with current local data-path verification and the remaining live acceptance gate. See [SES-006](../04-engineering-journal/sessions/SES-006-PHASE-2-ACCEPTANCE.md).

On 2026-12-11, the Phase 3 entry audit confirmed the Phase 2 implementation at `dd001ac` and repeated local acceptance against disposable PostgreSQL and Redis. Live acceptance remained blocked. See the [entry audit](../PHASE_2_QA_REPORT.md#phase-3-entry-audit).

2026-12-13 · [P02-M07 managed webhooks](../03-milestone-reports/P02-M07-MANAGED-HOOKS.md) · VERIFIED locally. Next configure [stable ingress and authorization](../GITHUB_OAUTH.md#automatic-setup) for live acceptance.

2026-12-13 · VERIFIED local deployment and eight migrations. [Next supply ngrok origin](../../TASK_STATE.md).

2026-12-13 · VERIFIED four processed workflow receipts and [delivery lookup repair](../04-engineering-journal/bugs/BUG-016-DELIVERY-ID.md). Live duplicate redelivery remains pending.

2026-12-13 · VERIFIED [live duplicate replay](../PHASE_2_QA_REPORT.md#live-duplicate-delivery-verification--2026-12-13) passed. Next review remaining release criteria.

2026-12-13 · [SES-008](../04-engineering-journal/sessions/SES-008-MONITORING.md) · Phase 3 local QA passed. Live log access pending.

2026-12-13 · [SES-009](../04-engineering-journal/sessions/SES-009-LIVE-COLLECTION.md) · VERIFIED live staging collection with CLI authorization. App access pending.

2026-12-13 · [SES-010](../04-engineering-journal/sessions/SES-010-FAILED-RUN-ACCEPTANCE.md) · VERIFIED Phase 3 staging acceptance passed with the connected OAuth app.

2026-12-13 · [SES-011](../04-engineering-journal/sessions/SES-011-FAILURE-ANALYSIS.md) · Phase 4 is implemented. VERIFIED 55 Node tests with zero skips and two Python tests passed. The isolated analysis migration and inverse were checked. Next verify a diagnosis for a live failed run in staging using the selected local model.

2026-12-13 · [SES-012](../04-engineering-journal/sessions/SES-012-PHASE-4-STAGING.md) · VERIFIED live failed-job ingestion through local Ollama, persisted analysis and tenant-scoped reads in staging. A separate synthetic assertion produced a grounded test diagnosis. Next review diagnosis and fix quality on a real job with a substantive error.

2026-12-13 · [SES-013](../04-engineering-journal/sessions/SES-013-PHASE-4-ASSERTION.md) · VERIFIED the live GitHub assertion fixture reached the tenant-scoped analysis API with category test and a citation for the HTTP 200 versus 404 assertion. The installed model missed the route mismatch and returned no fixes. Next replay the same retained run to check full diagnosis and fix quality.

2026-12-13 · [SES-014](../04-engineering-journal/sessions/SES-014-PHASE-4-ROUTE-DIAGNOSIS.md) · VERIFIED the retained GitHub run diagnosed /health versus /healthz and proposed updating the test URL if /healthz is the intended route while preserving the 404 fallback. Analyzer v2 retains command context and uses a narrow literal route diagnostic. The final result passed through the authorized API and dashboard proxy.

2026-12-13 · [SES-015](../04-engineering-journal/sessions/SES-015-ANALYZER-V2-REVIEW.md) · Analyzer v2 review and production lifecycle decisions are recorded. The dashboard is ready for GitHub browser consent after the app credential returned HTTP 401. The app-authenticated replay is pending.

2026-12-13 · [SES-015](../04-engineering-journal/sessions/SES-015-ANALYZER-V2-REVIEW.md#app-authenticated-replay-passed) · VERIFIED the renewed app credential downloaded the retained GitHub job log. Analyzer v2 commit 5392ff0 reproduced the route diagnosis and fix through disposable staging. Next implement retention and versioned key rotation from ADR-012, then verify backup restoration before production.

2026-12-13 · [SES-016](../04-engineering-journal/sessions/SES-016-LOG-LIFECYCLE.md) · VERIFIED the opt-in log expiry and versioned rotation implementation. All 60 regression tests passed, and a disposable PostgreSQL backup restored and decrypted successfully before and after rotation. Next apply the rollout runbook to the actual staging backup and secret configuration.

2026-12-13 · [SES-017](../04-engineering-journal/sessions/SES-017-PHASE-4-RELEASE-REHEARSAL.md) · VERIFIED commit b90bed7 and a successful local backup and encrypted-keyring rehearsal. Two fresh local compiler and assertion failures returned useful model examples that passed the original commands, although the diagnoses were generic and both calls exceeded the default deadline. Deployment-specific storage and broader live GitHub quality checks remain open.

2026-12-13 · [SES-018](../04-engineering-journal/sessions/SES-018-PRODUCTION-ROLLOUT-PREFLIGHT.md) · VERIFIED release candidate af9ff6a built and passed migration and health checks in isolated Compose. No production destination is configured in the checkout. Next confirm the deployment host and verify its backup and secrets, then perform cutover.

2026-12-15 · [SES-019](../04-engineering-journal/sessions/SES-019-PHASE-5-ANALYTICS.md) · Phase 5 analytics starts after the disposable Phase 3 and 4 readiness gate.

2026-12-15 · Phase 5 comparison and regression passed, including the retained GitHub replay under the trusted gateway. [M8 report](../03-milestone-reports/P05-M08-INTEGRATION-AND-QA.md)

2026-12-18 · [SES-020](../04-engineering-journal/sessions/SES-020-PHASE-8-INVESTIGATION.md) · VERIFIED Phase 8 investigation development, local regression and dependency remediation. No deployment. Hosted acceptance pending.
