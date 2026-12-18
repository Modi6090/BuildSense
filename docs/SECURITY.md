# Security

Phase 1 validates service configuration and avoids returning credentials in health responses. Local development bindings are restricted to loopback. Before adding integration endpoints, implement organization-scoped authorization, restricted CORS, and rate limits. Verify GitHub signatures over raw request bytes before processing events. Encrypt credentials at rest and redact build logs before they reach the analysis provider. Treat logs and model output as untrusted and keep recommendations advisory.

## Actions monitoring

Limit monitoring to approved repositories. Enabling it processes all active connections, including historical runs. GitHub OAuth uses the existing authenticated encryption envelope and tenant/account binding. Only the fixed GitHub API receives the token. Metadata requests use manual redirect handling and a 4 MiB response limit. The job log endpoint accepts direct bytes or one HTTPS redirect to productionresults-prefixed Azure Blob accounts or pipelines.actions.githubusercontent.com. Reject user information, nonstandard ports, other hosts and subsequent redirects. Never log signed URLs, raw responses or errors carrying provider data. Use deployment egress controls as additional protection.

Logs are untrusted bytes. Keep an independent random 32-byte ACTIONS_LOG_KEY available to workers and protected separately from database backups. AES-256-GCM uses a random 12-byte nonce, ciphertext and 16-byte tag. Associated data is the UTF-8 JSON array of job-log-v1, organization UUID and job UUID. Store at most 262144 bytes per job. No raw log route or execution path exists. Access to encrypted data and backups needs a retention policy. Losing the key loses access to historical logs. Re-encrypt before changing it. Redact and isolate untrusted content before any Phase 4 model call.

The existing private-repository OAuth switch requests broad repo access. Never grant it implicitly. Evaluate a GitHub App with Actions read permission for a narrower future deployment.

## Failure analysis

The Phase 4 worker authenticates the log envelope and verifies its digest before analysis. It strips terminal controls and redacts recognizable credentials, private keys, URLs and contact data before selecting evidence. A loopback model gets redacted evidence as untrusted input and has no tools. Responses pass strict shape and evidence-reference validation and remain advisory. Review any suggested command before use. The caller sees only the tenant-scoped result and sanitized provider error categories. Model confidence and redaction are limited by the evidence and recognizable patterns.

[Phase 4 architecture decision](05-technical-decisions/ADR-011-FAILURE-ANALYSIS.md)

The [production retention and key rotation decision](05-technical-decisions/ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md) sets expiry periods and a staged key rollover. Worker expiry and mixed-key support are opt-in. The [log lifecycle runbook](runbooks/LOG-LIFECYCLE.md) covers deployment, backup lifecycle, restore testing and key retirement.

## Phase 8 investigation review

The investigation route is mounted behind the same verified Clerk admin or trusted gateway resolver as Phase 5. Repository ownership and active status are queried inside the repeatable-read transaction. The shared signature query scopes runs, jobs and analysis versions using composite tenant relationships and the current digest. Pagination and date bounds apply before response construction. The API explicitly selects diagnosis and evidence fields from retained redacted results, never encrypted log bytes or OAuth material. The dashboard renders strings as React text, including remediation examples and evidence, and uses a fixed GitHub origin for attempt links. The investigation page uses a no-referrer policy. Treat the signature and evidence as private application data and exclude query strings from external access logs.

Production HTTPS, ingress rate limiting, deployment-specific key custody, the Clerk session and app OAuth acceptance require a designated environment. The local feature has a 15-second transaction timeout and bounded pages and date ranges. A live hosted load test remains pending. See [Phase 8](phases/PHASE_8.md) and the [handoff](phases/PHASE_8_QA_REPORT.md).

The 2026-12-18 registry audit triggered a targeted Next.js 15 patch and scoped same-major PostCSS and semver overrides. The follow-up audit reports three high advisories in Prisma configuration tooling, zero moderate and zero critical. The newest 6.19.x Prisma configuration package listed by the registry still pins deepmerge-ts 7.1.5 and Effect 3.21.0, so an upstream patch alone cannot clear the entire finding set. See the [QA report](phases/PHASE_8_QA_REPORT.md#10-security-findings-and-fixes) for the applicability review and references.
