# Known issues

| ID | Condition | Effect and current direction |
| --- | --- | --- |
| KI-001 | Live OAuth and repository smoke test awaits a non-production OAuth App and membership gateway. | Current local results validate mocks and PostgreSQL. Follow [live verification prerequisites](../08-project-memory/NEXT-STEPS.md). |
| KI-002 | Webhook route, dispatch producer and queue processor are planned. | Full Phase 2 acceptance remains pending. See [Phase 2](../02-development-phases/PHASE-02-GITHUB-INTEGRATION.md). |
| KI-003 | Project CI does not set the opt-in fixture database URLs in the checked-in workflow. | The standard CI Node step can skip persistence tests even though the workflow later deploys migrations as a smoke check. See [test strategy](TEST-STRATEGY.md). |
| KI-004 | Milestone 3 exists in local working-tree changes at the audited revision. | A fresh clone of `6dfe1f5` contains committed M1 and M2 code. Preserve or incorporate working-tree changes through normal review before using that clone as an M3 baseline. |
| KI-005 | Docker and socket access can be restricted in managed agent sessions. | Validate Compose independently, then use an approved runtime or local Linux environment for authorized live checks. See [BUG-001](../04-engineering-journal/bugs/BUG-001-DOCKER-SOCKET.md). |

The [original issue log](../ISSUES.md) preserves earlier environment observations. See the [bug index](../04-engineering-journal/BUGS-AND-FIXES.md) for investigated incidents.
