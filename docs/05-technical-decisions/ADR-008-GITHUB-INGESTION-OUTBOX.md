# ADR-008 — Scope webhook credentials and use receipts as the outbox

Date of evidence: 2026-12-09  
Status: Accepted implementation on the feature working tree

## Context and problem

A GitHub repository can be connected to multiple DevOpsAI organizations. A signed event needs one explicit tenant destination. PostgreSQL and Redis have independent failure modes, so a successful intake cannot depend on immediate queue publication.

## Alternatives considered

A single shared webhook secret would authorize deliveries across connection destinations. A separate outbox table would require an additional write and retention policy. Synchronous Redis publication would leave an ambiguous result when either service failed after the database transaction.

## Decision and reasons

Derive one signing secret per connection UUID from an independent API master key. Verify the raw bytes and resolve the signed repository ID and name against that active connection. Record the event, run projection and pending dispatch together on the existing event model. Keep the PostgreSQL terminal state authoritative and reuse the same BullMQ job ID during recovery.

## Trade-offs and consequences

Provision a webhook secret per connection. Rotating the master requires updating all derived secrets. The dispatcher can take one lease interval to revisit a claimed receipt. Redis can run a job more than once after a stall or data loss, while the row lock and durable outcome preserve one logical result. This does not provide atomic external side effects.

See [webhook design](../01-architecture/WEBHOOK-ARCHITECTURE.md) and [queue design](../01-architecture/QUEUE-AND-WORKER.md).
