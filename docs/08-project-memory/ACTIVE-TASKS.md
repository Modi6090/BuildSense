# Active tasks

**2026-12-13** · [SES-015](../04-engineering-journal/sessions/SES-015-ANALYZER-V2-REVIEW.md) · Analyzer v2 review and production lifecycle decisions are recorded. The dashboard is ready for GitHub browser consent after the app credential returned HTTP 401. The app-authenticated replay is pending.

## Earlier checkpoints

| ID | State | Task |
| --- | --- | --- |
| P02-M04 | Implemented | Verify signed workflow deliveries and persist receipts and run projections. |
| P02-M05 | Implemented | Dispatch and process workflow events with durable recovery. |
| P02-M06-LIVE | Blocked | Verify OAuth, webhook delivery and redelivery against designated non-production GitHub and a membership-aware gateway. |
| P03-ENTRY | Waiting | Phase 2 live acceptance and new authorization. |

See the [current QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification) and [next steps](NEXT-STEPS.md).
