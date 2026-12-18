# Active tasks

**2026-12-18** · [Phase 8 QA](../phases/PHASE_8_QA_REPORT.md) · Review working-tree candidate and remaining Prisma advisory risk; hosted acceptance BLOCKED on target and authorized sessions.

**2026-12-13** · [SES-018](../04-engineering-journal/sessions/SES-018-PRODUCTION-ROLLOUT-PREFLIGHT.md) · VERIFIED release candidate af9ff6a built and passed migration and health checks in isolated Compose. No production destination is configured in the checkout. Next confirm the deployment host and verify its backup and secrets, then perform cutover.

## Earlier checkpoints

| ID | State | Task |
| --- | --- | --- |
| P02-M04 | Implemented | Verify signed workflow deliveries and persist receipts and run projections. |
| P02-M05 | Implemented | Dispatch and process workflow events with durable recovery. |
| P02-M06-LIVE | Blocked | Verify OAuth, webhook delivery and redelivery against designated non-production GitHub and a membership-aware gateway. |
| P03-ENTRY | Waiting | Phase 2 live acceptance and new authorization. |

See the [current QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification) and [next steps](NEXT-STEPS.md).
