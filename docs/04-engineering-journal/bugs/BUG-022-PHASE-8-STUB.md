# BUG-022 — Investigation route was unavailable

**2026-12-18.** The pre-existing working-tree import in analytics.ts contained an undefined `clear`, and the new route returned HTTP 501 unconditionally. The Phase 5 commit had no investigation route. Implemented filter validation, tenant-scoped repository lookup, shared current-digest signature SQL and deterministic database pagination. The new HTTP regression checks two distinct stored attempts, multiple matching jobs, stale versions, exact signatures and authorization.

See [API contract](../../API.md#recurring-failure-investigation-phase-8) and [Phase 8 QA](../../phases/PHASE_8_QA_REPORT.md).
