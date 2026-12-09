# DevOpsAI Phase 2 QA report

## Current Phase 2 verification

**Scope:** 2026-12-09, `feature/phase-2-github-integration` working tree over `7051930`. `main` remains at `0ba1488`. Local delivery tests used synthetic GitHub payloads, disposable PostgreSQL 17 and Redis 7, and real application code. OAuth and repository API tests mocked GitHub.

| Stage or condition | Result | Observed evidence |
| --- | --- | --- |
| Workspace regression and independent rerun | PASS | 25 Node cases passed in each run with zero skips. Repeated queue tests used separate Redis logical databases. A final targeted run passed eight worker cases on the final source. |
| OAuth, repository permissions and upstream errors | PASS | Atomic OAuth state, tenant access, repository lifecycle, revoked authorization and provider rate limits passed using mocks and real database fixtures. |
| Raw webhook verification and input validation | PASS | Missing, malformed, incorrect and modified signatures, invalid JSON and headers, unsupported events, unknown/disconnected connections and cross-tenant attempts exercised. Rejected events produced no receipt or run. |
| Delivery idempotency and persistence | PASS | Five concurrent requests produced one 202, four duplicate acknowledgments and one receipt. A later replay produced no second event. An older workflow snapshot preserved the completed run. |
| PostgreSQL unavailable | PASS | A closed PostgreSQL endpoint produced a sanitized 503 with no persisted event. The same delivery succeeded against the restored fixture path. |
| Outbox and deterministic publication | PASS | Pending state was created in the intake transaction. Client-side Redis connection loss preserved pending work. Expiring a stale lease allowed a second dispatcher to resume. An already published job was reused, and a lost pending job was rebuilt under the same ID. |
| Job lifecycle | PASS | Successful processing, distinct durable terminal outcomes, bounded attempts and exponential backoff passed. A transient failure recovered after one retry. A persistent failure reached the configured three attempts and was recorded in PostgreSQL. The consumer also rebuilt an intentionally removed fixture run projection. |
| Worker crash and SIGTERM | PASS | A killed worker's active job was reclaimed by BullMQ. The production worker drained an active receipt after SIGTERM with the outcome persisted before exit. |
| Prisma | PASS | Client generation, schema validation, and deployment of all six migrations. Live schema comparison reported zero drift. |
| Migration upgrade | PASS | The outbox migration retained both seeded historical receipts and scheduled only the eligible normalized workflow receipt. |
| TypeScript and Compose | PASS | Strict workspace type checks and Compose configuration for both the default and host override passed. |
| Dashboard production build | PASS | Next.js 15.5.28 compiled and prerendered the dashboard. |
| Python | PASS | Both FastAPI tests passed in a temporary environment with pinned requirements. |
| Dependency security | FAIL at high threshold | The initial audit's critical Next.js advisory and high Zod advisory were remediated with Next.js `15.5.28` and Zod `4.6.6`. A fresh production npm audit reported zero critical, five high and five moderate advisories. Remaining high advisories involve Effect, PostCSS and deepmerge-ts. |
| Live GitHub authorization, delivery and redelivery | BLOCKED | No configured non-production OAuth App credentials or webhook master key were found. A designated repository, membership-aware gateway and public HTTPS route are required. No live GitHub action was triggered. |

### Operational limits and release decision

- Redis execution is at least once. PostgreSQL uniqueness and row locks protect the logical delivery and workflow projection. Recovering from a lost Redis job can restart its BullMQ attempt budget.
- A claimed receipt may wait up to the 30-second lease before the dispatcher retries it. Worker crashes use BullMQ stalled detection. Failed Redis jobs remain available for operator review. This phase has no operator replay endpoint for an event that reached a terminal failure.
- A repository rename requires current connection metadata to match the signed full name. Master-key rotation requires replacement of the derived signing secrets at GitHub.
- Redeliver provider deliveries that received a storage error after restoring service. The local tests verify the retry path by submitting the same delivery UUID.
- Local integration passed. Live acceptance and dependency-risk disposition are still open. Hold Phase 3 and obtain authorization after acceptance.

