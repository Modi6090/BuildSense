# Log retention, key rotation and backup restore

This runbook applies to Actions job excerpts and DevOpsAI failure analyses. The defaults are defined in [ADR-012](../05-technical-decisions/ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md).

## Retention activation

1. Back up a staging database and verify a restore. Install the additive [migration](../../packages/database/prisma/migrations/20261213030000_log_lifecycle/migration.sql) before starting the updated worker. Confirm the worker fleet runs the new version before enabling expiry.
2. Keep the existing database and worker configuration. Set `WORKFLOW_QUEUE_ENABLED=true` and `ACTIONS_RETENTION_ENABLED=true` in the worker environment. Restart the worker. The global limits default to 30 days from excerpt collection and 90 days from analysis completion. Use `ACTIONS_LOG_RETENTION_DAYS` and `ACTIONS_ANALYSIS_RETENTION_DAYS` to change them. Each value must be a positive integer between 1 and 3650.
3. The worker runs a sweep immediately and every minute in bounded batches. It keeps run and job metadata, clears expired ciphertext, and marks the log `expired`. It cancels pending or claimed analyses for expired excerpts. Completed results may remain through their independent analysis retention period. Deleting a completed analysis sets a job-level marker that prevents automatic regeneration, including when its excerpt is still retained.
4. Watch the `actions_retention_expired` counts and `actions_log_lifecycle_error` events. Disable `ACTIONS_RETENTION_ENABLED` and restart to pause future expiry. Recover already expired data only from an authorized backup that is still within retention.

Set the 30-day backup lifecycle in the backup system. Application expiry does not remove backup files. Keep backup access separate from keys. A restored database can temporarily contain records expired after it was taken. Apply retention before returning restored data to service.

## Rotate the Actions log key

The 180-day cadence is an operator schedule. Workers rewrite ciphertext in the background after the operator selects a new write key. The worker never generates, exposes, or retires operator keys.

- **Distribute readers first.** Store the existing key under ID `legacy` and provision a new random independent 32-byte key under a distinct ID in your secret store. On all workers, replace `ACTIONS_LOG_KEY` with `ACTIONS_LOG_KEYS` containing the JSON mapping from IDs to hex keys. Set `ACTIONS_LOG_WRITE_KEY_ID=legacy` and `ACTIONS_LOG_ROTATION_ENABLED=false` initially. Use key IDs that will never be reused for different material. The legacy single-key environment remains supported for deployments with only legacy ciphertext. It is mutually exclusive with the keyring. Old rows with null IDs map to `legacy`. You can run rotation while writing `legacy` to backfill those IDs without changing their ciphertext.
- **Switch new writes.** After every reader has both versions, select the new write ID everywhere. Once all writers agree on that value, enable `ACTIONS_LOG_ROTATION_ENABLED=true` on the updated worker fleet. Rotation authenticates and verifies each old excerpt before encrypting it with a fresh nonce. It uses a conditional write so expiry and concurrent updates cannot restore outdated ciphertext. It retries skipped batches on subsequent sweeps and reports a sanitized count of invalid excerpts. Keep jobs and keys available to investigate those failures.
- **Audit.** Run the following query with database operator access. Verify that legacy and superseded IDs reach zero for active ciphertext. Unknown IDs remain visible in this inventory and require the corresponding key before rotation can process them.

```sql
SELECT COALESCE(log_key_id, 'legacy') AS key_id, count(*)
FROM workflow_jobs
WHERE encrypted_log IS NOT NULL
GROUP BY 1
ORDER BY 1;
```

- **Pause or roll back.** Disable rotation before switching writers back to the old ID. Keep both keys on all readers. Older application binaries cannot read new-format ciphertext. A binary rollback needs a verified conversion back to legacy or a compatible restore.
- **Retire only after restore coverage.** After active ciphertext is migrated, retain the old key while any backup still depends on it. Restore a representative backup and authenticate representative legacy and current excerpts before retiring any key. Follow the incident process if a key may have been exposed.

A private Compose environment file can use the following shape. Replace both placeholders before starting a worker.

```dotenv
ACTIONS_LOG_KEYS='{"legacy":"<existing-64-hex-key>","2026-q4":"<new-64-hex-key>"}'
ACTIONS_LOG_WRITE_KEY_ID=2026-q4
ACTIONS_LOG_ROTATION_ENABLED=true
```

Use these write and rotation settings only after the reader and writer rollout steps above.

## Repeat the disposable restore drill

Use Docker, Node 24 and workspace dependencies. Generate Prisma Client first. This drill creates two disposable PostgreSQL containers and a private temporary archive. It uses generated keys and synthetic fixtures, restores into an empty database, verifies tenant and job binding and both key versions, then confirms that the rotated restored copy can be read with the current key alone.

```bash
pnpm db:generate
bash infrastructure/docker/log-restore-drill.sh
```

Use a separately authorized check with actual approved production backups and their keys before rollout. The disposable drill does not verify the production backup system's schedules, access controls, or retention settings.
