# Test results

| Verification | Revision and context | Result | Evidence |
| --- | --- | --- | --- |
| Foundation stack in baseline QA | `0ba1488`, disposable Compose project, 2026-12-08 | **REPORTED PASS**. Six healthy services. Four Node and two Python tests. Authenticated PostgreSQL and Redis checks. | [Baseline QA report](../PHASE_2_QA_REPORT.md) |
| Phase 2 acceptance on baseline | `0ba1488`, synthetic webhook deliveries | **REPORTED FAIL** for phase acceptance. Webhook requests returned 404. Application job and retry paths were absent. | [Baseline QA report](../PHASE_2_QA_REPORT.md) |
| Schema upgrade | Phase 2 Milestone 1 | **REPORTED PASS**. Existing organization retained, tenant and uniqueness constraints verified, zero drift. | [P02-M01](../03-milestone-reports/P02-M01-DATABASE.md) |
| OAuth verification | Phase 2 Milestone 2, disposable PostgreSQL and mocked GitHub | **REPORTED PASS**. 11 tests and schema migration checks. | [P02-M02](../03-milestone-reports/P02-M02-GITHUB-OAUTH.md) |
| Repository lifecycle verification | Prior Milestone 3 session, feature worktree over `6dfe1f5` | **PASS** in retained session output. 15 passed, zero skipped or failed. Four migrations, zero drift, Prisma generate/validate, typecheck and Compose configuration passed. | [Milestone 3 checkpoint](../../TASK_STATE.md) · [session summary](../04-engineering-journal/sessions/SES-004-REPOSITORY-MANAGEMENT.md) |
| Documentation-session Node rerun | 2026-12-08, same checkout, direct Node suite without fixture URLs | **PASS** for 13 cases. **SKIPPED** two PostgreSQL cases. Zero failures. | [Documentation session](../04-engineering-journal/sessions/SES-005-DOCUMENTATION.md) |
| Live GitHub OAuth and repository smoke test | Non-production provider and gateway required | **BLOCKED**. No available evidence of live execution. | [Next steps](../08-project-memory/NEXT-STEPS.md) |

The documentation-only session did not rerun Python, container startup, or migrations. Repository URL settings and historical terminal logs are intentionally represented by commands and outcomes without credentials.

## Phase 2 Milestones 4–6

See the [current Phase 2 QA matrix](../PHASE_2_QA_REPORT.md#current-phase-2-verification) for the local full-pipeline results, security audit findings and live-provider blocker. This run supersedes the baseline report for implemented runtime behavior.

2026-12-18 · [Phase 8 QA](../phases/PHASE_8_QA_REPORT.md) · VERIFIED final Node regression 71/71 without skips, Python 2/2, 12 migrations and zero drift, Chrome, typecheck, Next.js and Docker builds. Hosted staging BLOCKED. Dependency audit retains three Prisma configuration-tooling high advisories.
