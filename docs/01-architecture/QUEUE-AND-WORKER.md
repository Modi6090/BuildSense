# Workflow queue and worker

The existing BullMQ queue is `pipeline-analysis`. Its Phase 2 job name is `workflow-event`. The webhook transaction persists the receipt, run projection and initial `dispatchAvailableAt` together. The existing receipt is the outbox record. The API does not require Redis, so an accepted receipt survives a Redis outage.

A worker-side dispatcher scans due rows in bounded batches and claims each with a 30-second compare-and-set lease. A restarted dispatcher can reclaim it when the lease expires. The deterministic Redis job ID is `workflow-<webhook-event-uuid>`. Only the receipt UUID travels in the job. PostgreSQL remains authoritative even after Redis job retention expires.

The consumer locks the pending receipt, validates its payload, and locks the tenant-linked active repository. It applies the same monotonic workflow run projection as intake. It clears the pending marker and records the outcome in the same transaction. BullMQ retries transient failures with bounded attempts and exponential backoff. Permanent payload and repository errors are recorded in PostgreSQL. A reconciler persists a terminal BullMQ failure even if the original worker process exited. Completed Redis jobs have bounded age and count retention. Failed Redis jobs remain for inspection.

| Check | Signal |
| --- | --- |
| Worker HTTP health | Redis ping. When processing is enabled, also requires consumer connection and a recent successful dispatch check. |
| Pending or leased | `dispatchAvailableAt` holds the next eligible time. |
| Published | `dispatchedAt` records observed publication or consumption. |
| Success | `processedAt` is set. |
| Terminal failure | `failedAt` and `failureCode` are set. |

On SIGTERM or SIGINT the dispatcher stops taking new batches and the worker waits for active jobs before closing connections. If a process is killed, BullMQ can recover stalled jobs and the outbox remains available for reconciliation. The consumer performs database updates only. It does not fetch logs or perform analysis.

Use the [environment reference](../07-infrastructure-and-deployment/ENVIRONMENT-CONFIGURATION.md) for setup and [test strategy](../06-testing-and-quality/TEST-STRATEGY.md) for disposable fixtures.
