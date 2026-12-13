# SES-010 — Failed run acceptance

2026-12-13 · feature/phase-2-github-integration · dd001ac plus working tree. Follow-up to [SES-009](SES-009-LIVE-COLLECTION.md).

- VERIFIED after browser reauthorization. The connected OAuth credential returned HTTP 302 for the same job log that previously returned HTTP 403.
- VERIFIED with git push and gh run view. The approved temporary branch in the designated public test repository triggered [run 49081630375](https://github.com/Modi6090/aura_ecommerce/actions/runs/49081630375). Job 150977739060 failed at the intended step.
- VERIFIED with prisma migrate deploy and a temporary Node harness using the real BullMQ [worker](../../../apps/worker/src/pipeline.ts), isolated PostgreSQL and Redis, the renewed OAuth credential and an independent staging encryption key. Discovery and synchronization captured the failed run and job. Collection stored 2,190 bytes without truncation. Authenticated decryption recovered the fixture marker. Length and SHA-256 matched the stored metadata.
- VERIFIED all five monitoring routes returned HTTP 200 both directly and through the production Next.js rewrite. The log endpoint matched the database status, digest, length and truncation. Encrypted bytes were omitted.
- VERIFIED temporary branch deletion and isolated staging cleanup. Restored the stopped local services and default OAuth request configuration. The authorized OAuth connection remains active in GitHub. The active database was used to read the renewed credential and received no Phase 3 migration. Browser monitoring navigation and production deployment were outside acceptance scope.

Phase 3 staging acceptance passed. Before Phase 4 implementation, define the sanitization, evidence selection, retention and key rotation policies described in [ADR-010](../../05-technical-decisions/ADR-010-MONITORING.md).
