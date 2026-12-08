# Phase 2 — GitHub integration

## Objective

Connect authorized GitHub accounts and repositories, ingest workflow events, and transfer work reliably to the processing boundary. Analysis belongs to [Phase 3](PHASE-03-CI-CD-ANALYSIS.md).

| Milestone | Implementation evidence | Verification and boundary |
| --- | --- | --- |
| [P02-M01](../03-milestone-reports/P02-M01-DATABASE.md) | **VERIFIED** at `6dfe1f5`. Tenant-linked accounts, repositories, events and run attempts. | **REPORTED** historical upgrade with data retained and zero drift. No ingestion behavior follows from schema presence. |
| [P02-M02](../03-milestone-reports/P02-M02-GITHUB-OAUTH.md) | **VERIFIED** at `6dfe1f5`. Gateway-authorized OAuth with PKCE, browser-bound state and encrypted credentials. | **REPORTED** 11 historical API/config tests. Current test suite includes the OAuth regression cases. Live gateway/provider exercise remains blocked. |
| [P02-M03](../03-milestone-reports/P02-M03-REPOSITORY-MANAGEMENT.md) | **VERIFIED** in the working tree over `6dfe1f5`. Paginated list, explicit GitHub access check, tenant-safe connection and soft disconnection. | Prior turn recorded 15 passing tests with disposable PostgreSQL and mocked GitHub. The current documentation session separately ran the non-database suite. |
| P02-M04 | Planned signed webhook intake, validation, replay handling and durable event/run writes. | No handler exists in the audited checkout. |
| P02-M05 | Planned durable dispatch, reconciliation and retry. | Queue health and dispatch schema are present. Application producer and processor are absent. |

## Data flow

The external gateway authorizes the integration launch, and OAuth callback state resolves tenant identity. Express encrypts the GitHub account credential before persistence. The repository routes scope account selection to the same tenant, decrypt server-side, query GitHub and persist or disconnect the local connection. See the [GitHub guide](../GITHUB_OAUTH.md) and [architecture diagrams](../01-architecture/ARCHITECTURE-DIAGRAMS.md).

## Audit history

The [earlier Phase 2 acceptance run](../PHASE_2_QA_REPORT.md) failed on `main` at `0ba1488`, where Phase 2 application paths were absent. **VERIFIED** by Git comparison: `6dfe1f5` is a later feature commit containing Milestones 1 and 2 and the committed Actions fixture. Milestone 3 still has no dedicated commit in this checkout. Webhook and queue results from the baseline audit have no bearing on acceptance of a future implementation.

See [debugging history](../04-engineering-journal/DEBUGGING-LOG.md), [verification scopes](../06-testing-and-quality/TEST-RESULTS.md), and [remaining work](../08-project-memory/NEXT-STEPS.md).
