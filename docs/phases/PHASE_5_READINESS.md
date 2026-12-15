# Phase 5 — Repository audit and readiness assessment

## Decision and scope

The committed Phase 1–4 architecture has the data and tenant relationships required for read-only analytics. Proceed to M1 review when implementation is authorized. This audit made documentation changes only.

VERIFIED the current branch is `feature/phase-5-intelligent-analytics` at `66a653b`. The committed baseline has 11 SQL migrations. The working tree already contains uncommitted Phase 5 API, dashboard, test and index files, plus a workflow-history change. Those files were inspected and preserved. The [prior walkthrough and QA](PHASE_5_QA_REPORT.md) record work from the earlier implementation session. Keep the committed baseline and the existing working tree distinct when reviewing evidence.

## 1. Repository overview

| Area | Responsibility and evidence |
| --- | --- |
| Root | Node 24, pnpm 10 workspaces and TypeScript. Workspace scripts coordinate tests, type checking, builds and Prisma. [Root manifest](../../package.json) · [Workspace config](../../pnpm-workspace.yaml) |
| `apps/api` | Express health, GitHub OAuth, repository administration, webhook intake, monitoring and analysis reads. Clerk or a configured trusted gateway establishes organization context. [API entry point](../../apps/api/src/server.ts) · [Existing routes](../API.md) |
| `apps/worker` | BullMQ and Redis process webhook receipts on `pipeline-analysis`, discovery and encrypted collection on `actions-monitoring`, and diagnostic work on `failure-analysis`. PostgreSQL stores the durable receipt and work state. [Worker entry point](../../apps/worker/src/index.ts) · [Queue and worker architecture](../01-architecture/QUEUE-AND-WORKER.md) |
| `apps/dashboard` | Next.js, React, Tailwind and Clerk. Repository and webhook controls use same-origin API rewrites. The working tree also contains an analytics view and workflow history. [Dashboard manifest](../../apps/dashboard/package.json) · [Organization controls](../../apps/dashboard/app/account-controls.tsx) · [Rewrites](../../apps/dashboard/next.config.mjs) |
| `packages/*` | Config validation, Prisma client/schema/migrations, and shared contracts. [Schema](../../packages/database/prisma/schema.prisma) · [Shared contracts](../../packages/shared/src/index.ts) |
| Infrastructure and adjacent apps | Compose provisions PostgreSQL 17, Redis 7 and the application services. FastAPI is a separate health-tested service. The current diagnostic pipeline runs in the TypeScript worker. `clerk-nextjs/` has a separate manifest outside the workspace globs. [Compose](../../compose.yaml) · [CI](../../.github/workflows/ci.yml) · [FastAPI dependencies](../../apps/ai-engine/requirements.txt) · [Clerk example manifest](../../clerk-nextjs/package.json) |

## 2. Previous phase verification

