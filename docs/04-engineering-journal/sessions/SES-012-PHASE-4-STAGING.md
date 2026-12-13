# SES-012 — Phase 4 staging verification

2026-12-13 · Phase 3 baseline 4194185 plus the Phase 4 working tree. Follow-up to [SES-011](SES-011-FAILURE-ANALYSIS.md).

## Scope and results

- VERIFIED with gh run list. The only failed run in the designated test repository was the previous intentional-exit fixture. No failed run was listed for the DevOpsAI repository. No remote changes were made.
- VERIFIED with disposable PostgreSQL 17 and Redis 7, prisma migrate deploy and a temporary Node harness. The Phase 3 monitor used the connected application OAuth credential to discover [run 49081630375](https://github.com/Modi6090/aura_ecommerce/actions/runs/49081630375) and collect job 150977739060. The 2,190-byte encrypted excerpt authenticated and matched the stored digest.
- VERIFIED the Phase 4 BullMQ consumer called local Ollama qwen2.5:0.5b and persisted results for both that real job and a separately seeded synthetic assertion job. The live job returned completed, category unknown, confidence 1.0, eight citations and zero fixes. That confidence is uncalibrated. This intentionally failed job does not establish diagnosis or fix quality on a real engineering regression. The synthetic job returned completed, category test, confidence 0.6 and citations including the line with the HTTP status assertion. Its cause correctly identified the assertion in the pnpm test step. It returned zero fixes.
- VERIFIED identical analysis responses directly through the staging API and through the Next.js rewrite. The same analysis URLs returned 404 for another tenant. The harness asserted omission of encryptedLog and inputDigest. The five Phase 3 metadata routes also passed through both paths.
- The harness exited successfully and cleaned up staging. The existing database was started for a read-only lookup of the connected OAuth grant and stopped afterward. The active database received no migration. Browser sign-in was outside test scope.

## Next check

Run a permitted workflow with a substantive error or stack trace through staging, then compare the proposed cause and any suggested fix against the cited lines. No application source files changed in this session.
