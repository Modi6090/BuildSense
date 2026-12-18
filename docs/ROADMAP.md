# Roadmap

1. Establish the workspace, service entry points, validated configuration, health endpoints, infrastructure, Prisma baseline, and automated smoke checks.
2. Add identities, organizations, workspaces, and role enforcement with tenant isolation tests.
3. Connect GitHub Apps, verify and deduplicate workflow webhooks, and persist workflow runs.
4. Fetch and sanitize failed run logs, then implement the provider-independent analysis pipeline and history.
5. Connect dashboard views to real data and verify the end-to-end failure investigation flow.

## Current phase sequence · 2026-12-13

The numbered list above records the original plan. Phase 2 delivered OAuth, repository management and reliable workflow webhooks. [Phase 3](phases/PHASE_3.md) adds discovery, attempt monitoring and protected log excerpts. Live staging acceptance passed with the connected OAuth app on a failed job. [Phase 4](phases/PHASE_4.md) implements redacted evidence selection and opt-in advisory AI analysis. A GitHub App remains an optional identity migration.

[Phase 5](phases/PHASE_5.md) adds intelligent failure insights and analytics over stored workflow attempts and retained Phase 4 analyses.

[Phase 8](phases/PHASE_8.md) adds drill-through from recurring signatures to affected attempts and retained job evidence. Phase 6 and 7 specifications remain undefined in repository history.
