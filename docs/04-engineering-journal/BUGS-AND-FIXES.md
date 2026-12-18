# Bugs and fixes

Dates and messages below are preserved where available. Severity is a retrospective assessment of development or verification impact.

| ID | Affected area | Status |
| --- | --- | --- |
| [BUG-001](bugs/BUG-001-DOCKER-SOCKET.md) | Docker daemon permissions | Resolved for approved runs |
| [BUG-002](bugs/BUG-002-PRISMA-ENV.md) | Prisma environment loading | Fixed with workspace configuration |
| [BUG-003](bugs/BUG-003-NEXT-BUILD-RACE.md) | Next.js build output | Resolved by serial execution |
| [BUG-004](bugs/BUG-004-FASTAPI-ENV.md) | Python test interpreter | Resolved in isolated QA environment |
| [BUG-005](bugs/BUG-005-PHASE-REF.md) | Acceptance revision | Ref identified. Full phase acceptance pending. |
| [BUG-006](bugs/BUG-006-WORKSPACE-INSTALL.md) | Dependency resolution | Resolved in clean frozen install, reported |
| [BUG-007](bugs/BUG-007-POSTGRES-READINESS.md) | PostgreSQL initialization race | Resolved in QA |
| [BUG-008](bugs/BUG-008-UUID-FIXTURE-TYPES.md) | TypeScript OAuth fixtures | Resolved in committed suite |
| [BUG-009](bugs/BUG-009-GIT-METADATA.md) | Git metadata access | Readable in the current checkout |
| [BUG-010](bugs/BUG-010-MANAGED-NETWORK.md) | Managed socket access | Environment-specific workarounds verified |
| [BUG-011](bugs/BUG-011-PRISMA-P1001.md) | Host database connectivity | Historical target failure unresolved in that environment |
| [BUG-012](bugs/BUG-012-BULLMQ-QA-TIMER.md) | Redis fixture isolation | Resolved in QA |
| [BUG-013](bugs/BUG-013-NODE-DEPENDENCY-ADVISORIES.md) | Direct dependency advisories | Critical finding remediated |
| [BUG-014](bugs/BUG-014-PRISMA-DOCKER-DOWNLOAD.md) | Docker Prisma engine download | Docker build remediation |

No standalone Compose YAML defect or Redis configuration defect is established by the reviewed records. The Redis outage in QA was an intentional [experiment](EXPERIMENTS.md).

Use the [bug report template](../templates/BUG-REPORT-TEMPLATE.md).

[BUG-015 — Prisma migration permissions in Docker](bugs/BUG-015-PRISMA-READ.md) · Resolved

[BUG-016 — Delivery ID precision](bugs/BUG-016-DELIVERY-ID.md) · Phase 2

[BUG-017 — Analysis dispatch timing](bugs/BUG-017-ANALYSIS-DUE-TIME.md)

[BUG-018 — Analysis command context](bugs/BUG-018-ANALYSIS-COMMAND-CONTEXT.md)

[BUG-019 — Node exception error codes](bugs/BUG-019-NODE-ERROR-CODE.md)

[BUG-020 — Worker QA retry and startup races](bugs/BUG-020-WORKER-QA-RACES.md)

[BUG-021 — Local dashboard API and hostname recovery](bugs/BUG-021-LOCAL-DASHBOARD-API.md)

- [BUG-022 — Investigation route stub](bugs/BUG-022-PHASE-8-STUB.md)
- [BUG-023 — Compose analysis environment](bugs/BUG-023-COMPOSE-ANALYSIS-ENV.md)
- [BUG-024 — Nested test context](bugs/BUG-024-INVESTIGATION-TEST-CONTEXT.md)
- [BUG-025 — Dependency advisories](bugs/BUG-025-DEPENDENCY-ADVISORIES.md)
- [BUG-026 — Default Compose environment](bugs/BUG-026-DEFAULT-COMPOSE-ENV.md)
