# Product requirements

This table derives acceptance criteria from the [original product brief](../PRD.md) and [roadmap](../ROADMAP.md). It defines product intent and the checkout’s current coverage.

| Requirement | Acceptance evidence | Current coverage |
| --- | --- | --- |
| Connect authorized repositories | Tenant-selected account can list and connect explicitly accessible repositories. Foreign-tenant requests fail. | Implemented in [Milestone 3](../03-milestone-reports/P02-M03-REPOSITORY-MANAGEMENT.md). |
| Process real GitHub Actions events | An authenticated provider delivery produces durable state and a recoverable downstream job. | Implemented locally with signed fixtures. Live delivery is blocked. |
| Investigate failures | A failing run yields sanitized evidence, a grounded hypothesis, and a recommended fix. | Planned. |
| Isolate organizations | Cross-tenant reads and mutations fail at the API and foreign-key boundaries. | Implemented for current integration operations. Product identity and membership are external dependencies. |
| Keep actions human-controlled | A person reviews and applies any suggested change. | Product requirement for the future analysis flow. |

No adoption or investigation-time targets are established in the checked-in brief.
