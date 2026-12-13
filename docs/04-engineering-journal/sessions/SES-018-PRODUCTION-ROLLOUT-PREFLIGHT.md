# SES-018 — Production rollout preflight

2026-12-13 · Candidate af9ff6a on feature/phase-2-github-integration.

## Target discovery

VERIFIED the current configuration uses the local Compose database host and a loopback GitHub OAuth callback. The application's Compose host bindings are loopback-only. The GitHub repository returned no registered environments or deployments. No production hostname, deployment directory or remote runtime credentials were identified in the project. The request to choose a target is pending.

## Independent preflight

Built the candidate in a separately named Compose project with a private test environment, no published app ports, and new PostgreSQL and Redis volumes. The active Compose stack, real credentials and database were excluded from the test. The first startup exited when the synthetic environment supplied only part of the API OAuth configuration. Verified the validator rejects that partial configuration and reran the same images with complete synthetic OAuth settings.

VERIFIED all four application images built. All 11 migrations applied and Prisma reported that the schema was current. Compose marked PostgreSQL, Redis, API, dashboard, worker and AI health service healthy. Direct HTTP probes passed. The rehearsal enabled the workflow queue, monitoring, retention and key rotation with disposable data. Live OAuth and model inference were outside this startup check. The temporary services and volumes were cleaned up.

See the [production rollout runbook](../../runbooks/PRODUCTION-ROLLOUT.md) for the cutover order and rollback conditions.

## Next action

After the user identifies the target, verify access, the active revision, a recoverable database backup, and secret storage on that target. Then run the approved cutover and monitor the service health and OAuth and workflow checks. Nothing has been released to production.
