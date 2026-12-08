# P02-M02 — GitHub OAuth

**Status: implemented.** Connect a GitHub account to an authorized DevOpsAI organization.

- [x] Opt-in configuration and trusted gateway launch.
- [x] Browser-bound, expiring, one-time state and S256 PKCE.
- [x] Server-side code exchange with AES-256-GCM credential storage.
- [ ] Live GitHub smoke test with an authorized test gateway and OAuth App.

**VERIFIED** in `6dfe1f5`: [OAuth router](../../apps/api/src/github-oauth.ts), [state migration](../../packages/database/prisma/migrations/20261208000100_github_oauth/migration.sql), and [tests](../../apps/api/src/github-oauth.test.ts). The browser callback derives tenant scope from the consumed state.

**REPORTED** in [TASK_STATE](../../TASK_STATE.md): 11 cases passed with mocked GitHub and disposable PostgreSQL. Historical migration checks preserved existing account ciphertext. The current [GitHub guide](../GITHUB_OAUTH.md) defines gateway setup and configuration.
