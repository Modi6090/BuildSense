# ADR-010 — Monitoring and log storage

Accepted 2026-12-13. Reconcile active repositories periodically, using the existing webhook transaction for immediate run status. Keep scheduling state in PostgreSQL and bounded, deterministic tasks in BullMQ. Fetch jobs by attempt to preserve reruns. Only the worker decrypts credentials for these requests.

## Storage decision

Persist an encrypted prefix of at most 256 KiB per job in a nullable PostgreSQL bytea column. The job primary key locates the blob. Bind AES-GCM to tenant and job with an independent operator-provided key. Store length, truncation, digest and collection status alongside it. A single conditional update prevents partial writes. Metadata queries must explicitly omit bytes. A filesystem requires volume coordination, object storage introduces another service. PostgreSQL increases backup size. Define retention and key rotation before production scale. Phase 4 must decrypt in a trusted worker and redact before analysis.

## Migration plan

Extend workflow_runs with nullable discovery fields and due times. Add one jobs table with a composite tenant, repository and run FK and provider identity uniqueness. Add repository discovery cursor, next poll and error code. Existing rows remain eligible for reconciliation. Apply before enabling worker monitoring. Rollback by disabling polling and reverting services while retaining data.
