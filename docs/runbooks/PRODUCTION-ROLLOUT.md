# DevOpsAI production rollout

The release candidate is commit `af9ff6a`. Set the deployment target and the scope of its initial traffic before following this procedure.

## Before cutover

- Identify the production host, its deployment directory or image registry, and the currently deployed revision. Identify its PostgreSQL database, Redis, backup location, and secret store. Confirm the host has enough storage for the release images and a restorable backup.
- Record the current service configuration and image versions. Keep the previous images and database and encryption-key configuration available for rollback. Keep key material out of the checkout and out of the backup archive.
- Back up the target database and verify restoration against a separate database. Authenticate representative encrypted excerpts with the retained keys. The disposable restore drill alone does not verify production storage or key custody. [Backup and key runbook](LOG-LIFECYCLE.md)
- Check the public dashboard origin and OAuth callback, plus the webhook host and its route restrictions. PostgreSQL and Redis should stay private. Preserve the existing OAuth token encryption key when upgrading, so existing connections remain readable.

## Cutover order

1. Build the app images from the selected release and confirm that their source revision matches the reviewed candidate. Start prerequisite services if needed.
2. Keep log expiry and background re-encryption disabled during the initial cutover. Run `prisma migrate deploy` once against the authorized target database using the candidate's migration image. Confirm `prisma migrate status` before replacing the application services.
3. Start the new API, dashboard, worker, and AI service. Probe service health. Verify sign-in, the connected app's log access, application monitoring, and tenant-scoped reads with the designated test organization.
4. Enable failure analysis on a worker that can reach its inference service on loopback. The loopback restriction applies inside the worker's network namespace. Do not enable analysis until the model endpoint is reachable and its structured response and latency have been checked on the deployment host. [Phase 4 worker settings](../phases/PHASE_4.md#activation)
5. Enable expiry after the backup lifecycle and restore checks pass. Stage encryption rollover separately. Distribute all reader keys before switching new writes, verify counts, and keep older keys for retained backups. [Log lifecycle runbook](LOG-LIFECYCLE.md)

## Rollback

Disable expiry and rotation on all affected workers. Restore the previous service images and compatible configuration when needed. The schema migration is additive. Retain the new worker or use a compatible read path if new-format log ciphertext has already been written. Do not retire any key during rollback. Stop and investigate a suspected failed migration before exposing the new application to traffic.

See the [release rehearsal](../04-engineering-journal/sessions/SES-017-PHASE-4-RELEASE-REHEARSAL.md) for the checks completed on disposable infrastructure.

## Phase 8 staging verification

Use the reviewed Phase 8 candidate and its current lockfile. The investigation requires no additional migration beyond the twelve existing migrations. The worker's failure-analysis settings are now forwarded by Compose; activation still needs an accessible loopback model in the worker network namespace. Follow the [hosted acceptance procedure](../phases/PHASE_8_QA_REPORT.md#18-hosted-phase-5-acceptance--blocked) before production cutover.
