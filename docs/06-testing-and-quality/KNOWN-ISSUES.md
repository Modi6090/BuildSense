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

## Phase 5 analytics

- History covers observed attempts. Earlier reruns missed by GitHub discovery may be absent. Attempt dates can move when monitoring populates a previously missing provider start time.
- GitHub update timestamps are used as a duration proxy for completed attempts, and absent or inverted timestamps are excluded. The displayed sample count shows coverage.
- Recurrence depends on completed retained diagnoses for the current digest. Expired, pending, insufficient or failed analyses do not contribute. Differently worded causes and unrecognized error codes may be missed. Failure counts and analysis coverage use distinct attempts.
- Results use a 90-day maximum query window and active repository connections. Large-tenant query latency and deployment-host model quality need staging measurements. The [Phase 5 QA report](../phases/PHASE_5_QA_REPORT.md) records the scope of local verification.

A stopped local API previously surfaced a JSON parser error in repository webhooks. See [BUG-021](../04-engineering-journal/bugs/BUG-021-LOCAL-DASHBOARD-API.md) for recovery and the signed-in verification boundary.

## Phase 8 (2026-12-18)

- Hosted Phase 5/8 acceptance requires a designated HTTPS staging URL, Clerk organization administrator and app-owned GitHub authorization. The checkout callback is loopback.
- The post-fix production package audit reports three high advisories in the Prisma configuration dependency chain (Effect and deepmerge-ts). See [security review and upstream links](../phases/PHASE_8_QA_REPORT.md#10-security-findings-and-fixes). Production ingress and release environment remain unverified.
- Phase 6 and Phase 7 definitions are absent from the visible repository history.
