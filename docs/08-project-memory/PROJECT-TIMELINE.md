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
