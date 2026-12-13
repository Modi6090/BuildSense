import { apiEnv, githubOAuthEnv, githubWebhookEnv } from "@devopsai/config";
import { PrismaClient } from "@devopsai/database";
import { createGitHubWebhookRouter } from "./github-webhook.ts";
import { createClerkAuthorization } from "./clerk-organization.ts";
import { createApp } from "./app.ts";
import { createGitHubOAuthRouter } from "./github-oauth.ts";
import { createGitHubOAuthStore } from "./github-oauth-store.ts";
import { createRepositoryRouter } from "./repositories.ts";
import { createRepositoryStore } from "./repository-store.ts";

try {
  const { API_HOST, API_PORT } = apiEnv();
  const oauth = githubOAuthEnv();
  const webhook = githubWebhookEnv();
  const databaseUrl = oauth?.DATABASE_URL ?? webhook?.DATABASE_URL;
  const db = databaseUrl ? new PrismaClient({ datasourceUrl: databaseUrl }) : undefined;
  const clerk = oauth && db ? createClerkAuthorization(db, oauth.GITHUB_OAUTH_CALLBACK_URL) : undefined;
  const github = oauth && db
    ? createGitHubOAuthRouter({ ...oauth, manageHooks: Boolean(webhook?.GITHUB_WEBHOOK_ORIGIN) }, createGitHubOAuthStore(db), undefined, undefined, clerk?.resolveOrganization)
    : undefined;
  const repositories = oauth && db
    ? createRepositoryRouter(oauth, createRepositoryStore(db), undefined, clerk?.resolveOrganization,
      { db, origin: webhook?.GITHUB_WEBHOOK_ORIGIN, key: Buffer.from(webhook?.GITHUB_WEBHOOK_MASTER_KEY ?? "", "hex") })
    : undefined;
  const webhooks = webhook && db ? createGitHubWebhookRouter(db, Buffer.from(webhook.GITHUB_WEBHOOK_MASTER_KEY, "hex")) : undefined;
  const server = createApp(github, repositories, webhooks, clerk?.middleware).listen(API_PORT, API_HOST);
  server.once("listening", () => {
    console.info(JSON.stringify({ service: "api", event: "listening", port: API_PORT }));
  });
  server.on("error", (error: NodeJS.ErrnoException) => {
    console.error(JSON.stringify({
      service: "api", event: "server_error", code: error.code, host: API_HOST, port: API_PORT,
    }));
    process.exitCode = 1;
  });

  const shutdown = () => {
    server.close((error) => {
      if (error) process.exitCode = 1;
      db?.$disconnect().catch(() => {
        console.error(JSON.stringify({ service: "api", event: "database_disconnect_error" }));
        process.exitCode = 1;
      });
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (error) {
  console.error(JSON.stringify({
    service: "api", event: "startup_error",
    message: error instanceof Error ? error.message : "Unexpected startup error",
  }));
  process.exitCode = 1;
}
