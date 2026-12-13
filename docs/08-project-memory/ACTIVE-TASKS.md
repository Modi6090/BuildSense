# Active tasks

**2026-12-13** · [SES-015](../04-engineering-journal/sessions/SES-015-ANALYZER-V2-REVIEW.md#app-authenticated-replay-passed) · VERIFIED the renewed app credential downloaded the retained GitHub job log. Analyzer v2 commit 5392ff0 reproduced the route diagnosis and fix through disposable staging. Next implement retention and versioned key rotation from ADR-012, then verify backup restoration before production.

## Earlier checkpoints

| ID | State | Task |
| --- | --- | --- |
| P02-M04 | Implemented | Verify signed workflow deliveries and persist receipts and run projections. |
| P02-M05 | Implemented | Dispatch and process workflow events with durable recovery. |
| P02-M06-LIVE | Blocked | Verify OAuth, webhook delivery and redelivery against designated non-production GitHub and a membership-aware gateway. |
| P03-ENTRY | Waiting | Phase 2 live acceptance and new authorization. |

See the [current QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification) and [next steps](NEXT-STEPS.md).
