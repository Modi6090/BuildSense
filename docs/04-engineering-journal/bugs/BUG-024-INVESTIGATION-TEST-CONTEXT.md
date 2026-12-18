# BUG-024 — Nested test registration stalled the HTTP regression

**2026-12-18.** The first focused run applied all 12 migrations and reported zero drift, then stalled after the failure-trends test. The new nested investigation subtest was awaited on the parent context from inside a running sibling. Node queued the sibling behind the test that was awaiting it. Register the subtest on the currently running recurrence test context. The next full regression passed 71 tests with zero failures or skips.

See [analytics tests](../../../apps/api/src/analytics.test.ts) and [Phase 8 QA](../../phases/PHASE_8_QA_REPORT.md).
