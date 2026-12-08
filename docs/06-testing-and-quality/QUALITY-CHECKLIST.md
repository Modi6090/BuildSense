# Quality checklist

Use this checklist for changes within the relevant scope.

- [ ] Record revision, branch, local modifications, environment and verification boundaries.
- [ ] Run relevant tests and separately record skips, failures and blockers.
- [ ] Exercise invalid input, permission checks and cross-tenant behavior for identity-bound endpoints.
- [ ] Test concurrent requests and retry semantics when operations can race or repeat.
- [ ] Apply migration changes on isolated PostgreSQL and compare live schema with Prisma.
- [ ] Confirm process health, dependency readiness and configuration are tested at the appropriate layers.
- [ ] For live GitHub acceptance, use an authorized non-production repository and verify expected data or job side effects.
- [ ] Record known issues and update the phase, milestone and session links.

See [test strategy](TEST-STRATEGY.md) and [workflow](../templates/CODEX-DOCUMENTATION-WORKFLOW.md).
