# Phase 4 QA

## Phase 3 exit gate

| Gate | Evidence |
| --- | --- |
| Connected and persisted repositories | PostgreSQL repository lifecycle tests and accepted OAuth connection in SES-010 |
| Run discovery and persisted status | Pipeline integration and live failed run in SES-010 |
| Job history, collected logs and worker access | Live collection and AES-GCM authenticated decryption in SES-010 |
| Duplicate events | Signed webhook integration and live replay in the Phase 2 QA report |
| Background retry and reconciliation | BullMQ integration and receipt-recovery tests |
| Tenant isolation | Repository, webhook and monitoring integration tests |
| Complete monitoring pipeline integration | Disposable Redis and PostgreSQL pipeline with mocked GitHub, complemented by SES-010 staging evidence |

VERIFIED 45 Node tests passed without skips before implementation. Nine baseline migrations applied with no drift. Git records the Phase 3 baseline as 4194185. No migration was applied to the active database.

## Phase 4 checks

Use disposable PostgreSQL 17 and Redis 7 loopback ports, with the database and Redis test variables defined in CI. Reproduce with:

```bash
pnpm db:generate
pnpm db:validate
pnpm typecheck
pnpm --filter @devopsai/database exec prisma migrate deploy
pnpm --filter @devopsai/database exec prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts apps/worker/src/*.test.ts
```

VERIFIED the additive migration applied with no drift. In a disposable transaction, dropping the analysis table and the two new indexes preserved workflow jobs and runs. Rolled back the test transaction. VERIFIED both FastAPI unit tests passed in a temporary environment using requirements-dev.txt.

An earlier regression reproduced the existing receipt worker SIGTERM timeout. A second run passed that test and exposed the analysis insert-time race in [BUG-017](../04-engineering-journal/bugs/BUG-017-ANALYSIS-DUE-TIME.md). The integration test checks durable retries after 429 and 503, an invalid result, successful job exclusion, input deduplication, dropped queue recovery, stale lease rejection and authorized result reads.

VERIFIED final regression passed 55/55 Node tests with zero skips. Prisma generation and validation, TypeScript including the dashboard, and the transactional migration inverse passed. Prisma reported no drift after the inverse test rolled back. The prior SIGTERM timeout did not recur in the final suite. TypeScript, the six model tests and the isolated queue integration passed again after the final citation schema change and the ES2023 test compatibility adjustment.

## Live scope

Deterministic tests use fake provider responses and require no paid requests. Initial Ollama smoke against an installed local model and synthetic evidence exceeded its 60-second request deadline. The worker now supports a bounded configurable deadline. Subsequent synthetic calls with qwen2.5:0.5b returned contradictory confidence or no evidence citation. The validator rejected both. The provider schema now constrains cited line numbers to the selected evidence and requires at least one citation. No live repository log was sent to a model during implementation.

[Phase 3 live staging run](../04-engineering-journal/sessions/SES-010-FAILED-RUN-ACCEPTANCE.md) · [Milestones](../03-milestone-reports/P04-M01-M08-FAILURE-ANALYSIS.md)

VERIFIED final Ollama synthetic smoke with qwen2.5:0.5b. Completed in approximately 57 seconds with category test, confidence 0.6 and cited lines 1–3. It produced no suggested fixes for this fixture. The response passed runtime validation. The live follow-up below covers the prior intentional-exit fixture.

## Live staging follow-up

VERIFIED live failed-job ingestion through local Ollama, persisted analysis and tenant-scoped reads in staging. A separate synthetic assertion produced a grounded test diagnosis. A subsequent fixture is recorded below. See [SES-012](../04-engineering-journal/sessions/SES-012-PHASE-4-STAGING.md) for per-fixture results and cleanup.

## Live assertion fixture

VERIFIED the live GitHub assertion fixture reached the tenant-scoped analysis API with category test and a citation for the HTTP 200 versus 404 assertion. The installed model missed the route mismatch and returned no fixes. The completed follow-up is recorded below. See [SES-013](../04-engineering-journal/sessions/SES-013-PHASE-4-ASSERTION.md) for evidence and scope.

## Retained-run diagnosis and fix

VERIFIED the retained GitHub run diagnosed /health versus /healthz and proposed updating the test URL if /healthz is the intended route while preserving the 404 fallback. Analyzer v2 retains command context and uses a narrow literal route diagnostic. The final result passed through the authorized API and dashboard proxy. The final answer used executable fixture evidence without a model call. See [SES-014](../04-engineering-journal/sessions/SES-014-PHASE-4-ROUTE-DIAGNOSIS.md) for the comparison with local models, the OAuth fallback, and the fixture verification.

VERIFIED 11 focused evidence and model tests, TypeScript, and the final isolated regression with 57 Node tests passed and zero skips. Prisma migrations applied with no drift. An earlier concurrent run observed the existing webhook SIGTERM timeout and a transient BullMQ attempt-count assertion. Both passed in the clean rerun.

The [SES-015](../04-engineering-journal/sessions/SES-015-ANALYZER-V2-REVIEW.md#app-authenticated-replay-passed) reproduced the same route diagnosis, citations and suggested fix using the connected application OAuth credential. The app-authenticated staging replay passed.

## Log lifecycle and restore drill

VERIFIED the opt-in log expiry and versioned rotation implementation. All 60 regression tests passed, and a disposable PostgreSQL backup restored and decrypted successfully before and after rotation. Next apply the rollout runbook to the actual staging backup and secret configuration. See [SES-016](../04-engineering-journal/sessions/SES-016-LOG-LIFECYCLE.md) for scope and commands.

## Release rehearsal and model quality

VERIFIED commit b90bed7 and a successful local backup and encrypted-keyring rehearsal. Two fresh local compiler and assertion failures returned useful model examples that passed the original commands, although the diagnoses were generic and both calls exceeded the default deadline. Deployment-specific storage and broader live GitHub quality checks remain open. See [SES-017](../04-engineering-journal/sessions/SES-017-PHASE-4-RELEASE-REHEARSAL.md) for evidence and remaining rollout checks.
