# BUG-021 — Local dashboard could not load either panel

**2026-12-15.** The signed-in dashboard displayed “Analytics could not be loaded” and a JSON parsing error for repository webhooks. Local working tree based on `66a653b`.

## Investigation

VERIFIED — Next.js was running, but Compose showed the API container as `Created`. The loopback health probe could not connect. The webhook panel unconditionally parsed the proxy's plain-text error as JSON. The existing local database also needed the monitoring, failure-analysis, log-lifecycle and analytics-index migrations. The screenshot used `localhost`, while the configured Clerk authorized party and GitHub callback used `127.0.0.1`.

## Recovery

Saved a private custom-format PostgreSQL backup and verified the archive listing with `pg_restore --list`. Rebuilt the API image, applied the four checked-in migrations with `prisma migrate deploy`, and started the API. A read-only transaction verified the pipeline and failure-intelligence queries and confirmed that restoring the configured webhook origin required zero hook updates. The API then passed its health check with the usual configuration.

The [dashboard account controls](../../../apps/dashboard/app/account-controls.tsx) redirects a local homepage visit on the alternate loopback hostname to the configured callback origin. [Compose](../../../compose.yaml) passes that setting to the dashboard at runtime. [Webhook controls](../../../apps/dashboard/app/webhook-controls.tsx) handle non-JSON proxy errors. Six response cases covered plain text, malformed JSON, a null JSON error, an API authorization error, JSON success and an empty HTTP 204.

## Local verification scope

The database contained one linked organization and one active repository. Data checks used a read-only transaction. Signed-in browser acceptance requires the organization's own Clerk session. Hosted acceptance remains tracked in the [Phase 5 QA report](../../phases/PHASE_5_QA_REPORT.md).
