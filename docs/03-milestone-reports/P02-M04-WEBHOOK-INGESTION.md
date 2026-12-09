# P02-M04 — Webhook ingestion

Implemented raw-byte HMAC verification with per-connection signing secrets, validated tenant routing and workflow snapshots, and atomic delivery and run persistence. The delivery UUID is globally unique. Duplicate deliveries from the same connection return success. The run projection preserves separate attempts and rejects stale status changes.

The milestone gate passed against disposable PostgreSQL 17 using signed HTTP fixtures. Checks covered invalid, missing and malformed signatures, body changes, unsupported events and ping, invalid JSON and headers, unknown and disconnected connections, cross-tenant signatures and delivery IDs, concurrent duplicates, and retained workflow history. Five migrations applied with zero schema drift.

See the [API reference](../API.md#github-webhooks), [webhook architecture](../01-architecture/WEBHOOK-ARCHITECTURE.md), and [QA report](../PHASE_2_QA_REPORT.md).
