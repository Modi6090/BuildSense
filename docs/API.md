# API

The Express API and internal FastAPI service each expose GET /health. A successful response is HTTP 200 with JSON containing status (ok) and service (api or ai-engine). Both endpoints measure process liveness. FastAPI also publishes its OpenAPI document at /openapi.json.

The worker also exposes an internal GET /health probe. It responds with HTTP 200 and service `worker` after a successful Redis ping, or HTTP 503 when Redis is unavailable.

## GitHub OAuth

| Method and path | Behavior |
| --- | --- |
| `GET /api/github/connect` | Requires organization authorization from the trusted gateway. Sets an HTTP-only browser cookie and returns a 302 redirect to GitHub with state and S256 PKCE. Returns 403 for an unauthorized organization or a cross-site launch. |
| `GET /api/github/callback` | Requires the original browser cookie and one unexpired state value. Consumes the state atomically before exchanging the code. Returns HTTP 200 with `{"connected":true}` after storing the encrypted credential. Returns 400 for invalid state or incomplete consent, 502 for GitHub exchange or identity errors, and a generic 500 for storage failures. |

Neither endpoint returns credentials. The callback derives its organization from the consumed state. Both responses use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. See the [GitHub OAuth setup guide](GITHUB_OAUTH.md) for the gateway contract and environment configuration.
