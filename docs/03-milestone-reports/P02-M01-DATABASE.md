# P02-M01 — GitHub persistence

**Status: implemented.** Establish a durable tenant boundary before handler work.

- [x] Add GitHub accounts, repository connections, webhook receipts and workflow run attempts.
- [x] Enforce tenant-linked foreign keys and stable provider identities.
- [x] Reserve dispatch and disconnection timestamps for subsequent runtime milestones.

**VERIFIED** in `6dfe1f5`: the [migration](../../packages/database/prisma/migrations/20261208000000_github_integration/migration.sql) and [schema](../../packages/database/prisma/schema.prisma) define those invariants. [ADR-005](../05-technical-decisions/ADR-005-TENANT-PERSISTENCE.md) describes the choice.

**REPORTED** in [TASK_STATE](../../TASK_STATE.md): an upgrade seeded an existing organization before the integration migration, preserved it, and passed live drift, uniqueness, and tenant-link checks. The temporary verification script is historical and is unavailable in the repository.