See the [test commands](06-testing-and-quality/TEST-STRATEGY.md#full-phase-2-regression), [webhook setup](GITHUB_OAUTH.md#configure-a-repository-webhook), and [worker architecture](01-architecture/QUEUE-AND-WORKER.md). Dependency references: [Next.js advisory](https://github.com/advisories/GHSA-2464-fhr4-w9xw) and [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

## Historical baseline audit on main

**Overall status: FAIL. Phase 3 should wait.**

**Audit scope:** Local `main` at `0ba1488`, including the untracked `.github/workflows/devopsai-test.yml` fixture. The locally available `origin/main` ref points to the same commit. No remote fetch was used to establish the audit scope. Phase 2 implementation may exist in a different checkout. Application code and the workflow fixture were left intact.

Tests used synthetic webhook data and an ephemeral HMAC key. The isolated Compose project `devopsai-phase2-qa` used example database credentials and separate volumes. No production credentials or GitHub actions that change remote state were used. The isolated containers, network, and volumes were removed after the run.

| Test name | Expected result | Actual result | Status | Error details | Recommended fix |
| --- | --- | --- | --- | --- | --- |
| Compose configuration | Application profile and host override resolve successfully. | Both configurations validated. | PASS | — | — |
| Docker infrastructure | Build and start all six Compose services with healthy probes. | Compose built the four application images and reported all six services healthy. | PASS | The sandbox denied Docker socket access. The approved rerun succeeded. | — |
| PostgreSQL connectivity | Authenticated PostgreSQL connection executes a query. | Authenticated TCP `SELECT 1` returned `1`. Baseline SQL applied successfully with `psql` in the disposable database. | PASS | An early probe during initialization received connection refused. The retry after readiness passed. | Wait for readiness before probing over TCP. |
| Redis connectivity | Redis returns `PONG` on the QA stack. | `redis-cli PING` returned `PONG`. | PASS | — | — |
| Backend health | `GET /health` returns 200 with API liveness JSON and `Cache-Control: no-store`. | The live HTTP probe returned 200, `no-store`, and `{"status":"ok","service":"api"}`. | PASS | — | — |
| GitHub OAuth | Start and callback routes validate state, exchange a code, and securely store test-account credentials. | Express registers only the health route. No OAuth handlers or credential model are present. | FAIL | Required application feature absent in the audited checkout. Live GitHub OAuth was not executed. | Verify the intended ref. Supply OAuth routes, state validation, and encrypted credential storage if absent there. |
| GitHub repository listing | An authenticated user can list accessible repositories, including paginated results. | No repository route or GitHub client was found. | FAIL | No application entry point for the listing test. | Supply the authenticated, paginated GitHub repository integration. |
| Repository connection and persistence | Connecting an accessible repository creates a tenant-scoped PostgreSQL record and supports readback. | Live SQL listed only the baseline `organizations` table, with zero rows. There is no repository table to query. | FAIL | No repository route, model, or migration. | Supply a tenant-scoped connection API and migration. Test repeat connections and cross-tenant denial. |
| Valid webhook signature | Authentic `workflow_run` request is accepted after HMAC-SHA256 verification over the exact body bytes. | Locally signed synthetic JSON sent to the conventional probe path `POST /webhooks/github` received HTTP 404 with `{"error":"Not found"}`. No webhook route or verifier exists at any path in the reviewed API. | FAIL | The generated key was scoped to the test probe. No application signing configuration exists to verify against. | Register the webhook route, configure a non-production signing secret, and verify the raw body before parsing. |
| Invalid or missing signature | An invalid or absent signature is explicitly rejected before persistence or enqueueing. | A signature calculated over different bytes and an omitted signature both returned the same generic 404 as the valid request. | FAIL | Route absence prevented verification of the authorization decision. | Add explicit signature rejection and assert zero database and queue side effects. |
| Duplicate `X-GitHub-Delivery` | Two valid requests with the same ID produce one event and one job. | The same delivery ID and signed body were submitted twice. Both requests returned 404. | FAIL | Neither request reached a handler. No idempotency guarantee was demonstrated. | Enforce a unique delivery ID in PostgreSQL and make job dispatch idempotent. |
| Webhook event persistence | An accepted event is stored in PostgreSQL and retrievable by its delivery ID. | The live schema contains only `organizations`. There is no event table to query by delivery ID. | FAIL | No webhook event Prisma model or migration. | Supply the event model and persist verified deliveries before acknowledging them. |
| Application BullMQ job creation | An accepted event creates exactly one `pipeline-analysis` job in Redis. | Live BullMQ counts on `pipeline-analysis` were zero in every state before and after the webhook requests. A Redis key scan found only the queue metadata key. A separate control job was verified by its Redis key and waiting state. | FAIL | The API has no producer. The worker constructs a queue for its health service. | Implement durable dispatch with deterministic job IDs and verify the actual job payload and count. |
| Application retry behavior | Recoverable failures trigger bounded retries with backoff. Exhausted jobs surface a terminal failure. | A standalone BullMQ control on a separate queue deliberately failed once and completed after two attempts with fixed backoff. The application retry path could not run. | BLOCKED | No application job processor or attempt policy exists to exercise. | Add a processor and retry policy, then induce transient and terminal failures in integration tests. |
| Baseline error handling | Unknown routes return sanitized 404 JSON. Handler failures return sanitized 500 JSON. Invalid startup configuration identifies the field without exposing its value. | Existing tests passed the 404 and configuration checks. An in-process fault injection returned HTTP 500 with `{"error":"Internal server error"}` and omitted the injected error detail. | PASS | — | — |
| Worker Redis outage handling | Worker health reports 503 during a Redis outage and returns 200 after reconnecting. | The running worker returned 200, then 503 after stopping QA Redis, then 200 after restarting it. | PASS | — | — |
| Webhook error handling | A correctly signed malformed body receives a controlled client error. Database and queue failures receive safe responses and preserve recoverability. | A signed malformed body returned generic 404. There is no handler through which to inject downstream faults. | FAIL | Webhook validation and downstream failure handling could not be exercised. | Add signed-payload validation and dependency fault tests, including recovery after persistence succeeds and dispatch fails. |
| Existing Node.js tests | Workspace unit and in-process HTTP tests pass. | `pnpm test` exited 0. Three configuration tests and one API test ran. | PASS | The test suite contains no Phase 2 integration cases. | Add OAuth, tenant isolation, webhook, PostgreSQL, and Redis coverage in CI. |
| Existing Python tests | FastAPI suite runs with pinned test dependencies. | Two tests passed with pinned dependencies in a temporary virtual environment. | PASS | The default interpreter was missing FastAPI. The isolated dependency install resolved it. | Use the pinned test dependencies in an isolated environment. |
| Type checking | Workspace and dashboard TypeScript checks pass. | `pnpm typecheck` exited 0. | PASS | — | — |
| Real GitHub Actions workflow | A run from a disposable repo reaches a configured test webhook, creates one DB row and one Redis job, and can be redelivered safely. | No designated non-production credentials or configured webhook were available. The local workflow fixture is untracked and absent from the local remote-tracking tree. No GitHub run was triggered. | BLOCKED | Live OAuth, workflow delivery, and redelivery remain unverified. | After the integration is available, register a test GitHub integration, expose its test webhook over HTTPS, run the fixture, and verify GitHub delivery, PostgreSQL, and Redis. |

## Evidence and limits

- The source of truth for the route inventory was `apps/api/src/app.ts`. The checked-in schema and baseline migration are under `packages/database/prisma/`. The BullMQ service entry point is `apps/worker/src/index.ts`.
- The webhook probe sent a `workflow_run` payload with `X-GitHub-Event`, `X-GitHub-Delivery`, and `X-Hub-Signature-256`. It repeated the exact body and delivery ID for the duplicate case, then used separate delivery IDs for negative cases.
- The pre-existing suite covers baseline configuration, liveness, and generic 404 handling. Phase 2 acceptance includes additional assertions against live database and queue state.

## Release decision

1. **Overall Phase 2 status: FAIL for this checkout.** Infrastructure results do not satisfy the Phase 2 application acceptance criteria.
2. **Critical release blocker.** The audited revision has no GitHub OAuth, repository integration, or webhook ingestion. PostgreSQL lacks the required persistence schema, and there is no application path that creates or processes an analysis job.
3. **Fixes required.** First identify the branch or commit containing the completed Phase 2 implementation. If this checkout is the intended release, supply the missing OAuth, tenant-scoped repository persistence, HMAC and deduplication, durable queue dispatch, and retry handling. Then rerun the acceptance matrix.
4. **Phase 3 can safely begin: No.** Require a passing end-to-end run on the intended revision, including live delivery and replay from a non-production GitHub repository.
