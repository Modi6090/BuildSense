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
