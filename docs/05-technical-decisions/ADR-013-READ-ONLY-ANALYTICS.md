# ADR-013 — Read-only analytics over observed attempts

**Accepted for Phase 5, 2026-12-15.**

## Decision

Aggregate workflow attempts and existing retained diagnoses in PostgreSQL. Scope every source read to the authenticated organization and active connections. Use a repeatable-read snapshot for related dashboard values, a bounded UTC date window, and a targeted expression index. Infer recurrence from distinct attempts sharing a normalized root cause or known error code in the same repository and category.

Use the latest analysis version for a job's current excerpt digest before judging completion. Preserve existing retention semantics by reading analysis records on demand. This also keeps Phase 5 read traffic out of the worker and model.

## Alternatives and trade-offs

Precomputed counters or materialized views would accelerate repeated reads at higher volume. They would require repair for out-of-order webhooks, reruns, corrected analyses and retention. Application-side aggregation would move more retained data over the database connection and encourage per-repository reads. SQL aggregates keep row transfers small and preserve source consistency. Query latency still grows with observed attempts and analyzed jobs in the selected period.

Semantic clustering could group differently worded causes but would add model cost and introduce uncertain merges. Exact normalization and a limited code vocabulary favor reproducible counts and straightforward investigation.

See the [scoring formula](../phases/PHASE_5.md#repository-health-formula) and [database reference](../DATABASE.md#phase-5-analytics).
