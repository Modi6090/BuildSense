import { githubRepositoryId } from "@devopsai/database";
import { json, Router } from "express";
import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import { trustedOrganization, uuid } from "./gateway-organization.ts";
import { GitHubRepositoryError, listGitHubRepositories } from "./github-repository-client.ts";
import { decryptGitHubToken } from "./github-token.ts";
import type { RepositoryStore } from "./repository-store.ts";

type RepositoryConfig = {
  GITHUB_OAUTH_GATEWAY_KEY: string;
  GITHUB_TOKEN_ENCRYPTION_KEY: string;
};

function pageNumber(value: unknown, fallback: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > max) return;
  return Number(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function createRepositoryRouter(config: RepositoryConfig, store: RepositoryStore, fetcher = fetch) {
  const router = Router();
  const gatewayKey = Buffer.from(config.GITHUB_OAUTH_GATEWAY_KEY, "hex");
  const encryptionKey = Buffer.from(config.GITHUB_TOKEN_ENCRYPTION_KEY, "hex");

  type Tenant = { organizationId: string };
  const authorize: RequestHandler<Record<string, string>, unknown, unknown, Request["query"], Tenant> =
    (request, response, next) => {
      response.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
      const organizationId = trustedOrganization(request, gatewayKey);
      if (!organizationId) {
        response.status(403).json({ error: "Organization access required" });
        return;
      }
      response.locals.organizationId = organizationId;
      next();
    };

  async function gitHubAccess(organizationId: string, accountId: unknown) {
    if (accountId !== undefined && (typeof accountId !== "string" || !uuid.test(accountId))) {
      throw new GitHubRepositoryError(400, "Invalid GitHub account ID");
    }
    const accounts = await store.findAccounts(organizationId, accountId);
    if (!accounts.length) throw new GitHubRepositoryError(404, "Connected GitHub account not found");
    if (accounts.length > 1) throw new GitHubRepositoryError(409, "Select a GitHub account");
    const account = accounts[0];
    if (account.tokenExpiresAt && account.tokenExpiresAt.getTime() <= Date.now()) {
      throw new GitHubRepositoryError(401, "Reconnect the GitHub account");
    }
    const token = decryptGitHubToken(account.encryptedAccessToken, encryptionKey, {
      organizationId, githubUserId: account.githubUserId,
    });
    return { accountId: account.id, token };
  }

  router.get("/github/repositories", authorize, async (request, response) => {
    const { page: rawPage, perPage: rawPerPage, githubAccountId } = request.query;
    const page = pageNumber(rawPage, 1, 1_000_000_000);
    const perPage = pageNumber(rawPerPage, 30, 100);
    if (!page || !perPage) {
      response.status(400).json({ error: "Invalid repository pagination" });
      return;
    }
    const { token, accountId } = await gitHubAccess(response.locals.organizationId, githubAccountId);
    const results = await listGitHubRepositories(fetcher, token, page, perPage, AbortSignal.timeout(10_000));
    response.json({ ...results, githubAccountId: accountId, page, perPage });
  });

  router.post("/repositories", authorize, (request, response, next) => {
    if (!request.is("application/json")) {
      response.status(415).json({ error: "Expected application/json" });
      return;
    }
    next();
  }, json({ limit: "4kb" }), async (request, response) => {
    const body: unknown = request.body;
    const id = isObject(body) ? githubRepositoryId(body.githubRepositoryId) : undefined;
    if (!isObject(body) || !id || Object.keys(body).some((key) => key !== "githubRepositoryId" && key !== "githubAccountId")) {
      response.status(400).json({ error: "Invalid repository connection request" });
      return;
    }
    const organizationId = response.locals.organizationId;
    const { token, accountId } = await gitHubAccess(organizationId, body.githubAccountId);
    const signal = AbortSignal.timeout(15_000);
    let page: number | null = 1;
    // The authenticated list restricts results to repositories with explicit access.
    while (page !== null) {
      if (signal.aborted) throw new GitHubRepositoryError(502, "GitHub repository request timed out");
      const batch = await listGitHubRepositories(fetcher, token, page, 100, signal);
      const match = batch.repositories.find((repository) => repository.id === id.toString());
      if (match) {
        const { id: _githubId, ...metadata } = match;
        const connected = await store.connect({ ...metadata, organizationId, githubAccountId: accountId, githubRepositoryId: id });
        if (!connected) {
          response.status(409).json({ error: "Repository is already connected" });
          return;
        }
        response.status(201).json({ ...connected, githubRepositoryId: connected.githubRepositoryId.toString() });
        return;
      }
      page = batch.nextPage;
    }
    response.status(404).json({ error: "GitHub repository access not found" });
  });

  router.delete("/repositories/:id", authorize, async (request, response) => {
    const { id } = request.params;
    if (!uuid.test(id)) {
      response.status(400).json({ error: "Invalid repository connection ID" });
      return;
    }
    if (!await store.disconnect(response.locals.organizationId, id)) {
      response.status(404).json({ error: "Repository connection not found" });
      return;
    }
    response.status(204).end();
  });

  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (error instanceof GitHubRepositoryError) {
      if (error.retryAfter) response.set("Retry-After", String(error.retryAfter));
      response.status(error.status).json({ error: error.message });
      return;
    }
    if (error?.type === "entity.parse.failed" || error?.type === "entity.too.large" ||
        error?.type === "charset.unsupported" || error?.type === "encoding.unsupported") {
      response.status(error.status).json({ error: "Invalid repository request body" });
      return;
    }
    next(error);
  };
  router.use(handleError);
  return router;
}