| Phase | VERIFIED in source or Git | Runtime evidence and limits |
| --- | --- | --- |
| 1 · Foundation | `bf599b4` and `0ba1488` establish the workspace, service entry points, health checks, baseline migration, Compose and CI. | REPORTED earlier isolated Compose success and Python smoke. Fresh read-only checks for this audit are listed below. [Foundation report](../02-development-phases/PHASE-01-FOUNDATION.md) |
| 2 · GitHub integration | `6dfe1f5` through `dd001ac` contain OAuth with PKCE and one-time browser-bound state, encrypted account tokens, repository management, signed webhook intake, delivery deduplication and durable dispatch. [OAuth](../../apps/api/src/github-oauth.ts) · [Webhook router](../../apps/api/src/github-webhook.ts) · [Receipt worker](../../apps/worker/src/workflow-queue.ts) | REPORTED earlier fixture integration and live duplicate redelivery. No new GitHub deliveries were exercised in this audit. [Phase 2 QA](../PHASE_2_QA_REPORT.md) |
| 3 · Actions monitoring | `4194185` contains repository discovery, attempt-aware run and paginated job reconciliation, bounded encrypted log excerpts and tenant-scoped metadata reads. [Discovery](../../apps/worker/src/actions.ts) · [Monitoring](../../apps/worker/src/monitor.ts) · [Collection](../../apps/worker/src/collect.ts) · [Read router](../../apps/api/src/monitoring.ts) | REPORTED earlier PostgreSQL and Redis regression and live Actions log collection through the authorized OAuth app. Current live credentials and log permissions remain unverified. [Phase 3 report](PHASE_3.md) |
| 4 · Failure analysis | `12b882a` through `af9ff6a` contain redacted evidence selection, local model adapters, validation, leased analysis jobs, scoped result reads, retention and key rotation. [Analysis worker](../../apps/worker/src/analysis/queue.ts) · [Provider](../../apps/worker/src/analysis/provider.ts) · [Read router](../../apps/api/src/failure-analysis.ts) | REPORTED earlier end-to-end fixtures, app-authenticated replay and backup rehearsal. Production activation and model latency on a target host remain unverified. [Phase 4 QA](PHASE_4_QA_REPORT.md) · [Phase 4 handoff](../08-project-memory/PHASE-4-HANDOFF.md) |

## 3. Existing database architecture

| Analytics need | Source and coverage |
| --- | --- |
| Execution records and statuses | `WorkflowRun` stores one observed GitHub run attempt per organization, repository, provider run ID and attempt number. Status and conclusion distinguish incomplete attempts from finished outcomes. |
| Workflow and repository information | `WorkflowRun` carries nullable provider workflow ID and name, branch, trigger and commit context. `Repository` supplies internal ID, provider ID, owner, name and disconnect state. There is no separate workflow catalog or workflow rename history. |
| Failures and diagnoses | Run and job conclusions identify failed executions even when analysis is unavailable. `WorkflowJob` and versioned `FailureAnalysis` provide outcome and optional category, confidence, JSON diagnosis and advisory fixes. Composite foreign keys preserve organization, repository, run and job boundaries. |
| Timestamps | Runs have nullable provider start, creation and update times plus local creation/update. Jobs have nullable start and completion. Analysis timestamps describe analysis processing. Runs lack an exact provider completion field. |
| Organization and user ownership | Organization owns connections and data, and Clerk org ID is mapped to an internal organization ID. The gateway supplies trusted organization context where configured. `GitHubAccount.githubUserId` identifies the connected provider account. Pipeline executions have no per-user ownership or local membership model. |

## 4. Missing analytics capabilities and data gaps

The committed baseline lacks analytics aggregations, recurrence detection, a health formula and an insights dashboard. The working tree already provides the proposed six reads, UI and date/repository filters. It has no prior-period comparison mode. Fresh live staging and a representative load target remain open.

For both baseline and candidate, older unobserved reruns cannot be reconstructed from the stored attempts. Some attempts lack reliable start times or workflow identifiers. Root causes are retained text plus category, with no canonical fingerprint across repositories. Pending, insufficient and expired results limit analytical coverage. Duration based on the run's provider update time is approximate. Expose sample counts and preserve null for unavailable rates.

## 5. Proposed database changes

Reuse existing relationships and compute aggregates from observed records. Count attempts by `WorkflowRun.id`; select the highest analysis version for each job's current digest before checking completion. Avoid duplicate tables, rollups and backfills in the initial release.

The existing uncommitted [migration candidate](../../packages/database/prisma/migrations/20261215000000_analytics_attempt_window/migration.sql) proposes a concurrent index on organization, `COALESCE(started_at, github_created_at, created_at)`, and repository. Review it using a populated disposable database and compare execution plans before approval. Verify index validity directly in PostgreSQL because Prisma's schema omits expression indexes. Keep exact completion timestamps, a workflow catalog, and durable fingerprints as separate proposals if observed requirements justify them.

## 6. Proposed API endpoints

