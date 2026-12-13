# GitHub OAuth setup

## Use Clerk for DevOpsAI sign-in

1. Create a Clerk development application and enable Organizations. Sign in to the DevOpsAI dashboard, create or select a Clerk organization, and use a member with the `org:admin` role to manage GitHub connections.
2. Apply the database migrations. In an administrative PostgreSQL session, link the Clerk organization ID to the **existing DevOpsAI organization UUID**. Confirm exactly one intended row is updated.

   ```sql
   UPDATE organizations
   SET clerk_organization_id = '<clerk-org-id>'
   WHERE id = '<devopsai-org-uuid>'::uuid
     AND clerk_organization_id IS NULL
   RETURNING id, slug;
   ```

3. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on the dashboard and API, and `CLERK_SECRET_KEY` in the server environments of both services. Keep the secret key out of browser code and public environment variables. Compose reads these from the root `.env`. For host development, set both Clerk keys in the ignored `apps/dashboard/.env.local` and start the API with its server-side environment. The optional API-only `CLERK_JWT_KEY` accepts Clerk's PEM public key for networkless verification.
4. Register the GitHub OAuth callback on the **dashboard origin**, for example `http://127.0.0.1:3000/api/github/callback` for local development. Use the same URL in `GITHUB_OAUTH_CALLBACK_URL`. Next.js forwards the GitHub connection and repository routes to Express. Host development defaults to `http://127.0.0.1:4000`; Compose builds the dashboard with `http://api:4000` as the upstream.
5. Open the dashboard, sign in, select the mapped organization, and choose **Connect GitHub**. Repository POST and DELETE requests need the dashboard origin and a verified Clerk administrator session. Keep the API private behind the same-origin dashboard routes. Route the public webhook separately to Express as described below.

Clerk mode resolves the tenant from the verified active organization and ignores the legacy gateway headers. The GitHub callback uses the original browser-bound state and PKCE. The current GitHub OAuth settings still require a valid gateway key for compatibility with the legacy configuration schema. Keep both the gateway key and token encryption key on the API server. Use development keys for local testing and configure the production origin in Clerk for deployment.

## Register a test OAuth App

1. Create a GitHub OAuth App for a non-production deployment. Set its authorization callback URL to the public integration origin ending in `/api/github/callback`. Use the dashboard origin for Clerk mode or the trusted gateway origin for legacy mode. Use HTTPS for deployed environments. An HTTP loopback URL is accepted for local development. Use the same hostname for the connect and callback requests so the browser sends the state cookie.
2. Set `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, and `GITHUB_OAUTH_CALLBACK_URL` in the API environment. Generate independent values for `GITHUB_OAUTH_GATEWAY_KEY` and `GITHUB_TOKEN_ENCRYPTION_KEY` with `openssl rand -hex 32`. If you use the legacy gateway, store its copy of the gateway key in the gateway's secret store. Keep the encryption key available to every API replica and backed up separately from PostgreSQL. Existing ciphertext needs the current key until it is re-encrypted.
3. Set `DATABASE_URL` to the API's PostgreSQL connection. Use the Compose host `postgres` from a container and a loopback host from the development machine. Run `pnpm db:generate` and `pnpm --filter @devopsai/database exec prisma migrate deploy` with the migration target configured. A host run can load an ignored root `.env` from the repository root with `node --env-file=.env apps/api/src/server.ts`. With all GitHub OAuth settings empty, the API starts with its Phase 1 routes.

GitHub authorization uses S256 PKCE and requests `read:user` for account identity. The application stores the provider's token type, granted scope, and expiry when returned. If an expiring token needs replacement, reconnect the account. [GitHub OAuth web application flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)

## Authorize the organization at the gateway

For deployments with both Clerk keys unset, deploy the API behind a trusted gateway with an identity and membership source. For the connect and repository management routes, the gateway authenticates the browser user and verifies they can manage GitHub connections for an existing DevOpsAI organization. After authorization, it injects two upstream request headers.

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

### Automatic setup

1. Keep the existing private `GITHUB_WEBHOOK_MASTER_KEY` in the ignored root `.env`. On a fresh installation generate an independent 32-byte hex value once. Never reuse an example value. Preserve this key across rebuilds and back it up securely.
2. Provide a stable HTTPS origin such as `GITHUB_WEBHOOK_ORIGIN=https://hooks.example.org`. Forward only the exact path `/api/webhooks/github` with its query string, headers and raw body to the API. Leave the origin empty for manual mode.
3. With DATABASE_URL targeting the intended PostgreSQL instance, run `pnpm --filter @devopsai/database exec prisma migrate deploy` and `pnpm db:generate`. Rebuild the API and dashboard with `docker compose --profile app up -d --build api dashboard`. Ensure all replicas have the same configuration.
4. As a mapped Clerk organization administrator, choose **Connect GitHub** once to authorize webhook management, then return to the dashboard. Public mode adds `admin:repo_hook`. Private access uses the broader `repo` scope. The GitHub user needs repository webhook administration rights. See [GitHub OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) and [repository webhooks](https://docs.github.com/en/rest/repos/webhooks).
5. Choose **Browse repositories → Connect** or **Set up webhook** for a previously connected repository. Setup takes over an exact callback URL match, replacing its events and secret. Review any previous manual hook on a different hostname separately to avoid duplicate deliveries.
6. Refresh after the signed ping, trigger a test workflow and check the latest receipt. **Retry sync** repairs configuration. **Check GitHub delivery** examines the latest workflow attempt among 100 recent deliveries and offers redelivery on failure. A queued retry still needs confirmation. Replaying an accepted delivery preserves the original receipt.
7. Disconnect removes a managed hook before soft disconnection. Resolve access errors and retry if cleanup fails. Manual hooks remain the operator's responsibility. After changing the origin or rotating the master key, restart the API. It reconciles saved managed hooks on startup. Check for errors and retry failed syncs.

### Optional named Cloudflare tunnel

With a Cloudflare-managed domain, use a locally managed named tunnel on the host. Run `cloudflared tunnel login`, `cloudflared tunnel create devopsai` and `cloudflared tunnel route dns devopsai hooks.example.org` using your domain. Copy the [ingress template](../infrastructure/cloudflared/config.example.yml) to `~/.cloudflared/devopsai.yml`, substitute the actual UUID, credentials file path and hostname, and keep credentials outside the repository.

```bash
cloudflared tunnel --config ~/.cloudflared/devopsai.yml ingress validate
cloudflared tunnel --config ~/.cloudflared/devopsai.yml run devopsai
```

Keep the tunnel process running while receiving deliveries. Restart the same named tunnel after reboot. The hostname survives restarts. An offline laptop cannot receive requests.

### Manual setup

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

### ngrok development tunnel on Linux

After authenticating the local agent and setting the assigned HTTPS development origin, run `bash infrastructure/ngrok/start.sh` from the project root. The user service outlives the terminal. Run the command again after reboot or logout. Stop it with `systemctl --user stop devopsai-ngrok`. Restart after changing the origin or [traffic policy](../infrastructure/ngrok/webhooks.yml). Only POST requests to the webhook path pass through. Keep the local API running on port 4000.
