# Phase 2 — GitHub integration

## Objective

Connect authorized GitHub accounts and repositories, ingest workflow events, and transfer work reliably to the processing boundary. Analysis belongs to [Phase 3](PHASE-03-CI-CD-ANALYSIS.md).

| Milestone | Implementation evidence | Verification and boundary |
| --- | --- | --- |
| [P02-M01](../03-milestone-reports/P02-M01-DATABASE.md) | **VERIFIED** at `6dfe1f5`. Tenant-linked accounts, repositories, events and run attempts. | **REPORTED** historical upgrade with data retained and zero drift. No ingestion behavior follows from schema presence. |
| [P02-M02](../03-milestone-reports/P02-M02-GITHUB-OAUTH.md) | **VERIFIED** at `6dfe1f5`. Gateway-authorized OAuth with PKCE, browser-bound state and encrypted credentials. | **REPORTED** 11 historical API/config tests. Current test suite includes the OAuth regression cases. Live gateway/provider exercise remains blocked. |
| [P02-M03](../03-milestone-reports/P02-M03-REPOSITORY-MANAGEMENT.md) | **VERIFIED** at `7051930`. Paginated list, explicit GitHub access check, tenant-safe connection and soft disconnection. | Prior turn recorded 15 passing tests with disposable PostgreSQL and mocked GitHub. The current documentation session separately ran the non-database suite. |
| [P02-M04](../03-milestone-reports/P02-M04-WEBHOOK-INGESTION.md) | Signed webhook intake, validation, concurrent replay handling and atomic event/run writes. | Local signed-fixture persistence gate passed. |
| [P02-M05](../03-milestone-reports/P02-M05-DURABLE-DISPATCH.md) | Durable receipt outbox, BullMQ dispatch, worker processing and retry. | Local PostgreSQL and Redis gate passed. |
| [P02-M06](../03-milestone-reports/P02-M06-PHASE-ACCEPTANCE.md) | Regression and acceptance. | See the current [QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification). |

## Data flow

The external gateway authorizes the integration launch, and OAuth callback state resolves tenant identity. Express encrypts the GitHub account credential before persistence. The repository routes scope account selection to the same tenant, decrypt server-side, query GitHub and persist or disconnect the local connection. Signed deliveries route to a specific active connection. PostgreSQL captures the receipt and workflow snapshot before the worker dispatches and processes the durable job. See the [GitHub guide](../GITHUB_OAUTH.md) and [architecture diagrams](../01-architecture/ARCHITECTURE-DIAGRAMS.md).

## Audit history

The [earlier Phase 2 acceptance run](../PHASE_2_QA_REPORT.md) failed on `main` at `0ba1488`, where Phase 2 application paths were absent. **VERIFIED** by Git comparison: `6dfe1f5` is a later feature commit containing Milestones 1 and 2 and the committed Actions fixture. Milestone 3 was subsequently included in `7051930`. Webhook and queue results from the baseline audit have no bearing on acceptance of a future implementation.

See [debugging history](../04-engineering-journal/DEBUGGING-LOG.md), [verification scopes](../06-testing-and-quality/TEST-RESULTS.md), and [remaining work](../08-project-memory/NEXT-STEPS.md).

2026-12-13 · [P02-M07 managed webhooks](../03-milestone-reports/P02-M07-MANAGED-HOOKS.md) · VERIFIED locally. Next configure [stable ingress and authorization](../GITHUB_OAUTH.md#automatic-setup) for live acceptance.

2026-12-13 · VERIFIED [live duplicate replay](../PHASE_2_QA_REPORT.md#live-duplicate-delivery-verification--2026-12-13) passed. Next review remaining release criteria.
