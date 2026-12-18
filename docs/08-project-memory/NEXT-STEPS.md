# Next steps

**2026-12-18** · Review the Phase 8 candidate and identify the hosted staging URL, mapped Clerk administrator and app GitHub authorization. Follow the [hosted acceptance procedure](../phases/PHASE_8_QA_REPORT.md#18-hosted-phase-5-acceptance--blocked).

**2026-12-15** · Confirm the hosted staging target and exercise the signed-in dashboard with the application's GitHub connection. See [M8](../03-milestone-reports/P05-M08-INTEGRATION-AND-QA.md).

**2026-12-15** · Review the Phase 5 diff on a dedicated branch, apply the analytics index migration to staging, and compare a representative repository's outcomes and recurrence with its stored attempts. [Phase 5 report](../phases/PHASE_5.md)

**2026-12-13** · [SES-018](../04-engineering-journal/sessions/SES-018-PRODUCTION-ROLLOUT-PREFLIGHT.md) · VERIFIED release candidate af9ff6a built and passed migration and health checks in isolated Compose. No production destination is configured in the checkout. Next confirm the deployment host and verify its backup and secrets, then perform cutover.

## Earlier checkpoints

| Priority | Task | Dependency and completion criteria |
| --- | --- | --- |
| 1 | Run live Phase 2 acceptance when non-production prerequisites are available. | Use the [GitHub guide](../GITHUB_OAUTH.md#configure-a-repository-webhook), verify OAuth and repository scope, trigger a real workflow and redelivery, and check one durable event and one logical job per delivery UUID. |
| 2 | Record live results and review open release risks. | Update the [QA report](../PHASE_2_QA_REPORT.md#phase-3-entry-audit), then follow the [Phase 3 checkpoint](../phases/PHASE_3.md) after acceptance passes. |

See [active tasks](ACTIVE-TASKS.md).

2026-12-13 · [P02-M07 managed webhooks](../03-milestone-reports/P02-M07-MANAGED-HOOKS.md) · VERIFIED locally. Next configure [stable ingress and authorization](../GITHUB_OAUTH.md#automatic-setup) for live acceptance.

2026-12-13 · VERIFIED local deployment and eight migrations. [Next supply ngrok origin](../../TASK_STATE.md).

2026-12-13 · VERIFIED four processed workflow receipts and [delivery lookup repair](../04-engineering-journal/bugs/BUG-016-DELIVERY-ID.md). Live duplicate redelivery remains pending.

2026-12-13 · VERIFIED [live duplicate replay](../PHASE_2_QA_REPORT.md#live-duplicate-delivery-verification--2026-12-13) passed. Next review remaining release criteria.
