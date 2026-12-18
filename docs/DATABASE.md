# Database

PostgreSQL is the durable store and Prisma owns schema changes. Phase 1 defines the organization table with a UUID primary key, unique slug, name and creation timestamp. The Prisma client assigns UUIDs. Apply the baseline with `pnpm --filter @devopsai/database exec prisma migrate deploy` after setting `DATABASE_URL`.

## GitHub integration

Migration `20261208000000_github_integration` adds four tables in one transaction. It preserves existing organization rows.

| Prisma model | Identity and storage |
| --- | --- |
| `GitHubAccount` | One row per organization and GitHub user ID. The token field is reserved for ciphertext produced by the OAuth service. |
| `Repository` | One row per organization and GitHub repository ID. The account relationship includes the organization ID. Disconnect by setting `disconnectedAt` so event and run history remains linked. |
| `WebhookEvent` | One row per GitHub delivery GUID across the database. The row stores the parsed payload and receipt time. A null `dispatchedAt` marks an event eligible for dispatch. The dispatch milestone owns reconciliation with Redis. |
| `WorkflowRun` | One row per organization, repository, GitHub run ID, and run attempt. A GitHub rerun can share its run ID with earlier attempts. |

Composite foreign keys prevent a repository, event, or run from linking to a parent in another organization. Queries and authorization still need to scope access by organization. Foreign keys restrict parent deletion to protect integration history. GitHub numeric IDs use PostgreSQL `bigint`. Convert Prisma `bigint` values to decimal strings when returning them as JSON.

Migration `20261208000100_github_oauth` adds nullable token metadata and the `GitHubOAuthState` table. State rows hold digests of the state and browser verifier, the authorized organization, and the expiration time. The callback consumes a state with one conditional database delete. Reconnecting an account updates its ciphertext and token metadata within that organization.

Migration `20261208000200_repository_metadata` adds nullable URL, visibility, and default branch columns. Existing connections keep their current data. New connections and reactivations populate all three fields from GitHub. Reactivation clears `disconnectedAt` on the same repository row, preserving foreign keys from events and workflow runs.

## Local connection

Compose initializes the `devopsai` database and user from the `postgres` service. The password comes from root `.env` via `POSTGRES_PASSWORD`. For an existing volume, the URL must use the password already set in PostgreSQL.

Use `localhost:5432` with the host override and `postgres:5432` from a container on the Compose network. Both use `postgresql://devopsai:<encoded-password>@<host>:5432/devopsai`. Put the host URL in `packages/database/.env` using the package example. Inject the container URL through the environment of the service that needs it.

Migration `20261208000300_workflow_event_metadata` adds nullable workflow name, branch, URL, and provider creation/update timestamps to existing run attempts. The signed delivery and current attempt projection are persisted in one transaction.

Migration `20261208000400_webhook_outbox` adds the dispatch eligibility, processing outcome and failure fields to the existing event table. It marks compatible undispatched Milestone 4 receipts pending and leaves other historical payloads alone. New receipts get the eligibility timestamp from the webhook transaction. See [queue and worker](01-architecture/QUEUE-AND-WORKER.md).

## Clerk organization mapping

The additive Clerk migration adds the nullable, unique `organizations.clerk_organization_id` field. Existing tenant UUIDs and foreign keys retain their values. Operators link a Clerk organization to an existing tenant using the [Clerk setup guide](GITHUB_OAUTH.md#use-clerk-for-devopsai-sign-in).

The [managed webhook migration](../packages/database/prisma/migrations/20261213000000_webhook_management/migration.sql) adds nullable repository metadata for GitHub hook identity, origin, key fingerprint, signed ping, sync errors and a one-minute operation lease. The signing secret is derived in memory. Existing connections require one explicit setup.

## Phase 3 persistence

[Migration 20261213010000_monitoring](../packages/database/prisma/migrations/20261213010000_monitoring/migration.sql) adds repository discovery progress, run workflow ID, trigger, start time and monitoring progress, plus workflow_jobs. The existing organization/repository/GitHub run ID/attempt constraint preserves reruns. A composite foreign key attaches each job to the correct tenant, repository and run UUID. GitHub job IDs are unique within a run. Indexed discover_at, monitor_at and collect_at support polling.

New and existing runs default to due. A null monitor_at ends polling for a completed attempt. Completed jobs move from waiting to pending, then collected or unavailable. Retryable errors retain a due time. The encrypted prefix sits in encrypted_log on the job, addressed by its UUID. The digest and length describe the stored plaintext prefix. The blob format and access controls are in [security](SECURITY.md). See [deployment](phases/PHASE_3.md#activation) before enabling.

## Phase 4 persistence

The [additive migration](../packages/database/prisma/migrations/20261213020000_failure_analysis/migration.sql) adds failure_analyses and two workflow_jobs indexes. A composite foreign key scopes each result to an organization, repository, run attempt and job. The unique input key includes the analyzer version and source digest. A status and due-time index supports dispatch and lease recovery. Older application binaries can run with the new tables installed. See [ADR-011](05-technical-decisions/ADR-011-FAILURE-ANALYSIS.md#reversibility) for rollback.

## Log lifecycle

The [log lifecycle migration](../packages/database/prisma/migrations/20261213030000_log_lifecycle/migration.sql) stores the log key ID and an analysis expiry marker. Legacy null key IDs remain readable with the legacy key. See the [runbook](runbooks/LOG-LIFECYCLE.md) for expiry, mixed-key rollover and restore.

## Phase 5 analytics

The [analytics index migration](../packages/database/prisma/migrations/20261215000000_analytics_attempt_window/migration.sql) adds a PostgreSQL concurrent expression index for organization, `COALESCE(started_at, github_created_at, created_at)`, and repository. No tables, columns, stored aggregates or backfills are introduced. Prisma does not model expression indexes in its schema. Verify index presence and validity in PostgreSQL and verify use with an explain plan.

The [query implementation](../apps/api/src/analytics-queries.ts) scopes attempts to active organization repositories and joins jobs and analyses on their composite identifiers. It uses the Phase 4 identity index to select the newest version for the current job digest. Production migration should use the existing release process. Check for an invalid index after any interrupted concurrent creation before retrying the migration. Analytics is read-only and follows current retention.

## Phase 8 investigation

No new migrations. The investigation query reuses the Phase 5 window expression index and existing composite relations and analysis identity index. The selected repository and UTC window constrain the attempt set; a lateral lookup chooses the latest analysis version for the current digest. The aggregate counts distinct matching attempt UUIDs, with count and date extrema over the same repeatable-read snapshot. SQL pages before building job evidence. The [Phase 8 QA report](phases/PHASE_8_QA_REPORT.md) records disposable PostgreSQL migration and drift results and the measured query plan.
