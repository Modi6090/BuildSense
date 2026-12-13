# SES-009 — Live Actions collection

2026-12-13 · feature/phase-2-github-integration · dd001ac plus working tree. Follow-up to [SES-008](SES-008-MONITORING.md).

## Objective and scope

Verify [Phase 3](../../phases/PHASE_3.md) against the connected test repository. The existing stack was stopped. Started its PostgreSQL container for read-only connection lookup. No migration or credential change on that database.

## Commands and evidence

- VERIFIED with docker compose ps, docker compose start postgres, psql, gh api and a temporary Node probe. The connected app listed jobs with HTTP 200 but received HTTP 403 for the log. Its grant lacked repo scope. The CLI account received HTTP 302 for the same job. The precise provider policy is UNKNOWN.
- VERIFIED with docker run, prisma migrate deploy and a temporary Node harness using the real [pipeline](../../../apps/worker/src/pipeline.ts), isolated PostgreSQL 17 and Redis 7, independent ephemeral keys and an encrypted CLI credential. Discovery found attempt 3 of the only workflow run. Its one successful job reached collected. The [collector](../../../apps/worker/src/collect.ts) followed the signed redirect without an allowlist change. AES-GCM decryption authenticated the stored excerpt. SHA-256 and byte count matched, 2,105 bytes, untruncated.
- VERIFIED all five [metadata endpoints](../../../apps/api/src/monitoring.ts) returned 200 directly and through the production Next.js rewrite using staging gateway headers. Digest, size, status and truncation matched. No encryptedLog field appeared. Browser sign-in and the active app deployment were outside this check.

## Resume

The existing fixture has no failure input and all three attempts succeeded. Confirm app authorization and repeat collection on an approved failing workflow. Do not infer app authorization from CLI success.
