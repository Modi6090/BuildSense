# DevOpsAI repository instructions

- Begin substantial work by reading the [context restoration guide](docs/08-project-memory/CONTEXT-RESTORE.md), inspecting Git status, and reading the relevant source and tests before editing.
- Preserve existing working-tree changes and inspect the existing architecture before proposing a rewrite. Prefer maintainable, modular and local-first solutions.
- Run relevant tests and distinguish what was executed from what was skipped or blocked. When interrupted, save an actionable checkpoint.
- Use Linux-compatible instructions, explain significant decisions and risky commands, and protect user data and credentials.
- When personal AI-Memory is available and authorized, consult the profile, current task, relevant project decisions and lessons. The repository handbook and [TASK_STATE.md](TASK_STATE.md) provide a portable checkpoint.

## ENGINEERING DOCUMENTATION POLICY

### Feature implementation

After significant feature work, update the phase and milestone reports. Link important changed files, update relevant architecture, record verification and its scope, and add the related Git commit when available.

### Bug fixing

After significant bug resolution, record the original error when preserved, the investigation, root cause, solution and verification. Use a separate bug ID for each incident. Update known issues and link to the bug record from the relevant session.

### Architectural changes

Create or update an ADR for significant architecture changes. Include alternatives, reasoning and trade-offs. Update architecture diagrams and related references.

### Development sessions

At the end of significant sessions, update current status, next steps, the session checkpoint and [TASK_STATE.md](TASK_STATE.md). Record a development session and timeline entry where appropriate. Include an exact next action that respects the authorized scope.

### Documentation integrity

- Use VERIFIED for evidence you checked, REPORTED for historical notes or external claims, and UNKNOWN for insufficient evidence. Keep implementation status distinct from evidence class.
- Record test results only when observed directly or supported by reliable scoped evidence. Include skipped and blocked checks.
- Preserve historical engineering records and distinguish implemented, planned, proposed and deprecated features.
- Keep credentials, passwords, tokens, API keys and private values out of documentation and logs.
- Use relative links and keep source, current status and historical reports synchronized. Link existing records instead of duplicating them.

Follow the [Codex documentation workflow](docs/templates/CODEX-DOCUMENTATION-WORKFLOW.md) and use its templates.
