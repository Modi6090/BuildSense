# API

The Express API and internal FastAPI service each expose GET /health. A successful response is HTTP 200 with JSON containing status (ok) and service (api or ai-engine). Both endpoints measure process liveness. FastAPI also publishes its OpenAPI document at /openapi.json.

The worker also exposes an internal GET /health probe. It responds with HTTP 200 and service `worker` after a successful Redis ping, or HTTP 503 when Redis is unavailable.
