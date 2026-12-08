# API design

The [API reference](../API.md) owns paths, parameters, response fields and status codes. Here the design boundaries are the authenticated browser, the private upstream API, and GitHub.

- The gateway strips caller-supplied upstream headers, authenticates the user, and injects the authorized DevOpsAI organization.
- The OAuth callback resolves tenant identity through one-time browser-bound state. It can receive the top-level redirect from GitHub.
- Repository operations validate input and authorize scope before reading the credential or mutating a connection. GitHub response data is reduced to the supported metadata.
- Provider and internal errors use controlled public messages. OAuth and repository responses use `Cache-Control: no-store`.
- The API health endpoint is a liveness check. Check the database and provider independently for integration readiness.

See [GitHub configuration](../GITHUB_OAUTH.md) and [security history](../SECURITY.md).
