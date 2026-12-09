# Known issues

| ID | Condition | Effect and current direction |
| --- | --- | --- |
| KI-001 | Live Phase 2 acceptance awaits a non-production OAuth App, membership gateway, fixture repository and public HTTPS webhook. | Current local results validate mocks and PostgreSQL. Follow [live verification prerequisites](../08-project-memory/NEXT-STEPS.md). |
| KI-002 | Webhook delivery works with signed fixtures. Real provider behavior remains unverified. | See the [current QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification). |
| KI-003 | Local test runs without fixture URLs skip persistence and queue coverage. | CI now defines a dedicated fixture run after migrations. See [test strategy](TEST-STRATEGY.md). |
| KI-004 | Milestones 4–6 remain local changes over `7051930`. | Include the working-tree changes when preparing the acceptance revision. |
| KI-005 | Docker and socket access can be restricted in managed agent sessions. | Validate Compose independently, then use an approved runtime or local Linux environment for authorized live checks. See [BUG-001](../04-engineering-journal/bugs/BUG-001-DOCKER-SOCKET.md). |
| KI-006 | Five high-severity transitive advisories remain in the production npm audit. | Review Effect, PostCSS and deepmerge-ts before release. See the [QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification). |

The [original issue log](../ISSUES.md) preserves earlier environment observations. See the [bug index](../04-engineering-journal/BUGS-AND-FIXES.md) for investigated incidents.
