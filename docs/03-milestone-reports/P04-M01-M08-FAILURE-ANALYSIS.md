# P04-M01 through M08 — Failure analysis

| Milestone | Implementation | Verification |
| --- | --- | --- |
| M1 | [Schema](../../packages/database/prisma/schema.prisma) and [additive migration](../../packages/database/prisma/migrations/20261213020000_failure_analysis/migration.sql) | Fresh migration, drift check, inverse in a rolled-back transaction and composite foreign-key integration check. |
| M2 | [Authenticated log opening and evidence selection](../../apps/worker/src/analysis/evidence.ts) | Encryption compatibility, tampering, redaction, source line numbers, step tracking and limits. |
| M3 | [Local provider adapters](../../apps/worker/src/analysis/provider.ts) and [response schema](../../apps/worker/src/analysis/response.ts) | Mocked Ollama and llama.cpp protocols, deadlines, rate limits and response validation. |
| M4 | [Ordered rules](../../apps/worker/src/analysis/classify.ts) | All twelve categories covered by representative examples. |
| M5 | [Evidence validation and diagnosis](../../apps/worker/src/analysis/analyze.ts) | Invalid references rejected and generic exit codes produce insufficient findings. |
| M6 | [Advisory fix validation](../../apps/worker/src/analysis/response.ts) | Required fields, risks and verification tested, with no execution path. |
| M7 | [BullMQ and persistence](../../apps/worker/src/analysis/queue.ts) and [authorized reads](../../apps/api/src/failure-analysis.ts) | Disposable database and Redis test covers filtering, retry, deduplication, claim expiry and tenant boundaries. |
| M8 | [QA report](../phases/PHASE_4_QA_REPORT.md) | Phase 3 entry evidence, regression outcomes, smoke test scope and remaining activation work. |

[Phase 4 implementation and activation](../phases/PHASE_4.md)

The post-acceptance lifecycle work is recorded in [SES-016](../04-engineering-journal/sessions/SES-016-LOG-LIFECYCLE.md). Log expiry and rotation are opt-in, and the disposable backup restore passed.
