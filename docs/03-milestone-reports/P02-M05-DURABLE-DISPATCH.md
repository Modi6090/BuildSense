# P02-M05 — Durable workflow dispatch

Implemented the PostgreSQL receipt outbox, leased polling, deterministic BullMQ publication and idempotent processing. A job contains only its durable receipt UUID. The consumer records outcome and workflow state in one transaction. Transient failures retry with exponential backoff. Permanent errors and exhausted jobs are visible in PostgreSQL.

The milestone gate passed seven Node test cases using disposable PostgreSQL and Redis. It verified publishing and deterministic IDs, recovery before and after Redis insertion, retries, terminal recording, a killed worker, and graceful SIGTERM. See [worker architecture](../01-architecture/QUEUE-AND-WORKER.md) and the [QA report](../PHASE_2_QA_REPORT.md).
