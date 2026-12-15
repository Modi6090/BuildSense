# P05-M08 — Integration and QA

The Phase 5 implementation passed the local regression, browser and build gates. Local and live evidence are recorded separately.

| Check | Result | Evidence |
| --- | --- | --- |
| Full Node regression | PASS | 70 passed, zero failures and zero skips. Disposable PostgreSQL 17 and Redis 7. Tests cover protected reads, comparison windows, tenancy, worker recovery and retention. |
| Python smoke | PASS | Both existing FastAPI tests passed in the temporary environment. |
| Schema | PASS | All 12 migrations applied and Prisma reported zero drift. The earlier populated upgrade and explain verification covered 192,000 attempts. |
| Browser | PASS | Headless Chrome at 1440, 390 and 320 px. Verified same-origin filtering and prior-period dates, deltas, empty ranges, toggle and error recovery against an isolated API fixture. |
| Builds | PASS | Workspace typecheck, Next.js production build, dashboard Docker build and Compose configuration validation. |
| Retained live GitHub replay | PASS | Three retained GitHub attempts matched staging totals, with one success and two failures. Both failed-job logs were collected and analyzed. The prior period was empty and unauthorized and cross-tenant requests returned 403 and 404. |
| Hosted staging acceptance | BLOCKED | The DevOpsAI GitHub repository has no registered deployment environments or deployments, the checkout uses a loopback OAuth callback, and its existing local PostgreSQL container was stopped. The isolated replay uses the GitHub CLI and trusted-gateway authentication. Hosted Clerk sign-in with the app's own GitHub OAuth connection and target-host load testing remain open. |

## Recovery during verification

The first combined command was terminated by SIGTERM after the analytics HTTP checks. The subsequent full suite exposed a stale BullMQ retry snapshot and a child-worker startup race in the fixture. Updated the worker integration test to load retry metadata after the terminal state and wait for worker readiness before releasing the receipt into the lock. The full rerun passed. [BUG-020](../04-engineering-journal/bugs/BUG-020-WORKER-QA-RACES.md)

The first replay assumed neither job needed a model and stopped at its analysis assertion. The retry used the loopback Ollama server with the installed `qwen2.5:0.5b` model. The assertion fixture returned the expected route diagnosis as category `test`. The intentional-exit fixture completed as category `unknown`, with one local model request taking about 100 seconds on this host. The replay demonstrates data flow and access scope. Hosted latency and diagnosis quality across a representative sample remain open.

The retained GitHub replay was read-only. GitHub workflow, branch and deployment state were preserved. PostgreSQL, Redis and any inference process used for replay were isolated.

## Exact next step

Provide an approved hosted staging URL or designate a local staging host. Then sign in using the staging Clerk organization, authorize the app's GitHub integration, and compare the real dashboard results with the retained workflow counts. Measure response times on the planned host and dataset before closing hosted acceptance.

[M7 comparison](P05-M07-PERIOD-COMPARISON.md) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
