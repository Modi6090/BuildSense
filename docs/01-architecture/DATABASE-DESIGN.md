# Database design

The [Prisma schema](../../packages/database/prisma/schema.prisma) defines the durable model. [Migration and field details](../DATABASE.md) cover the organization baseline, integration tables, OAuth state, and nullable repository metadata.

| Invariant | Mechanism |
| --- | --- |
| Tenant-consistent relationships | Composite organization-and-parent keys on account, repository, event and run links. API queries additionally scope the caller. |
| Stable connection identity | Unique organization and GitHub repository ID. Soft disconnection updates a timestamp. Reconnection restores the same row. |
| One webhook receipt identity | Unique GitHub delivery UUID in the schema. Ingestion logic is planned. |
| Distinct reruns | Repository, GitHub run ID, and attempt scope the workflow run identity within a tenant. |
| Single-use OAuth state | One conditional delete claims an unexpired row with a matching browser digest. |

Use [database setup](../07-infrastructure-and-deployment/DATABASE-SETUP.md) to apply migrations and [ADR-005](../05-technical-decisions/ADR-005-TENANT-PERSISTENCE.md) for reasoning.
