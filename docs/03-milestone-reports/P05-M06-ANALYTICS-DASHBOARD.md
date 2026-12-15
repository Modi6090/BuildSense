# P05-M06 — Analytics dashboard browser verification

**PASS in headless Chrome.** Verified the [analytics dashboard](../../apps/dashboard/app/analytics-dashboard.tsx) at 1440, 390 and 320 CSS pixels. The isolated Next.js fixture mounts the actual dashboard and repository components and uses the existing same-origin rewrite to a synthetic API. Hosted Clerk sign-in and live GitHub data remain separate acceptance checks.

| Check | Browser evidence |
| --- | --- |
| Layout | Charts sit side by side on desktop and stack on mobile. A long repository label and the recurring-failures table stayed within the viewport. |
| Chart access | Pressed Enter on the daily-values disclosure and verified dates and outcome counts in the table. |
| Health and insights | Verified the score and labeled meter, analysis coverage, recurring pattern, quoted diagnosis text, and advisory recommendation. HTML-like diagnosis text rendered literally. |
| Filters and recovery | Verified 403 alert and retry, invalid-date response with stale results cleared, corrected date and repository parameters, and the empty workflow and insight states. |
| Existing workflow history | Verified lazy loading, workflow and job pagination, and collected log metadata. |

The first browser run stopped at the keyboard assertion. The harness retried with focus brought to the Chrome tab and a complete Enter key event, which opened the disclosure. The verified browser run used the workspace dependencies and a temporary Chrome profile. Workspace typecheck, the production build and Git diff checks passed.

## Next step

For M7, add the prior equal-length UTC period comparison under the same repository filter. Verify aligned periods, missing denominators and empty comparison states.

[Phase 5 QA](../phases/PHASE_5_QA_REPORT.md) · [Phase 5 readiness plan](../phases/PHASE_5_READINESS.md)

Local dashboard follow-up — [BUG-021](../04-engineering-journal/bugs/BUG-021-LOCAL-DASHBOARD-API.md) records the proxy error handling and canonical loopback origin.
