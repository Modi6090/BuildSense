# P02-M06 — Phase 2 acceptance

Acceptance verifies the actual local API-to-PostgreSQL-to-Redis-to-worker path with synthetic signed GitHub deliveries. It also re-runs the OAuth and repository suites and exercises controlled failure and crash scenarios.

The [Phase 2 QA report](../PHASE_2_QA_REPORT.md#current-phase-2-verification) owns the results and acceptance status. A live GitHub run needs an authorized non-production OAuth App and repository, a membership-aware gateway, and a public HTTPS webhook route.
