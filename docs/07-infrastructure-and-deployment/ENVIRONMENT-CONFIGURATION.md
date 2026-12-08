# Environment configuration

| Variable | Scope and purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Required by Compose to initialize the PostgreSQL service. An existing volume retains its original database credentials. |
| `DATABASE_URL` | Prisma target for migration commands and API database access when OAuth is enabled. An exported value takes precedence over the package file. |
| `API_HOST`, `API_PORT` | API defaults to loopback and port 4000. Compose binds inside the container and publishes on host loopback. |
| `REDIS_URL`, `WORKER_HOST`, `WORKER_PORT` | Redis endpoint is required for the worker. Worker defaults to loopback and port 4001. |
| `AI_HOST`, `AI_PORT` | AI engine defaults to loopback and port 8000. Compose sets the internal bind address. |
| `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_CALLBACK_URL` | Optional integration group. Supply all required OAuth values together. |
| `GITHUB_OAUTH_GATEWAY_KEY`, `GITHUB_TOKEN_ENCRYPTION_KEY` | Independent server-side keys, each 32 bytes encoded in hex. |
| `GITHUB_OAUTH_PRIVATE_REPOSITORIES` | Opt in to requesting the broad GitHub OAuth repository scope on future authorization. |
| `DEVOPSAI_OAUTH_TEST_DATABASE_URL`, `DEVOPSAI_REPOSITORY_TEST_DATABASE_URL` | Enable integration cases against a disposable migrated PostgreSQL database. |

See [TypeScript config](../../packages/config/src/env.ts), [Python settings](../../apps/ai-engine/app/settings.py), and [OAuth setup](../GITHUB_OAUTH.md). Use ignored environment files or a secret store. Record variable names and redacted symptoms in documentation.
