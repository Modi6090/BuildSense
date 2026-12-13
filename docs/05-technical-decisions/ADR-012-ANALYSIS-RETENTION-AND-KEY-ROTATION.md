# ADR-012 — Analysis retention and log key rotation

## Decision

Use the following production defaults for DevOpsAI. Excerpt and analysis retention and versioned re-encryption are implemented as opt-in worker jobs. Backup expiry and provisioning new keys remain operator responsibilities. See the [log lifecycle runbook](../runbooks/LOG-LIFECYCLE.md).

| Data | Default |
| --- | --- |
| Encrypted GitHub Actions excerpts | Remove the excerpt 30 days after successful collection. |
| Analysis results and quoted evidence | Delete 90 days after analysis completes. Preserve separate workflow and job metadata. |
| Backups containing excerpts or results | Expire within 30 days of creation. Data already expired in the active database may remain in backups until those backups expire. |
| Active log encryption key | Rotate every 180 days and after suspected exposure. Store key material outside the database and source control. |

Production operators can shorten retention for their repositories. Extend it only when there is an explicit operational or policy need for the data. Treat redacted evidence as sensitive and keep organization authorization on reads.

## Implementation and verification

- Add an idempotent database-backed expiry job. Clear encrypted bytes and mark excerpts as expired, while preserving workflow and job metadata. Handle expired excerpts and retries in the scheduler, so expiry does not cause recollection or reanalysis. Remove analysis evidence with the result. Use tenant-scoped updates and coordinate with in-flight workers so a job cannot restore expired data accidentally.
- Add a key identifier alongside encrypted excerpts. Backfill metadata for the current key without altering existing ciphertext. Give workers both key versions before selecting the new write key. Keep tenant and job binding authenticated during re-encryption. Rewrite old-key rows in bounded transactions, using fresh nonces and verifying plaintext digest and length. Pause or roll back by selecting the old write key while both keys remain available.
- Audit counts by key identifier and run a restore drill. Retire an old key after no active data uses it and backups that require it have expired or been safely migrated. Suspected compromise requires immediate containment and rotation. Rotation does not undo prior disclosure.
- Verify expiry for eligible records, idempotency, active job coordination, cross-tenant isolation, mixed-key reads, failed and resumed re-encryption, and restore of a still-retained backup. Use isolated data before activating expiry or key rotation in production.

## Alternatives and trade-offs

Keeping data indefinitely makes historical investigation easier and increases storage volume and exposure. Expiring excerpts earlier reduces those costs and limits reanalysis of older runs. Retaining redacted analyses longer preserves useful investigation history. Rotating only after an incident avoids periodic work but leaves a single long-lived key. A versioned keyring and staged rollover add operational work while preserving access during normal rotation.

[Storage decision](ADR-010-MONITORING.md) · [Analysis architecture](ADR-011-FAILURE-ANALYSIS.md)
