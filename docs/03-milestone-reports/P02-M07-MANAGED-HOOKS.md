# P02-M07 — Webhook lifecycle automation

## Objective and revision

2026-12-13, feature/phase-2-github-integration, working tree based on dd001ac. Automate setup, verification, repair, redelivery and removal.

## Completion criteria

- [x] VERIFIED locally with mocked provider responses and disposable PostgreSQL.
- [ ] UNKNOWN live authorization, tunnel delivery and GitHub redelivery.

## Work and files

[Lifecycle service](../../apps/api/src/hook-manager.ts), [routes](../../apps/api/src/repositories.ts), [dashboard](../../apps/dashboard/app/webhook-controls.tsx), [tests](../../apps/api/src/hook-manager.test.ts), [decision](../05-technical-decisions/ADR-009-MANAGED-HOOKS.md).

## Verification and next step

See [session](../04-engineering-journal/sessions/SES-007-HOOKS.md) and [rollout](../GITHUB_OAUTH.md#automatic-setup). Phase 3 remains gated on live acceptance.

2026-12-13 · VERIFIED four processed workflow receipts and [delivery lookup repair](../04-engineering-journal/bugs/BUG-016-DELIVERY-ID.md). Live duplicate redelivery remains pending.

2026-12-13 · VERIFIED [live duplicate replay](../PHASE_2_QA_REPORT.md#live-duplicate-delivery-verification--2026-12-13) passed. Next review remaining release criteria.
