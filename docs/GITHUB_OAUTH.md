# GitHub OAuth setup

## Register a test OAuth App

1. Create a GitHub OAuth App for a non-production deployment. Set its authorization callback URL to the public API URL ending in `/api/github/callback`. Use HTTPS for deployed environments. An HTTP loopback URL is accepted for local development. Use the same hostname for the connect and callback requests so the browser sends the state cookie.
2. Set `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, and `GITHUB_OAUTH_CALLBACK_URL` in the API environment. Generate independent values for `GITHUB_OAUTH_GATEWAY_KEY` and `GITHUB_TOKEN_ENCRYPTION_KEY` with `openssl rand -hex 32`. Keep the gateway key in the gateway's secret store as well. Keep the encryption key available to every API replica and backed up separately from PostgreSQL. Existing ciphertext needs the current key until it is re-encrypted.
3. Set `DATABASE_URL` to the API's PostgreSQL connection. Use the Compose host `postgres` from a container and a loopback host from the development machine. Run `pnpm db:generate` and `pnpm --filter @devopsai/database exec prisma migrate deploy` with the migration target configured. A host run can load an ignored root `.env` from the repository root with `node --env-file=.env apps/api/src/server.ts`. With all GitHub OAuth settings empty, the API starts with its Phase 1 routes.

GitHub authorization uses S256 PKCE and requests `read:user` for account identity. The application stores the provider's token type, granted scope, and expiry when returned. If an expiring token needs replacement, reconnect the account. [GitHub OAuth web application flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)

## Authorize the organization at the gateway

This repository has no user-session or membership service. Deploy the API behind a trusted gateway with an identity and membership source. For `GET /api/github/connect`, the gateway must authenticate the browser user and verify they can manage GitHub connections for an existing DevOpsAI organization. After authorization, it injects two upstream request headers.

| Header | Value |
| --- | --- |
| `X-DevOpsAI-Gateway-Key` | The server-side value of `GITHUB_OAUTH_GATEWAY_KEY`. |
| `X-DevOpsAI-Organization` | The authorized organization's DevOpsAI UUID, derived by the gateway. |

Keep the API upstream private and strip both headers from all incoming client requests at the gateway before setting trusted values. Keep the key out of client code, responses, and logs. Publish the callback at the same hostname as the connect URL and allow the browser's top-level return from GitHub. The callback identifies the organization from PostgreSQL state and checks the browser cookie before any code exchange. Configure access logs and tracing to omit OAuth query strings, cookies, authorization headers, and gateway credentials.

Open the connect URL from the authorized browser on the gateway origin. After GitHub consent, expect HTTP 200 and `{"connected":true}`. The OAuth attempt expires after ten minutes and can be consumed once. The most recent connect request in a browser supplies the current cookie. Start a new attempt after an expired, canceled, or failed callback.

## Verify without GitHub credentials

Run `pnpm test` for the synthetic browser flow and token-security tests. To also test atomic state consumption and tenant-scoped account persistence, apply the migrations to a disposable PostgreSQL database and set `DEVOPSAI_OAUTH_TEST_DATABASE_URL` to its connection before running `pnpm --filter @devopsai/api test`.
