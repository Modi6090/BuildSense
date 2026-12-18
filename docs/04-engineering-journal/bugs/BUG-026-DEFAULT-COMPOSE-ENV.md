# BUG-026 — Example environment enabled partial GitHub integration

**2026-12-18.** README promises that copying .env.example enables the foundation stack with OAuth and webhooks disabled. However, its callback URL and webhook master key were populated while the required OAuth fields and database URL were empty. The API configuration treats any OAuth activation key or webhook master key as an opt-in signal, then rejects incomplete settings. This also risked running with a shared example signing key.

Blanked the example activation values and retained the callback URL as a configuration comment. A direct Node check parsed the actual example and verified `githubOAuthEnv`, `githubWebhookEnv` and `workflowQueueEnv` each returned undefined. The user’s ignored .env was preserved. See [QA](../../phases/PHASE_8_QA_REPORT.md) for isolated Compose health verification.
