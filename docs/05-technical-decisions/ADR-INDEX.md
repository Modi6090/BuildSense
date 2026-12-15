# Architecture decision records

| ADR | Decision | Status |
| --- | --- | --- |
| [ADR-001](ADR-001-WORKSPACE.md) | Use pnpm workspaces and native TypeScript execution | Accepted, documented |
| [ADR-002](ADR-002-POSTGRESQL.md) | Use PostgreSQL with Prisma migrations | Accepted implementation, reconstructed rationale |
| [ADR-003](ADR-003-REDIS-BULLMQ.md) | Establish Redis and BullMQ queue boundary | Accepted scaffold, reconstructed rationale |
| [ADR-004](ADR-004-COMPOSE.md) | Use Compose with private local service networking | Accepted, documented |
| [ADR-005](ADR-005-TENANT-PERSISTENCE.md) | Enforce tenant consistency and integration identities in SQL | Accepted, documented |
| [ADR-006](ADR-006-TRUSTED-GATEWAY.md) | Authorize organization at the gateway and bind OAuth state | Accepted, documented |
| [ADR-007](ADR-007-REPOSITORY-CONNECTIONS.md) | Check explicit GitHub access before connecting | Accepted implementation in the feature working tree |
| [ADR-008](ADR-008-GITHUB-INGESTION-OUTBOX.md) | Scoped webhook signatures and durable receipt outbox | Accepted implementation |

The date identifies the commit or working-tree evidence. Original decision dates and alternative evaluations are recorded only where available. Use the [ADR template](../templates/ADR-TEMPLATE.md) for future decisions.

Dedicated decisions for the future CI/CD pipeline, AI model, and observability stack remain open. Existing health and sanitized structured logs are described in the [backend architecture](../01-architecture/BACKEND-ARCHITECTURE.md).

[ADR-009 — Managed repository hooks](ADR-009-MANAGED-HOOKS.md)

[ADR-010 — Actions monitoring and log storage](ADR-010-MONITORING.md)

[ADR-011 — Local failure analysis](ADR-011-FAILURE-ANALYSIS.md)

[ADR-012 — Analysis retention and log key rotation](ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md)

[ADR-013 — Read-only analytics over observed attempts](ADR-013-READ-ONLY-ANALYTICS.md)
