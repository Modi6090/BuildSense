# SES-015 — Analyzer v2 review and rollout defaults

2026-12-13 · Follow-up to the [retained-run verification](SES-014-PHASE-4-ROUTE-DIAGNOSIS.md).

Reviewed analyzer v2, its migration compatibility, provider response and sensitive metadata handling, evidence selection tests, and versioned persistence. The implementation stays additive within the existing Phase 4 schema. The earlier live replay verified a correct diagnosis and fix for the retained fixture using CLI authorization.

VERIFIED the connected app's existing credential received HTTP 401 from the retained GitHub job logs endpoint. The local database, API and dashboard were started for browser reauthorization. The API was temporarily configured to request the previous repo scope. User consent and a replay with the renewed app credential are the remaining checks at this checkpoint. No active database migration was applied.

Selected 30-day encrypted excerpt retention, 90-day analysis retention, 30-day backup retention, and 180-day log key rotation plus incident-triggered rotation. [ADR-012](../../05-technical-decisions/ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md) documents the implementation and restore checks required before production.

VERIFIED pnpm typecheck and the isolated 57-test Node regression with zero skips. Prisma applied all migrations and reported no drift. The fixture diagnosis was already verified through the trusted staging API and dashboard proxy using CLI authorization.

## Resume

Once the test organization reconnects, confirm HTTP 302 on the retained job logs endpoint with the app grant. Replay run 49112769047 in an isolated database and check that the result cites the route definition and recommends the contract-aware test URL change. Keep the original active database schema intact.

## App-authenticated replay passed

VERIFIED on analyzer v2 commit 5392ff0 after browser reconnection. The app's own OAuth credential returned HTTP 302 for job 151076123992 in [retained run 49112769047](https://github.com/Modi6090/aura_ecommerce/actions/runs/49112769047). The replay then used that credential to collect the 2,796-byte untruncated log in disposable PostgreSQL and Redis. The harness verified its digest, disabled the other fixture jobs in staging, and analyzed the retained job.

The result was completed with category test. Lines 33, 34, 37 and 44 supported the /health versus /healthz mismatch. The suggested fix aligned the test URL with the intended route and preserved the HTTP 404 fallback. The trust-boundary check rejected another tenant with HTTP 404. The authorized API and Next.js proxy returned identical results. The harness verified no model call for this literal route diagnosis. No workflow was triggered or modified.

Next implement expiry and staged key rollover from [ADR-012](../../05-technical-decisions/ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md) and perform a restore drill before production activation.
