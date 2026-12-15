# P05-M07 — Prior period comparison

The [analytics dashboard](../../apps/dashboard/app/analytics-dashboard.tsx) offers an opt-in previous-period comparison for the selected UTC dates and repository. It shows the prior dates and previous values alongside changes in attempts, failures, success rate in percentage points, and average duration. Empty ranges show an empty state. A change needs samples for the relevant metric in both periods.

## Contract and implementation

The existing [overview route](../../apps/api/src/analytics.ts) accepts `compare=previous` and returns optional `comparison.filter` and `comparison.totals`. [UTC range arithmetic](../../apps/api/src/analytics-metrics.ts) puts the prior period immediately before the current range with the same number of days. Both queries use the authorized organization and repository in a single repeatable-read transaction. Other routes keep their current filter contract. See the [API reference](../API.md#phase-5-analytics).

The [regression](../../apps/api/src/analytics.test.ts) covers single and 90-day windows, calendar boundaries, malformed options, tenant and repository scope, empty ranges and missing rate or duration samples. Browser and integrated results are recorded in the [M8 verification](P05-M08-INTEGRATION-AND-QA.md).
