# P02-M03 — Repository management

**Status: implemented locally.** The observed branch is `feature/phase-2-github-integration` at `6dfe1f5` with uncommitted Milestone 3 changes.

- [x] Paginate repositories accessible to the selected tenant account.
- [x] Verify explicit provider access before connecting and enforce uniqueness under concurrency.
- [x] Soft-disconnect by tenant and preserve receipts and workflow run history on disconnect and reconnect.
- [x] Handle invalid and revoked credentials, permission failures and rate limits.
- [ ] Exercise all endpoints with the live gateway and a non-production GitHub account.

**VERIFIED** in the working tree: [routes](../../apps/api/src/repositories.ts), [store](../../apps/api/src/repository-store.ts), [tests](../../apps/api/src/repositories.test.ts), and [metadata migration](../../packages/database/prisma/migrations/20261208000200_repository_metadata/migration.sql). The migration leaves new fields nullable for existing rows. See the [API reference](../API.md#github-repositories) for request semantics.

A prior recorded verification ran 15 tests with PostgreSQL and mocked GitHub, applied four migrations, and found zero schema drift. Verification scope and current reruns are captured in [test results](../06-testing-and-quality/TEST-RESULTS.md). See [ADR-007](../05-technical-decisions/ADR-007-REPOSITORY-CONNECTIONS.md) for trade-offs.
