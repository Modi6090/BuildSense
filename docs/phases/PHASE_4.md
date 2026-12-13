# Phase 4 — AI-powered CI/CD failure analysis

**Implemented.** Automated regression and mocked-provider staging integration passed. Live provider scope and remaining acceptance are recorded in the [QA report](PHASE_4_QA_REPORT.md).

## Entry audit

The gate ran on dd001ac plus the existing Phase 2 and Phase 3 working tree. Git now records that Phase 3 baseline as 4194185. [Live staging acceptance](../04-engineering-journal/sessions/SES-010-FAILED-RUN-ACCEPTANCE.md) covers the real OAuth connection, run discovery, persisted failed job, encrypted collection, authenticated worker decryption and metadata reads. The [Phase 2 QA report](../PHASE_2_QA_REPORT.md) records live duplicate replay. The [Phase 3 report](PHASE_3.md#qa) covers queue retries, isolated pipeline integration and cross-tenant API reads. The production stack is outside this audit.

## Implementation plan

| Milestone | Files and verification |
| --- | --- |
| M1 | Extend Prisma schema and migrations with job analysis history, scoped relations, scheduling state and result metadata. Verify migration and schema drift in isolation. |
| M2 | Add authenticated log opening and bounded, redacted evidence extraction under the worker. Test tampering, credentials, step tracking and log limits. |
| M3 | Add a worker provider interface and local Ollama and llama.cpp adapters. Test schema validation, bounded responses, deadlines and provider errors. |
| M4 | Classify representative errors with ordered rules and allow the provider to classify ambiguous evidence. |
| M5 | Resolve evidence IDs against the selected excerpts, preserve uncertainty and report when evidence is insufficient. |
| M6 | Validate advisory fixes with rationale, location, risk and verification. |
| M7 | Add opt-in BullMQ scheduling, persistent retries, lease-protected writes and tenant-scoped read routes. |
| M8 | Exercise the integrated worker, database and API with a fake provider. Run existing regression tests and record scope. |

## Constraints

Phase 3 stores a bounded prefix. A truncated excerpt can omit the failing step. The worker will carry that signal into the result. Redaction has incomplete coverage for arbitrary sensitive text. The first provider runs locally and receives only selected redacted evidence. Model output is data for review and has no execution path. Keep existing encrypted logs and backups under the deployment's retention controls. A production retention schedule and rotation of already encrypted logs need a separate operational decision.

## Activation

Install a local inference server and select local model weights. Start Ollama with cloud features disabled or use a local llama.cpp server configured to support JSON schema. The worker accepts loopback HTTP endpoints in its own network namespace. For Linux development use the host worker and [host Compose override](../../infrastructure/docker/host.compose.yaml) for PostgreSQL and Redis. Use the existing ignored environment file and a host-reachable DATABASE_URL. Apply migrations before enabling the worker.

| Variable | Value |
| --- | --- |
| WORKFLOW_QUEUE_ENABLED | true |
| ACTIONS_MONITORING_ENABLED | true |
| ACTIONS_LOG_KEY | Existing independent Phase 3 log key |
| FAILURE_ANALYSIS_ENABLED | true |
| FAILURE_ANALYSIS_PROVIDER | ollama or llama.cpp |
| FAILURE_ANALYSIS_MODEL | Installed model name or llama.cpp model alias |
| FAILURE_ANALYSIS_URL | Optional loopback URL. Defaults to port 11434 path /api/chat for Ollama or port 8080 path /v1/chat/completions for llama.cpp |
| FAILURE_ANALYSIS_TIMEOUT_MS | Optional deadline in milliseconds. Defaults to 120000 and accepts 1000 to 300000 |
| FAILURE_ANALYSIS_API_KEY | Optional local bearer authentication, stored privately |

Run the host worker with `node --env-file=.env apps/worker/src/index.ts`. An enabled worker scans all active repositories for eligible completed failed jobs with collected excerpts. Successful runs and jobs, skipped jobs and jobs without a collected log are excluded. The worker retries transient failures exponentially with the existing queue retry settings and honors Retry-After for the job. Provider requests have a configurable deadline and a 64 KiB response limit. A claim expiry 60 seconds after the configured request deadline allows recovery after process loss. Disable the flag and restart the worker to pause processing. Existing read endpoints continue to serve stored results.

The transport contracts follow the [Ollama Chat API](https://docs.ollama.com/api/chat) and [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md). Both adapters validate provider output locally against the same contract.
