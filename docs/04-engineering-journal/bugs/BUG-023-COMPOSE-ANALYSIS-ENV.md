# BUG-023 — Compose worker omitted failure analysis settings

**2026-12-18.** The worker reads six `FAILURE_ANALYSIS_*` settings, and the environment example documents them, but the Compose worker service omitted all six. As a result the worker could not activate the documented feature through base Compose environment configuration. Forwarded the settings with existing defaults, preserving opt-in activation and the provider's loopback-only validation. Deployment still requires a reachable model inside the worker network namespace.

See [Compose](../../../compose.yaml), [provider configuration](../../../apps/worker/src/analysis/provider.ts), and the [rollout runbook](../../runbooks/PRODUCTION-ROLLOUT.md).
