# API

The Express API and internal FastAPI service each expose GET /health. A successful response is HTTP 200 with JSON containing status (ok) and service (api or ai-engine). Both endpoints measure process liveness. FastAPI also publishes its OpenAPI document at /openapi.json.

The worker also exposes an internal GET /health probe. It responds with HTTP 200 and service `worker` after a successful Redis ping, or HTTP 503 when Redis is unavailable.

## GitHub OAuth

| Method and path | Behavior |
| --- | --- |
| `GET /api/github/connect` | Requires organization authorization through Clerk or the trusted gateway. Sets an HTTP-only browser cookie and returns a 302 redirect to GitHub with state and S256 PKCE. Returns 403 for an unauthorized organization or a cross-site launch. |
| `GET /api/github/callback` | Requires the original browser cookie and one unexpired state value. Consumes the state atomically before exchanging the code. Returns HTTP 200 with `connected: true` and the DevOpsAI `githubAccountId` after storing the encrypted credential. Returns 400 for invalid state or incomplete consent, 502 for GitHub exchange or identity errors, and a generic 500 for storage failures. |

Neither endpoint returns credentials. The callback derives its organization from the consumed state. Both responses use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. See the [GitHub OAuth setup guide](GITHUB_OAUTH.md) for the gateway contract and environment configuration.

## GitHub repositories

