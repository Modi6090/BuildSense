import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { duplexPair } from "node:stream";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "./app.ts";
import { encryptGitHubToken } from "./github-token.ts";
import { createRepositoryRouter } from "./repositories.ts";
import { createRepositoryStore } from "./repository-store.ts";
import type { RepositoryStore } from "./repository-store.ts";

const key = randomBytes(32);
const configuration = {
  GITHUB_OAUTH_GATEWAY_KEY: randomBytes(32).toString("hex"),
  GITHUB_TOKEN_ENCRYPTION_KEY: key.toString("hex"),
};
const tenant: string = randomUUID();
const otherTenant: string = randomUUID();
const accountId: string = randomUUID();
const otherAccountId: string = randomUUID();
const githubToken = "fixture-github-token";
const upstreamRepo = {
  id: 5_000_000_000, name: "builds", owner: { login: "example" }, private: true,
  visibility: "internal", default_branch: "main", html_url: "https://github.com/example/builds",
};

function oauthAccount(organizationId: string, id: string) {
  const identity = { organizationId, githubUserId: 42n };
  return { ...identity, id, login: "fixture", tokenExpiresAt: null,
    encryptedAccessToken: encryptGitHubToken(githubToken, key, identity) };
}

function api(store: RepositoryStore) {
  const calls: URL[] = [];
  const provider = {
    status: 200, retryAfter: "", remaining: "", limitedMessage: "", invalidLink: false, failNetwork: false,
  };
  const router = createRepositoryRouter(configuration, store, async (input, options) => {
    const url = new URL(String(input));
    calls.push(url);
    assert.equal(url.origin + url.pathname, "https://api.github.com/user/repos");
    assert.equal(url.searchParams.get("affiliation"), "owner,collaborator,organization_member");
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${githubToken}`);
    assert.equal(options?.redirect, "error");
    if (provider.failNetwork) throw new Error(githubToken);
    if (provider.status !== 200) {
      return Response.json({ message: provider.limitedMessage || githubToken }, {
        status: provider.status,
        headers: {
          ...(provider.retryAfter && { "retry-after": provider.retryAfter }),
          ...(provider.remaining && { "x-ratelimit-remaining": provider.remaining }),
        },
      });
    }
    if (url.searchParams.get("page") === "1") {
      return Response.json([], { headers: {
        Link: provider.invalidLink ? '<https://outside.example/user/repos?page=2>; rel="next"'
          : '<https://api.github.com/user/repos?page=2>; rel="next"',
      } });
    }
    return Response.json([upstreamRepo]);
  });
  const server = createServer(createApp(undefined, router));
  async function request(method: string, path: string, options: {
    organization?: string | false;
    body?: unknown;
    raw?: string;
    headers?: Record<string, string>;
  } = {}) {
    const [client, socket] = duplexPair();
    try {
      const response = new Promise<string>((resolve, reject) => {
        let raw = "";
        client.setEncoding("utf8");
        client.on("data", (chunk: string) => { raw += chunk; });
        client.on("end", () => resolve(raw));
        client.on("error", reject);
      });
      const payload = options.raw ?? (options.body === undefined ? "" : JSON.stringify(options.body));
      const headers = {
        ...(options.organization === false ? {} : {
          "X-DevOpsAI-Organization": options.organization ?? tenant,
          "X-DevOpsAI-Gateway-Key": configuration.GITHUB_OAUTH_GATEWAY_KEY,
        }),
        ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
        ...options.headers,
      };
      server.emit("connection", socket);
      client.write(`${method} ${path} HTTP/1.0\r\n${Object.entries(headers).map(([name, value]) =>
        `${name}: ${value}\r\n`).join("")}\r\n${payload}`);
      const wire = await response;
      const [head, body] = wire.split("\r\n\r\n");
      assert.ok(!wire.includes(githubToken));
      return { status: Number(head.match(/^HTTP\/1\.1 (\d+)/)?.[1]),
        body: body ? JSON.parse(body) : undefined, head };
    } finally {
      client.destroy();
      socket.destroy();
    }
  }
  return { request, calls, provider };
}

function memoryStore() {
  const accounts = [oauthAccount(tenant, accountId), oauthAccount(otherTenant, otherAccountId)];
  const store: RepositoryStore = {
    async findAccounts(organizationId, selected) {
      return accounts.filter((account) => account.organizationId === organizationId && (!selected || selected === account.id));
    },
    async connect() { throw new Error("Unexpected connect"); },
    async disconnect() { throw new Error("Unexpected disconnect"); },
  };
  return { store, accounts };
}

test("repository listing authenticates the selected tenant account and returns pagination and metadata", async () => {
  const { store, accounts } = memoryStore();
  const { request, calls } = api(store);
  const first = await request("GET", "/api/github/repositories?perPage=10");
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { repositories: [], nextPage: 2, githubAccountId: accountId, page: 1, perPage: 10 });
  assert.equal(calls[0].searchParams.get("per_page"), "10");
  const second = await request("GET", "/api/github/repositories?page=2");
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.repositories, [{
    id: "5000000000", owner: "example", name: "builds", url: upstreamRepo.html_url,
    visibility: "internal", defaultBranch: "main", isPrivate: true,
  }]);
  assert.equal(second.body.nextPage, null);
  assert.match(second.head, /cache-control: no-store/i);

  accounts.push(oauthAccount(tenant, randomUUID()));
  assert.equal((await request("GET", "/api/github/repositories")).status, 409);
  assert.equal((await request("GET", `/api/github/repositories?githubAccountId=${accountId}`)).status, 200);
});

test("repository routes reject forged, cross-tenant, and invalid requests before GitHub access", async () => {
  const { request, calls } = api(memoryStore().store);
  assert.equal((await request("GET", `/api/github/repositories?organizationId=${tenant}`, { organization: false })).status, 403);
  assert.equal((await request("GET", "/api/github/repositories", {
    headers: { "X-DevOpsAI-Gateway-Key": "00".repeat(32) },
  })).status, 403);
  assert.equal((await request("GET", `/api/github/repositories?githubAccountId=${otherAccountId}`)).status, 404);
  assert.equal((await request("GET", "/api/github/repositories?page=1&page=2")).status, 400);
  assert.equal((await request("GET", "/api/github/repositories?perPage=101")).status, 400);
  assert.equal((await request("POST", "/api/repositories", { body: { githubRepositoryId: "1", organizationId: otherTenant } })).status, 400);
  assert.equal((await request("POST", "/api/repositories", { body: { githubRepositoryId: "9223372036854775808" } })).status, 400);
  assert.equal((await request("POST", "/api/repositories", { body: { githubRepositoryId: 1, githubAccountId: otherAccountId } })).status, 404);
  assert.equal((await request("POST", "/api/repositories", { raw: "{" })).status, 400);
  assert.equal((await request("POST", "/api/repositories", { body: { githubRepositoryId: 1 }, headers: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await request("DELETE", `/api/repositories/${randomUUID()}`, { organization: false })).status, 403);
  assert.equal((await request("DELETE", `/api/repositories/${randomUUID()}`, { headers: { "Sec-Fetch-Site": "cross-site" } })).status, 403);
  assert.equal(calls.length, 0);
});

test("repository routes handle expired tokens, provider errors, rate limits and malformed pagination safely", async () => {
  const { store } = memoryStore();
  const { request, provider } = api(store);
  const path = "/api/github/repositories";
  for (const status of [401, 403, 404, 429, 503]) {
    provider.status = status;
    const response = await request("GET", path);
    assert.equal(response.status, status === 503 ? 502 : status);
  }
  provider.status = 403;
  provider.retryAfter = "27";
  const limited = await request("GET", path);
  assert.equal(limited.status, 429);
  assert.match(limited.head, /retry-after: 27/i);
  provider.retryAfter = "";
  provider.limitedMessage = "You have exceeded a secondary rate limit.";
  assert.equal((await request("GET", path)).status, 429);
  provider.limitedMessage = "";
  provider.remaining = "0";
  assert.equal((await request("GET", path)).status, 429);
  provider.status = 200;
  provider.invalidLink = true;
  assert.equal((await request("GET", path)).status, 502);
  provider.failNetwork = true;
  assert.equal((await request("GET", path)).status, 502);
  const findAccounts = store.findAccounts.bind(store);
  store.findAccounts = async (...args) => (await findAccounts(...args)).map((account) => ({
    ...account, tokenExpiresAt: new Date(0),
  }));
  assert.equal((await request("GET", path)).status, 401);
});

const databaseUrl = process.env.DEVOPSAI_REPOSITORY_TEST_DATABASE_URL;
test("PostgreSQL repository lifecycle preserves tenant boundaries and history", {
  skip: !databaseUrl && "set DEVOPSAI_REPOSITORY_TEST_DATABASE_URL to a disposable migrated database",
}, async () => {
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const tenants = [tenant, otherTenant];
  const organizations = { organizationId: { in: tenants } };
  const { request } = api(createRepositoryStore(db));
  const connect = (organization?: string, id = "5000000000") =>
    request("POST", "/api/repositories", { organization, body: { githubRepositoryId: id } });
  try {
    await db.organization.createMany({ data: tenants.map((id) => ({ id, slug: id, name: "Fixture" })) });
    await db.gitHubAccount.createMany({ data: [oauthAccount(tenant, accountId), oauthAccount(otherTenant, otherAccountId)] });

    assert.equal((await connect(tenant, "999")).status, 404);
    assert.equal(await db.repository.count({ where: organizations }), 0);
    const attempts = await Promise.all([connect(), connect(), connect()]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409, 409]);
    const { id } = attempts.find(({ status }) => status === 201)!.body;
    const repo = await db.repository.findUniqueOrThrow({ where: { id } });
    assert.equal(repo.githubAccountId, accountId);
    assert.equal(repo.visibility, "internal");
    assert.equal(repo.defaultBranch, "main");
    assert.equal(repo.url, upstreamRepo.html_url);
    const another = await connect(otherTenant);
    assert.equal(another.status, 201);
    assert.notEqual(another.body.id, id);
    const path = `/api/repositories/${id}`;
    assert.equal((await request("DELETE", path, { organization: otherTenant })).status, 404);
    assert.equal((await db.repository.findUniqueOrThrow({ where: { id } })).disconnectedAt, null);

    const relation = { organizationId: tenant, repositoryId: id };
    await db.workflowRun.create({ data: { ...relation, githubRunId: 1n, runAttempt: 1, status: "completed", headSha: "fixture" } });
    await db.webhookEvent.create({ data: { ...relation, deliveryId: randomUUID(), eventType: "workflow_run", payload: {} } });
    assert.equal((await request("DELETE", path)).status, 204);
    const disconnected = await db.repository.findUniqueOrThrow({ where: { id } });
    assert.ok(disconnected.disconnectedAt);
    assert.equal((await request("DELETE", path)).status, 204);
    assert.deepEqual((await db.repository.findUniqueOrThrow({ where: { id } })).disconnectedAt, disconnected.disconnectedAt);
    assert.equal(await db.workflowRun.count({ where: relation }), 1);
    assert.equal(await db.webhookEvent.count({ where: relation }), 1);
    assert.equal((await connect()).body.id, id);
    assert.equal((await db.repository.findUniqueOrThrow({ where: { id } })).disconnectedAt, null);
    assert.equal(await db.workflowRun.count({ where: relation }), 1);
    assert.equal(await db.webhookEvent.count({ where: relation }), 1);
  } finally {
    try {
      await db.workflowRun.deleteMany({ where: organizations });
      await db.webhookEvent.deleteMany({ where: organizations });
      await db.repository.deleteMany({ where: organizations });
      await db.gitHubAccount.deleteMany({ where: organizations });
      await db.organization.deleteMany({ where: { id: { in: tenants } } });
    } finally {
      await db.$disconnect();
    }
  }
});