Use additive read-only routes under `GET /api/analytics`. Keep monitoring, job, webhook and OAuth contracts in place. Reuse the [candidate contract](../API.md#phase-5-analytics), including inclusive UTC dates, one optional active repository UUID, zero-filled daily output and no-store responses.

| Path | Planned result |
| --- | --- |
| `/overview` | Repository options, headline stats, daily series, health, recurring groups and retained insights |
| `/pipelines` | Counts by outcome, decisive success rate, average and P95 elapsed seconds, duration sample count |
| `/failure-trends` | Daily failed attempts and category totals with coverage caveats |
| `/recurring-failures` | Distinct attempt counts for normalized root causes or recognized error codes, plus preventive guidance |
| `/repository-health` | Descriptive score, component rates, denominators and recent sample coverage |
| `/insights` | Bounded, retained diagnosis summaries and advisory recommendations |

## 7. Proposed dashboard architecture

Keep the existing Next.js application, Clerk organization switcher and responsive Tailwind components. Fetch a single overview through the same-origin rewrite. Render metric cards, outcome and trend charts with accessible daily values, health components, recurrence and advisory insights. Clear stale results when organization or filters change. Add a prior equal-length period comparison after validating single-period results, with the same repository filter, UTC boundaries and visible denominators. The existing endpoints can serve both periods without a new route.

## 8. Security considerations

Resolve tenant identity using the existing Clerk administrator check or the configured trusted gateway. Apply the tenant predicate and active connection constraints at each query, including both periods of a comparison. Use parameterized SQL and apply organization, repository, run and job identity to joins. Use 403 when organization access is missing and 404 for inaccessible repository filters. Bound date ranges, reject invalid and duplicated parameters, and return no-store responses. Project only approved summary and advisory fields. Treat diagnosis text as untrusted display text. The analytics read path needs no access to OAuth tokens, ciphertext, raw logs, or provider credentials.

## 9. Testing strategy

- Unit test UTC boundaries, leap days, invalid/duplicate filters, denominator rules, empty periods, comparison alignment and health weights.
- Use disposable PostgreSQL and Redis to verify clean migration history, tenant isolation, distinct reruns, stale versions and digests, multiple jobs per attempt, retention, empty data and API contract compatibility. Verify the candidate index on an upgrade fixture with existing rows and record `EXPLAIN (ANALYZE, BUFFERS)` before and after.
- Verify the Next.js production build and browser states for signed-out, authorized, empty, filtered and error cases. Check mobile layout and organization switching. Keep fixture evidence separate from live Clerk and GitHub tests.
- In authorized staging, reconcile a successful attempt and two failed attempts with a repeated cause against GitHub and PostgreSQL. Verify a second organization cannot read the first organization's repository. Measure overview latency at a defined workload with recorded date windows and sample counts.

## 10. Ordered implementation plan

| Milestone | Deliverable and exit criterion |
| --- | --- |
| M1 · Analytics database readiness | Review the existing attempt-date rule and candidate index. Run before-and-after explain plans on a populated disposable Phase 4 baseline. Confirm the approved migration preserves rows and existing relationships. |
| M2 · Pipeline statistics API | Review or implement tenant-scoped totals, daily series and sampled duration. Reconcile counts and rates with a seeded baseline. |
| M3 · Failure trend analytics | Separate all failed attempts from the analyzed subset and verify daily and category totals against known outcomes. |
| M4 · Recurring failure detection | Count distinct attempts with a shared normalized cause or recognized code, and verify version, digest and retention behavior. |
| M5 · Repository health scoring | Verify the [deterministic weighted formula](PHASE_5.md#repository-health-formula), component availability and no-data behavior. |
| M6 · AI insights dashboard | Review the existing draft UI and verify same-origin reads, responsive layouts and safe rendering of advisory text. |
| M7 · Filters and comparisons | Verify existing date/repository filters and add a bounded prior-period comparison with stable denominator behavior. |
| M8 · Integration tests and QA | Run disposable integration, authorization, browser and performance suites, then record separate authorized live staging acceptance. |

**Exact next implementation step.** Once authorized, start M1 by comparing the concurrent index candidate and the attempt-date predicate on a populated disposable PostgreSQL 17 database restored from the 11-migration baseline. Save the before/after plans and confirm row counts before deciding whether to adopt the existing migration.

## M1 follow-up

VERIFIED the populated upgrade, original row contents, and before/after plans. Keep the candidate migration for Phase 5. See the [M1 report](../03-milestone-reports/P05-M01-ANALYTICS-DATABASE.md).

## Audit verification before M1

- VERIFIED fixture-free Node regression on the current working tree. Ran `node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts apps/worker/src/*.test.ts`. 46 passed, zero failed and ten database/Redis-dependent cases skipped.
- VERIFIED `pnpm run typecheck`, `pnpm db:validate`, and `docker compose --profile app config --quiet` passed. No migrations were applied.
- REPORTED the earlier isolated baseline run passed 61 checks and the earlier candidate run passed 64, with zero skips in each run. No fresh disposable-service run, browser launch, production build, live GitHub requests or migrations were performed for this audit. See the [earlier QA report](PHASE_5_QA_REPORT.md) for those recorded results.

## Preserved earlier readiness snapshot

**Gate passed for local implementation on 2026-12-15.** The audited revision is `66a653b` on `feature/phase-2-github-integration`, five commits ahead of the local tracking ref `12b882a`. The working tree already contained an uncommitted workflow-history component and its repository-card integration from the earlier kickoff. The production build includes those changes.

### Repository findings

| Area | Finding |
| --- | --- |
| Phase 3 | VERIFIED signed webhook ingestion, attempt-aware run storage, discovery, paginated job reconciliation, bounded encrypted log collection and tenant-scoped monitoring reads. The worker is opt-in and preserves reruns under distinct attempt IDs. |
| Phase 4 | VERIFIED redacted evidence selection, validated provider responses, leased and deduplicated worker writes, tenant-scoped analysis reads and retention behavior. The queue integration ran against PostgreSQL and Redis with a fixture provider. |
| Database | VERIFIED all 11 existing migrations applied from scratch to disposable PostgreSQL 17. Prisma validation and schema diff passed. Tenant-composite foreign keys join repositories, attempts, jobs and analyses. Analysis versions and input digests are part of record identity. There was no index for the analytics time window. |
| Integration | VERIFIED existing API authorization and test webhook flow, monitoring collection fixtures, worker scheduling, analysis and Next.js build. REPORTED prior live GitHub OAuth and log acceptance in [Phase 3](PHASE_3.md) and [Phase 4 QA](PHASE_4_QA_REPORT.md). This audit did not exercise live GitHub, the deployed identity provider, or an installed model. |
| Missing | Analytics endpoints, time-window aggregation, repeat detection, a documented health formula and the analytics dashboard were absent from the baseline. Existing history covers observed attempts and retained analyses. |
| Rollout | Production remains pending host selection. That operational dependency does not affect local analytics built on the verified prerequisites. |

### Baseline checks

| Check | Result |
| --- | --- |
| Workspace Node tests, type check and dashboard production build | PASS. Workspace tests use skips when fixture variables are unset. |
| Full existing Node suite with disposable PostgreSQL 17 and Redis 7 | PASS, 61 passed, zero failed, zero skipped. Includes monitoring and Phase 4 persistence and tenant isolation. |
| Prisma validation, fresh migration and drift check | PASS, 11 migrations, zero drift. Docker Compose configuration validation also passed. |
| FastAPI smoke suite with system Python | BLOCKED at import because FastAPI was absent. The first isolated pip attempt hit sandbox DNS restrictions. See the [Phase 5 QA report](PHASE_5_QA_REPORT.md) for the retry outcome. The Phase 4 TypeScript worker does not use the FastAPI smoke service for analysis. |
| Live provider and production verification | SKIPPED for this gate. See the [Phase 4 handoff](../08-project-memory/PHASE-4-HANDOFF.md) for the prior evidence and deployment dependencies. |
