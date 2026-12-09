# GitHub OAuth setup

## Register a test OAuth App

1. Create a GitHub OAuth App for a non-production deployment. Set its authorization callback URL to the public API URL ending in `/api/github/callback`. Use HTTPS for deployed environments. An HTTP loopback URL is accepted for local development. Use the same hostname for the connect and callback requests so the browser sends the state cookie.
2. Set `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, and `GITHUB_OAUTH_CALLBACK_URL` in the API environment. Generate independent values for `GITHUB_OAUTH_GATEWAY_KEY` and `GITHUB_TOKEN_ENCRYPTION_KEY` with `openssl rand -hex 32`. Keep the gateway key in the gateway's secret store as well. Keep the encryption key available to every API replica and backed up separately from PostgreSQL. Existing ciphertext needs the current key until it is re-encrypted.
3. Set `DATABASE_URL` to the API's PostgreSQL connection. Use the Compose host `postgres` from a container and a loopback host from the development machine. Run `pnpm db:generate` and `pnpm --filter @devopsai/database exec prisma migrate deploy` with the migration target configured. A host run can load an ignored root `.env` from the repository root with `node --env-file=.env apps/api/src/server.ts`. With all GitHub OAuth settings empty, the API starts with its Phase 1 routes.

GitHub authorization uses S256 PKCE and requests `read:user` for account identity. The application stores the provider's token type, granted scope, and expiry when returned. If an expiring token needs replacement, reconnect the account. [GitHub OAuth web application flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)

## Authorize the organization at the gateway

This repository has no user-session or membership service. Deploy the API behind a trusted gateway with an identity and membership source. For the connect and repository management routes, the gateway authenticates the browser user and verifies they can manage GitHub connections for an existing DevOpsAI organization. After authorization, it injects two upstream request headers.

| Header | Value |
| --- | --- |
| `X-DevOpsAI-Gateway-Key` | The server-side value of `GITHUB_OAUTH_GATEWAY_KEY`. |
| `X-DevOpsAI-Organization` | The authorized organization's DevOpsAI UUID, derived by the gateway. |

Keep the API upstream private and strip both headers from all incoming client requests at the gateway before setting trusted values. Keep the key out of client code, responses, and logs. Publish the callback at the same hostname as the connect URL and allow the browser's top-level return from GitHub. The callback identifies the organization from PostgreSQL state and checks the browser cookie before any code exchange. Configure access logs and tracing to omit OAuth query strings, cookies, authorization headers, and gateway credentials.

Open the connect URL from the authorized browser on the gateway origin. After GitHub consent, expect HTTP 200 with `connected: true` and a DevOpsAI `githubAccountId`. The OAuth attempt expires after ten minutes and can be consumed once. The most recent connect request in a browser supplies the current cookie. Start a new attempt after an expired, canceled, or failed callback.

## Manage repositories

Repository management uses the connected account's GitHub permissions. To enable private repository access, set `GITHUB_OAUTH_PRIVATE_REPOSITORIES=true` and reconnect the account. This adds the GitHub OAuth App `repo` scope, which grants broad repository access. Leave the setting at its default of `false` for public-only setup. A token already granted repository access retains its GitHub permissions until changed or revoked at GitHub. [GitHub OAuth App scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)

List repository candidates with `GET /api/github/repositories`, then pass the GitHub repository ID to `POST /api/repositories`. If the organization has multiple connected accounts, use the account ID from the OAuth callback in both requests. Keep the returned DevOpsAI repository UUID for disconnection. See the [API reference](API.md#github-repositories) for payloads and status codes.

Repository access is checked against the selected account's authenticated GitHub repository list, which can contain owned repositories, collaborator repositories, and repositories accessible through organization membership. Each connection belongs to the DevOpsAI organization authorized by the gateway. Reconnecting after disconnection restores the same local record and keeps its previous workflow runs and webhook events.

## Verify without GitHub credentials

Run `pnpm test` for the synthetic GitHub responses and security tests. To also test PostgreSQL state consumption and the repository lifecycle, apply the migrations to a disposable PostgreSQL database and set `DEVOPSAI_OAUTH_TEST_DATABASE_URL` and `DEVOPSAI_REPOSITORY_TEST_DATABASE_URL` to its connection before running `pnpm --filter @devopsai/api test`.

## Configure a repository webhook

1. Use an authorized non-production repository. Connect it in DevOpsAI and retain the connection UUID returned by the API.
2. Generate an independent 32-byte master key with `openssl rand -hex 32` and store it as `GITHUB_WEBHOOK_MASTER_KEY` on the API server. All API replicas need the same key.
3. In a private administrative environment, use the application derivation helper `webhookSigningSecret` from `apps/api/src/github-webhook.ts`. Pass the decoded master key and connection UUID. Give GitHub only the derived hex secret, through its webhook settings. Treat it as sensitive and keep it out of logs, shell history and Git.
4. Under the repository's webhook settings, configure the payload URL `https://<public-host>/api/webhooks/github?connectionId=<connection-uuid>`, content type `application/json`, SSL verification, and workflow run events. Forward the request without modifying its body. The signing key is separate from the OAuth credentials.
5. Verify the signed ping, trigger an authorized workflow, and check delivery and processing. Redeliver a prior delivery and check that no additional logical event is created.

A repository owner with webhook management rights configures the hook manually. Replacing the master key requires reprovisioning every derived repository webhook secret.

An operator can derive the secret into a private file from an ignored deployment environment file. Substitute the DevOpsAI connection UUID and run from the repository root.

```sh
webhook_secret_dir=$(mktemp -d)
CONNECTION_ID='<connection-uuid>' WEBHOOK_SECRET_PATH="$webhook_secret_dir/secret" \
  node --env-file=.env --input-type=module -e '
    import { writeFileSync } from "node:fs";
    import { webhookSigningSecret } from "./apps/api/src/github-webhook.ts";
    const key = process.env.GITHUB_WEBHOOK_MASTER_KEY ?? "";
    const id = process.env.CONNECTION_ID ?? "";
    if (!/^[a-f0-9]{64}$/i.test(key) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) process.exit(1);
    const secret = webhookSigningSecret(Buffer.from(key, "hex"), id);
    writeFileSync(process.env.WEBHOOK_SECRET_PATH, secret, { mode: 0o600, flag: "wx" });
  '
```

Copy the secret from the private file into GitHub's webhook settings, then remove the temporary file and directory. Use the GitHub delivery interface to redeliver a failed request after restoring service. GitHub does not automatically redeliver failed webhook deliveries. See the [GitHub webhook verification guide](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) and [delivery handling guide](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries).
