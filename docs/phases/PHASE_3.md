# Phase 3 — Pipeline monitoring and log collection

2026-12-13 · feature/phase-2-github-integration · working tree based on dd001ac

**Staging acceptance passed.** [SES-010](../04-engineering-journal/sessions/SES-010-FAILED-RUN-ACCEPTANCE.md) · Phase 3 staging acceptance passed. VERIFIED the connected OAuth app collected an intentionally failed GitHub Actions job, with encrypted storage and all five metadata reads direct and through Next.js. Next define Phase 4 redaction, evidence selection, retention and key rotation.

## Original implementation checkpoint
 The previous checkpoint held Phase 3 for Phase 2 verification. The [exit report](../PHASE_2_QA_REPORT.md#phase-3-preimplementation-gate--2026-12-13) and the earlier signed delivery and duplicate replay now cover that gate. No AI analysis runs here.

## Objective and architecture

Maintain a tenant-scoped history of GitHub Actions run attempts, their jobs and bounded log evidence. See [ADR-010](../05-technical-decisions/ADR-010-MONITORING.md), [schema](../DATABASE.md#phase-3-persistence), [architecture](../ARCHITECTURE.md#phase-3-processing) and [security](../SECURITY.md#actions-monitoring).

| Milestone | Implementation and tests |
| --- | --- |
| 1. Discovery | [Actions client](../../apps/worker/src/actions.ts) uses active tenant connections, API pagination, scoped token decryption and numeric repository validation. Two initial tests passed. |
| 2. Synchronization | [Monitor](../../apps/worker/src/monitor.ts) reuses workflow snapshots and the monotonic run upsert. Fetch each attempt and paginated jobs. Four cumulative discovery and monitoring tests passed. |
| 3. Logs | [Collector](../../apps/worker/src/collect.ts) streams a bounded prefix and encrypts it. Four initial tests passed. Live download returned 403. |
| 4. Background work | [Scheduler and consumer](../../apps/worker/src/pipeline.ts) use the existing worker process. Two integration/configuration tests passed. |
| 5. Read API | [Router](../../apps/api/src/monitoring.ts) exposes [five endpoints](../API.md#monitoring-reads) via existing organization authorization and dashboard proxy. One database integration test exercised all five. |
| 6. Regression | See [QA](#qa). Separate live verification of a successful log download is pending. |

## Queue behavior

The existing signed webhook handler commits an attempt and receipt without contacting Actions. A new attempt defaults to immediately due. Every five seconds the worker scans active repositories, pending attempts and eligible completed jobs. It enqueues discover, monitor and collect tasks on actions-monitoring with deterministic type and local UUID identifiers. Payloads contain only IDs. PostgreSQL remains authoritative when Redis loses work. Finished queue entries are removed. A due record can be scheduled again after interruption.

Fetch 30 items per provider page. Follow pagination by incrementing the persisted page number on a fixed API host. Repository discovery restarts five minutes after the last page. Active attempts poll every minute. Terminal attempts stop after job reconciliation. Reruns have distinct attempt numbers. Pending logs are eligible immediately upon job completion.

Use two consumers per worker process via concurrency 2 and a shared 30-task/minute limiter. Retry transient failures with the existing exponential backoff settings. Retry-After and rate reset pause processing and defer the resource. Exhausted transient errors defer five minutes. Access errors defer one hour. Missing logs and rejected redirects stop collection for that job. A temporary signed URL expiration retries through the original GitHub endpoint. The worker emits structured lifecycle events and persists sanitized error categories.

## Activation

The development stack was left untouched. Apply the migration before starting the new services. Back up PostgreSQL and the keys privately. The following commands assume Compose and a populated ignored root .env. Use a separate random 32-byte hex value for ACTIONS_LOG_KEY, generated once in a private environment. Keep it separate from GITHUB_TOKEN_ENCRYPTION_KEY. Set WORKFLOW_QUEUE_ENABLED=true and ACTIONS_MONITORING_ENABLED=true. Enabling this scans every active connection. Verify authorization for those repositories first.

```bash
docker compose up -d --wait postgres redis
docker compose --profile app build api worker dashboard
docker compose --profile app run --rm --no-deps api pnpm --filter @devopsai/database exec prisma migrate deploy
docker compose --profile app up -d --wait api worker dashboard
bash infrastructure/ngrok/start.sh
```

Use an authorized test account with Actions log access. The current OAuth App can request broad repo permissions via GITHUB_OAUTH_PRIVATE_REPOSITORIES=true and renewed browser authorization. Review the access grant before doing so. Repository or organization policies may also restrict log downloads. See [GitHub workflow jobs](https://docs.github.com/en/rest/actions/workflow-jobs) and [workflow runs](https://docs.github.com/en/rest/actions/workflow-runs). Disable ACTIONS_MONITORING_ENABLED and recreate API and worker to stop new monitoring without dropping data.

## QA

VERIFIED on Node 24.20.0, pnpm 10.34.9, disposable PostgreSQL 17 and Redis 7. Applied the eight existing migrations, then [20261213010000_monitoring](../../packages/database/prisma/migrations/20261213010000_monitoring/migration.sql) using Prisma migrate deploy. Prisma migrate diff reported no drift. Used the disposable URLs and environment variables from [CI](../../.github/workflows/ci.yml). Never point the integration tests at shared data.

```bash
node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts apps/worker/src/*.test.ts
pnpm db:validate
pnpm typecheck
pnpm test
docker compose --profile app config --quiet
(cd apps/ai-engine && python -m unittest discover -s tests)
```

VERIFIED pnpm build completed and the generated Next.js rewrite matched all five monitoring paths. No browser integration was exercised.

Combined Node suite passed 45/45 with zero skips, including 13 new tests. Default workspace tests passed separately with environment-dependent checks skipped. Typecheck, schema validation and Compose configuration passed. FastAPI passed 2/2 in a temporary environment with requirements-dev.txt outside the sandbox. A sandboxed repeat stalled and was stopped. The earlier Phase 2 shutdown timeout did not recur in either full rerun.

The new deterministic tests cover provider errors, rate limits, pagination, attempt identity, failed and cancelled jobs, encrypted storage, bounded streams, untrusted redirects, duplicate scheduling, lost queue entries, real BullMQ retries, inactive repositories, unauthenticated access and cross-tenant reads. Existing receipt-worker crash tests ran. A forced process kill during a Phase 3 download was not exercised.

## Live evidence and remaining work

Final follow-up — [SES-010](../04-engineering-journal/sessions/SES-010-FAILED-RUN-ACCEPTANCE.md) · Phase 3 staging acceptance passed. VERIFIED the connected OAuth app collected an intentionally failed GitHub Actions job, with encrypted storage and all five metadata reads direct and through Next.js. Next define Phase 4 redaction, evidence selection, retention and key rotation.

Earlier follow-up — [SES-009](../04-engineering-journal/sessions/SES-009-LIVE-COLLECTION.md) · VERIFIED live collection and all five metadata reads passed in staging using CLI authorization on a successful job. The connected OAuth app still received HTTP 403 for logs. Next confirm app access and repeat with an approved failing workflow.

### Initial probe

VERIFIED read-only provider check for the designated test connection. The new parsers accepted one run, attempt 3 and one job. Log retrieval returned HTTP 403, categorized as permission. The existing token lacked repo scope and the rate limit was not exhausted. The provider did not issue a redirect. No raw logs or credentials were printed. No live Phase 3 database writes, successful signed storage download or deployed dashboard monitoring reads were verified.

The staging follow-up above closed the original permission and log collection checks. The observed storage hostname passed the existing allowlist. The first 256 KiB may omit the failure tail. Discovery observes the latest attempt returned by the runs API and retains previous observed attempts. It does not reconstruct every missed historical rerun. Large histories increase sweep latency. A rate limit pauses the shared monitoring queue. Define retention, redaction, key rotation and safe evidence selection before Phase 4.
