# API

The Express API and internal FastAPI service each expose GET /health. A successful response is HTTP 200 with JSON containing status (ok) and service (api or ai-engine). Both endpoints measure process liveness. FastAPI also publishes its OpenAPI document at /openapi.json.

The worker also exposes an internal GET /health probe. It responds with HTTP 200 and service `worker` after a successful Redis ping, or HTTP 503 when Redis is unavailable.

## GitHub OAuth

| Method and path | Behavior |
| --- | --- |
| `GET /api/github/connect` | Requires organization authorization from the trusted gateway. Sets an HTTP-only browser cookie and returns a 302 redirect to GitHub with state and S256 PKCE. Returns 403 for an unauthorized organization or a cross-site launch. |
| `GET /api/github/callback` | Requires the original browser cookie and one unexpired state value. Consumes the state atomically before exchanging the code. Returns HTTP 200 with `connected: true` and the DevOpsAI `githubAccountId` after storing the encrypted credential. Returns 400 for invalid state or incomplete consent, 502 for GitHub exchange or identity errors, and a generic 500 for storage failures. |

Neither endpoint returns credentials. The callback derives its organization from the consumed state. Both responses use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. See the [GitHub OAuth setup guide](GITHUB_OAUTH.md) for the gateway contract and environment configuration.

## GitHub repositories

The trusted gateway must authenticate the caller and authorize management of GitHub connections for the organization on every request. Its upstream organization header is the sole source of tenant identity.

| Method and path | Input and response |
| --- | --- |
| `GET /api/github/repositories` | Optional `page` (default 1), `perPage` (default 30, maximum 100), and `githubAccountId`. HTTP 200 returns `repositories`, `page`, `perPage`, `nextPage` (number or null), and `githubAccountId`. Each repository includes GitHub `id` as a decimal string, `name`, `owner`, `url`, `visibility`, `defaultBranch`, and `isPrivate`. |
| `POST /api/repositories` | JSON with `githubRepositoryId` (decimal string or safe positive integer) and optional `githubAccountId`. The API confirms that the account has explicit access in GitHub before writing. HTTP 201 returns the DevOpsAI connection `id`, account ID, GitHub repository ID, and metadata. An existing active connection returns 409. Reconnecting a disconnected repository reuses its original connection ID. |
| `DELETE /api/repositories/:id` | Use the DevOpsAI connection UUID from POST. HTTP 204 marks the connection disconnected and retains workflow runs and webhook events. Repeating the request returns 204. A missing or foreign-organization connection returns 404. |

When more than one account is connected, provide the DevOpsAI `githubAccountId` returned by OAuth. An ambiguous account returns 409. Invalid input returns 400. POST returns 415 for an unsupported content type and 413 for a body over 4 KiB. An expired or revoked token returns 401 with a reconnect message. Gateway and GitHub permission errors return 403. A missing account or repository outside the account's accessible list returns 404. GitHub rate limits return 429 with `Retry-After`. GitHub transport and upstream failures return a generic 502. Storage and token decryption failures return a generic 500. Responses are uncached and omit tokens and provider error bodies. [GitHub authenticated repository listing](https://docs.github.com/en/rest/repos/repos#list-repositories-for-the-authenticated-user) · [GitHub rate-limit responses](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api)

## GitHub webhooks

`POST /api/webhooks/github?connectionId=<repository connection UUID>` accepts uncompressed `application/json` up to 1 MiB. Supply `X-GitHub-Event`, a UUID `X-GitHub-Delivery`, and `X-Hub-Signature-256` computed with the connection-specific secret.

| Status | Meaning |
| --- | --- |
| 202 | A verified workflow delivery and its run projection were persisted. |
| 200 | Same-connection duplicate, signed ping or signed unsupported event. |
| 400 | Invalid routing or headers, JSON, or workflow payload. |
| 401 | Missing, malformed or incorrect signature. |
| 404 | Unavailable, disconnected or mismatched connection, or delivery owned by another connection. |
| 413 / 415 | Oversized body or unsupported body encoding or type. |
| 503 | Persistence failed. Delivery was not acknowledged as accepted. |

See [webhook architecture](01-architecture/WEBHOOK-ARCHITECTURE.md).