Clerk mode requires a verified administrator session for a mapped active organization. POST and DELETE also require the dashboard origin. In legacy gateway mode, the API resolves the tenant from the organization header after verifying the private gateway key. See the [authentication setup](GITHUB_OAUTH.md#use-clerk-for-devopsai-sign-in).

| Method and path | Input and response |
| --- | --- |
| `GET /api/github/repositories` | Optional `page` (default 1), `perPage` (default 30, maximum 100), and `githubAccountId`. HTTP 200 returns `repositories`, `page`, `perPage`, `nextPage` (number or null), and `githubAccountId`. Each repository includes GitHub `id` as a decimal string, `name`, `owner`, `url`, `visibility`, `defaultBranch`, and `isPrivate`. |
| `POST /api/repositories` | JSON with `githubRepositoryId` (decimal string or safe positive integer) and optional `githubAccountId`. The API confirms that the account has explicit access in GitHub before writing. HTTP 201 returns the DevOpsAI connection `id`, account ID, GitHub repository ID, and metadata. An existing active connection returns 409. Reconnecting a disconnected repository reuses its original connection ID. |
| `DELETE /api/repositories/:id` | Use the DevOpsAI connection UUID from POST. HTTP 204 marks the connection disconnected and retains workflow runs and webhook events. Repeating the request returns 204. A missing or foreign-organization connection returns 404. |

When more than one account is connected, provide the DevOpsAI `githubAccountId` returned by OAuth. An ambiguous account returns 409. Invalid input returns 400. POST returns 415 for an unsupported content type and 413 for a body over 4 KiB. An expired or revoked token returns 401 with a reconnect message. Gateway and GitHub permission errors return 403. A missing account or repository outside the account's accessible list returns 404. GitHub rate limits return 429 with `Retry-After`. GitHub transport and upstream failures return a generic 502. Storage and token decryption failures return a generic 500. Responses are uncached and omit tokens and provider error bodies. [GitHub authenticated repository listing](https://docs.github.com/en/rest/repos/repos#list-repositories-for-the-authenticated-user) · [GitHub rate-limit responses](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api)

## GitHub webhooks

`POST /api/webhooks/github?connectionId=<repository connection UUID>` accepts uncompressed `application/json` up to 1 MiB. Supply `X-GitHub-Event`, a UUID `X-GitHub-Delivery`, and `X-Hub-Signature-256` computed with the connection-specific secret.

| Status | Meaning |
| --- | --- |
| 202 | A verified workflow delivery and its run projection were persisted. |
| 200 | Same-connection duplicate, signed ping or signed unsupported event. |
| 400 | Invalid routing or headers, JSON, or workflow payload. |
| 401 | Missing, malformed or incorrect signature. |
| 404 | Unavailable, disconnected or mismatched connection, or delivery owned by another connection. |
| 413 / 415 | Oversized body or unsupported body encoding or type. |
| 503 | Persistence failed. Delivery was not acknowledged as accepted. |

See [webhook architecture](01-architecture/WEBHOOK-ARCHITECTURE.md).

## Managed repository hooks

All routes require the existing repository organization authorization. See [setup](GITHUB_OAUTH.md#automatic-setup).

- GET `/api/repositories` lists active connections, sync errors, signed ping and latest accepted receipt times.
- POST `/api/repositories` returns 201 for a saved connection. A partial failure includes webhookError and can be retried without reconnecting.
- POST `/api/repositories/:id/webhook` with JSON {} creates or repairs the hook and requests a ping. HTTP 204 indicates submission.
- GET `/api/repositories/:id/delivery` returns the latest recent GitHub workflow attempt or null. POST JSON with its string deliveryId requests redelivery of that failed attempt and returns 202.
- DELETE `/api/repositories/:id` removes the managed hook before disconnect. HTTP 409 indicates a concurrent operation. Provider failures return sanitized errors.

## Monitoring reads

Use GET under `/api/repositories/:id/monitoring` with the repository connection UUID and existing Clerk organization administrator session or trusted gateway. All run and job path IDs are internal UUIDs. Missing authorization returns 403, invalid parameters 400, and inaccessible or disconnected resources 404. Responses use no-store and GitHub numeric IDs are serialized as decimal strings.

| Suffix | Result |
| --- | --- |
| `/status` | Configured enablement, discovery cursor, next due time and error, monitored run count and log state counts. Enablement does not establish worker liveness. |
| `/runs` | Attempt history ordered by provider creation time, attempt and UUID descending |
| `/runs/:runId` | One attempt with workflow, trigger, commit, status, conclusion, timestamps and monitoring fields |
| `/runs/:runId/jobs` | Jobs with timing, outcome and collection metadata ordered by GitHub job ID |
| `/runs/:runId/jobs/:jobId/log` | Log status, error category, schedule, collection time, prefix length, SHA-256 digest and truncation flag |

Lists accept page starting at 1 and perPage from 1 through 100, default 30. Results contain items, page, perPage and nullable nextPage. No endpoint returns log text, ciphertext, signed locations or OAuth credentials.

## Failure analysis reads

`GET /api/repositories/:id/monitoring/runs/:runId/jobs/:jobId/analysis` uses the same organization authorization as monitoring and the existing dashboard rewrite. A missing or inaccessible result returns 404. Responses for a visible result have Cache-Control no-store. The status is pending, processing, completed, insufficient or failed. The response includes attempt count, timestamps, category, confidence, a sanitized error code where applicable, and structured evidence and advisory fixes when available. References are source line numbers in the collected excerpt. The response omits the encrypted log, raw excerpt, input digest and provider credentials.

[Activation and scope](phases/PHASE_4.md#activation)

An expired Actions log retains its metadata with logStatus expired. Its encrypted bytes are cleared. An expired analysis is removed, so its analysis endpoint returns 404 when no retained version exists. The expiry marker prevents automatic regeneration.

## Phase 5 analytics

Use GET under `/api/analytics` as an organization administrator through Clerk or the configured trusted gateway. The dashboard proxies the same paths. All responses use `Cache-Control: no-store`. The API uses the authenticated organization, including when no repository filter is set.

Pass inclusive UTC `from` and `to` as `YYYY-MM-DD` together. The default is the last 30 UTC days including today. The maximum is 90 days and future end dates are rejected. Optionally supply `repositoryId` with one active repository connection UUID. A malformed or repeated parameter returns 400, missing organization authorization returns 403, and an inaccessible or disconnected filter returns 404. Empty authorized ranges return 200 with zero counts, null rates/scores where applicable, and empty insight lists.

| Suffix | Result alongside the applied `filter` |
| --- | --- |
| `/overview` | Active repository options, execution totals, UTC daily series, health, failure categories, recurring patterns and up to eight recent insights. Accepts `compare=previous`. |
| `/pipelines` | Attempt totals, decisive success rate, mean and P95 duration and sample count, plus daily attempts, successes, failures and success rate |
| `/failure-trends` | Daily failed-attempt counts, total failed attempts, distinct analyzed failed attempts and analyzed categories |
| `/repository-health` | Repository scores and component rates, completed and failed attempts and analysis coverage |
| `/recurring-failures` | Category counts, up to 30 root-cause frequencies, and up to 30 recurring root or code signatures with preventive guidance |
| `/insights` | Up to eight recent retained diagnoses, one per failed attempt, with repository and run IDs, category, root cause and optional advisory recommendation |

Rates are fractions from 0 to 1. Health scores are integers from 0 to 100. Duration metrics are in seconds. The daily series includes zero-count dates. Category counts and pattern counts can overlap across groups. The API projects diagnosis summaries and recommendations without log content, OAuth data, model examples, evidence text or digests. See the [metric definitions and health formula](phases/PHASE_5.md#metrics).

On `/overview`, `compare=previous` adds `comparison.filter` and `comparison.totals`. The previous period ends one UTC day before the current start date and contains the same number of calendar days. Both periods use the same repository filter, tenant and database snapshot. An empty prior range has zero counts and null success or duration metrics. Other comparison values, repeated flags and comparison requests on other routes return 400.

On `/failure-trends`, `failedAttempts` equals the sum of `daily[].failed`. `analyzedFailedAttempts` counts distinct failed attempts with at least one completed retained analysis selected for the job's current digest. An analyzed attempt can contribute to multiple category counts.

On `/recurring-failures`, each pattern is scoped to one repository and category. The threshold is two distinct failed attempts sharing a normalized cause or a recognized error code. Repeated mentions of a code count once per attempt for that pattern.

## Recurring failure investigation (Phase 8)

`GET /api/analytics/recurring-failures/attempts` requires the same authenticated organization administrator as the analytics overview, with one active tenant-owned `repositoryId` UUID.

| Parameter | Contract |
| --- | --- |
| `repositoryId` | Required active connection UUID. |
| `category` | Required retained diagnosis category (dependency, build, compilation, test, configuration, environment, network, container, deployment, permission, resources, unknown). |
| `kind` | Required `root_cause` or `error_code`. |
| `signature` | Required nonblank string, at most 700 Unicode code points. Roots are case-folded with whitespace normalization; codes are uppercased. Matching is exact after normalization. |
| `from`, `to` | Inclusive UTC calendar dates, maximum 90 days, no future dates. Omit both for the existing 30-day default. |
| `page`, `perPage` | Positive decimal integers, defaults 1 and 10, maximum 999999 and 100. |

The response contains `filter`, `repository` (id and name), `pattern`, `total`, `firstOccurredAt`, `lastOccurredAt`, `page`, `perPage`, `nextPage`, and `items`. The total counts persisted failed attempt UUIDs across the whole selected range, including reruns, and requires at least two matching attempts. Items order by occurrence descending and UUID descending, and include only matching failed jobs. GitHub run IDs are decimal strings. Dates are UTC ISO strings. Each job includes log status, excerpt truncation and the current digest's latest completed retained analysis version, confidence, root cause, explanation, suggested fixes and redacted evidence. Expired logs may retain diagnoses until the independent analysis retention cutoff.

A valid non-recurring or missing signature returns HTTP 200 with zero items, zero total and null dates. An out-of-range page returns an empty items array with the same total and dates. Invalid filters return 400, unauthenticated/unauthorized requests return 403, and unknown, disconnected or foreign repositories return 404. The authenticated mount sets no-store and no-referrer headers. A repeatable-read transaction keeps the ownership check, count and page consistent. Raw/encrypted logs and GitHub credentials are excluded.

The [investigation page](../apps/dashboard/app/investigation/page.tsx) uses the existing Next.js proxy and Clerk organization shell. The matching pattern link carries the selected dates and repository, and the return link restores the original analytics filter and comparison selection.
