# P05-M05 — Repository health scoring

**PASS in disposable PostgreSQL 17.** Verified `GET /api/analytics/repository-health` and its parity with repository scores in the dashboard overview. The [documented formula](../phases/PHASE_5.md#repository-health-formula) uses observed success, recent failure, recurrence and per-workflow reliability. The [existing scorer](../../apps/api/src/analytics-metrics.ts) matched the formula in the HTTP fixtures.

| Fixture | Verified result |
| --- | --- |
| Successful history with no recent decisive attempts | 100. The recent-failure rate is null and the score normalizes over the remaining weights. |
| All failed with recurring diagnoses | 0. Success and workflow reliability are zero, and recent failure and recurrence are 100%. |
| Partially analyzed | 39. Three of six decisive attempts succeeded, one of two recent attempts failed, both analyzed failures recurred, and two workflow rates averaged 37.5%. |
| Same history after retention removes one or both diagnoses | One retained analysis raises the score to 59 as the recurring pattern drops below the threshold. With both analyses removed the recurrence rate is null and the normalized score is 48. |
| Empty or cancellation-only | The score and component rates are null. Cancellation still contributes to the completed count. |

The partial-history result follows `round(45 × 0.5 + 25 × 0.5 + 20 × 0 + 10 × 0.375) = 39`. A score can change as analysis expires, so the response includes counts of failed, analyzed and recurring attempts. The score describes observed data in the selected range.

## Verification

- Added [direct HTTP assertions](../../apps/api/src/analytics.test.ts) for the component rates, UTC recent window, equal workflow weighting, missing coverage, active-repository filtering, and overview parity.
- All 12 migrations applied on disposable PostgreSQL 17. Eight analytics and monitoring tests passed with zero failures and skips.
- Workspace typecheck and Git diff checks passed.

## Next step

For M6, review the existing analytics dashboard in a browser with data, filters, and retained diagnoses. Verify the charts, insights, health and accessibility at desktop and mobile widths.

[API reference](../API.md#phase-5-analytics) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
