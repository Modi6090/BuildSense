# SES-016 — Log retention, key rotation and backup restore

2026-12-13 · Working tree based on 187beaf. Implements [ADR-012](../../05-technical-decisions/ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md).

## Objective and changes

- Added the [log lifecycle migration](../../../packages/database/prisma/migrations/20261213030000_log_lifecycle/migration.sql). It preserves legacy ciphertext and adds key IDs, an analysis expiry marker, and indexes for maintenance scans.
- Added [versioned log encryption](../../../apps/worker/src/log-crypto.ts). Legacy null IDs use the existing envelope and authenticated data. New IDs bind themselves to the envelope along with tenant and job. The keyring is supplied out of band. Rotation backfills legacy IDs without rewriting bytes when the legacy write key is selected, or re-encrypts with the selected key using a fresh nonce and conditional update.
- Added an opt-in [maintenance scheduler](../../../apps/worker/src/log-lifecycle.ts). It clears expired excerpts, cancels unfinished analysis, removes expired results, and prevents automatic regeneration. A missing read key defers analysis and keeps the retry budget intact so it can resume after the key returns.
- Added the [operations runbook](../../runbooks/LOG-LIFECYCLE.md) and a repeatable [restore drill](../../../infrastructure/docker/log-restore-drill.sh).

## Verification

VERIFIED Prisma generation and validation, TypeScript, Compose configuration and whitespace checks. On fresh disposable PostgreSQL 17 and Redis 7, all migrations applied without drift and all 60 Node tests passed with zero skips. The final focused run passed all six worker tests, including the expiry sweep on startup. Tests covered legacy and versioned key reads, tenant and job authentication, corrupt-row recovery, reverse rotation, expiry idempotency, in-flight analysis cancellation and suppression of regenerated analysis.

VERIFIED the restore drill ran real pg_dump and pg_restore in separate disposable PostgreSQL containers. It restored legacy and current excerpts, matched byte lengths and digests during authenticated decryption, confirmed that the restored legacy excerpt required the old key, then re-encrypted it and read both restored excerpts using only the current key. The drill used synthetic data and temporary keys. No credentials were printed.

## Next action

Review the [runbook](../../runbooks/LOG-LIFECYCLE.md), then rehearse rollout with the actual staging backup configuration and versioned secret storage. Set a 30-day lifecycle in the backup system and a 180-day operator rotation schedule. Production deployment, production restore, and automated provisioning of replacement keys were outside scope. The active database and key configuration were untouched.
