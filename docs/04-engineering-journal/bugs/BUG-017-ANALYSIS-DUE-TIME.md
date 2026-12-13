# BUG-017 — Newly inserted analysis missed its first dispatch scan

During the Phase 4 regression, the integration test saw two persisted analysis rows and an empty BullMQ waiting list. The scheduler captured a cutoff before insertion, while PostgreSQL assigned a later default due time. The next timer cycle would enqueue the rows, but the scheduling function did not reliably dispatch its new rows in the same pass.

Use the scheduler's cutoff as availableAt when inserting a new analysis. Concurrent scheduler calls still share the composite input uniqueness and deterministic BullMQ job ID.

The [integration test](../../../apps/worker/src/analysis-queue.test.ts) checks same-pass enqueue after concurrent scheduling, recovery from a dropped job and idempotency. See [Phase 4 QA](../../phases/PHASE_4_QA_REPORT.md) for run results.
