# Security

Phase 1 validates service configuration and avoids returning credentials in health responses. Local development bindings are restricted to loopback. Before adding integration endpoints, implement organization-scoped authorization, restricted CORS, and rate limits. Verify GitHub signatures over raw request bytes before processing events. Encrypt credentials at rest and redact build logs before they reach the analysis provider. Treat logs and model output as untrusted and keep recommendations advisory.
