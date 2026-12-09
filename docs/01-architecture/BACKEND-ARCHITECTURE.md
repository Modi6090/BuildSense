# Backend architecture

| Boundary | Responsibility and code |
| --- | --- |
| Entry point | Read validated configuration, initialize Prisma when OAuth is enabled, mount routers, and close connections on shutdown. [Server](../../apps/api/src/server.ts) |
| HTTP application | Mount route groups and normalize missing routes and request faults. [App](../../apps/api/src/app.ts) |
| OAuth | Validate gateway context for launch, bind state to browser, exchange code, and upsert encrypted credentials. [Router](../../apps/api/src/github-oauth.ts) · [Store](../../apps/api/src/github-oauth-store.ts) · [Encryption](../../apps/api/src/github-token.ts) |
| Repository management | Scope account selection and mutations to the trusted tenant, check GitHub access and translate provider failures. [Router](../../apps/api/src/repositories.ts) · [Client](../../apps/api/src/github-repository-client.ts) · [Store](../../apps/api/src/repository-store.ts) |
| Webhook intake | Verify raw-byte signatures, resolve an active tenant connection, and persist each unique delivery with its run projection. [Route](../../apps/api/src/github-webhook.ts) |
| Queue boundary | Dispatch durable pending events, process workflow snapshots, and report dependency health. [Worker](../../apps/worker/src/index.ts) |
| Python boundary | Return a typed liveness response and expose FastAPI OpenAPI metadata. [AI engine](../../apps/ai-engine/app/main.py) |

The Express gateway helper validates a shared key and UUID. Authentication of a real user and their membership belongs to the external gateway. See [ADR-006](../05-technical-decisions/ADR-006-TRUSTED-GATEWAY.md).
