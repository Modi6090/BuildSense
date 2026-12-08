import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { duplexPair } from "node:stream";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "./app.ts";
import { createGitHubOAuthRouter } from "./github-oauth.ts";
import { createGitHubOAuthStore } from "./github-oauth-store.ts";
import type { GitHubOAuthStore } from "./github-oauth-store.ts";
import { decryptGitHubToken, encryptGitHubToken } from "./github-token.ts";

const tenant: string = randomUUID();
const otherTenant: string = randomUUID();
const token = "fixture-token";
const authCode = "fixture-code";
const config = {
  GITHUB_OAUTH_CLIENT_ID: "fixture-client",
  GITHUB_OAUTH_CLIENT_SECRET: "fixture-secret",
  GITHUB_OAUTH_CALLBACK_URL: "https://devopsai.example/api/github/callback",
  GITHUB_OAUTH_GATEWAY_KEY: randomBytes(32).toString("hex"),
  GITHUB_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  DATABASE_URL: "postgresql://fixture@localhost/fixture",
};
const key = Buffer.from(config.GITHUB_TOKEN_ENCRYPTION_KEY, "hex");
const identity = { organizationId: tenant, githubUserId: 42n };

function fixture() {
  let now = 0;
  const states = new Map<string, Parameters<GitHubOAuthStore["start"]>[0]>();
  const accounts: Parameters<GitHubOAuthStore["saveAccount"]>[0][] = [];
  const exchanges: string[] = [];
  const failures = { upstream: false, database: false };
  const store: GitHubOAuthStore = {
    async start(state) {
      if (![tenant, otherTenant].includes(state.organizationId)) return false;
      states.set(state.stateDigest, state);
      return true;
    },
    async consume(digest, browserDigest, current) {
      const state = states.get(digest);
      if (!state || state.browserDigest !== browserDigest || state.expiresAt <= current) return;
      states.delete(digest);
      return state.organizationId;
    },
    async saveAccount(account) {
      if (failures.database) throw new Error(`${token} ${authCode}`);
      accounts.push(account);
      return tenant;
    },
  };
  const fetcher: typeof fetch = async (input, options) => {
    if (input === "https://github.com/login/oauth/access_token") {
      assert.equal(options?.redirect, "error");
      assert.ok(options?.body instanceof URLSearchParams);
      exchanges.push(options.body.get("code_verifier") ?? "");
      assert.equal(options.body.get("redirect_uri"), config.GITHUB_OAUTH_CALLBACK_URL);
      assert.equal(options.body.get("code"), authCode);
      if (failures.upstream) {
        return Response.json({ error: "bad_verification_code", error_description: authCode });
      }
      return Response.json({ access_token: token, token_type: "bearer", scope: "read:user", expires_in: 30 });
    }
    assert.equal(input, "https://api.github.com/user");
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
    return Response.json({ id: 42, login: "octocat" });
  };
  const server = createServer(createApp(createGitHubOAuthRouter(config, store, fetcher, () => new Date(now))));
  async function request(path: string, headers: Record<string, string> = {}, method = "GET") {
    const [client, socket] = duplexPair();
    try {
      const response = new Promise<string>((resolve, reject) => {
        let wire = "";
        client.setEncoding("utf8");
        client.on("data", (chunk: string) => { wire += chunk; });
        client.on("end", () => resolve(wire));
        client.on("error", reject);
      });
      server.emit("connection", socket);
      const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}\r\n`);
      client.write(`${method} /api/github${path} HTTP/1.0\r\n${lines.join("")}\r\n`);
      const wire = await response;
      return {
        wire,
        status: Number(wire.match(/^HTTP\/1\.1 (\d+)/)?.[1]),
        header: (name: string) => wire.match(new RegExp(`\\r\\n${name}: ([^\\r\\n]*)`, "i"))?.[1],
      };
    } finally {
      client.destroy();
      socket.destroy();
    }
  }
  async function connect(organization = tenant) {
    const response = await request("/connect", {
      "X-DevOpsAI-Organization": organization,
      "X-DevOpsAI-Gateway-Key": config.GITHUB_OAUTH_GATEWAY_KEY,
    });
    assert.equal(response.status, 302);
    const url = new URL(response.header("location")!);
    const cookie = response.header("set-cookie")!;
    assert.match(cookie, /^__Host-devopsai-github-oauth=.+; Max-Age=600; Path=\/; Expires=.+; HttpOnly; Secure; SameSite=Lax$/);
    assert.equal(response.header("referrer-policy"), "no-referrer");
    assert.equal(response.header("cache-control"), "no-store");
    assert.equal(url.origin, "https://github.com");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    return {
      state: url.searchParams.get("state")!,
      challenge: url.searchParams.get("code_challenge")!,
      cookie: cookie.split(";")[0],
    };
  }
  function callback(state: string, cookie: string, query = `code=${authCode}`) {
    return request(`/callback?state=${state}&${query}`, {
      Cookie: cookie,
      "X-DevOpsAI-Organization": otherTenant,
    });
  }
  return { request, connect, callback, states, accounts, exchanges, failures, expire: () => { now = 600_000; } };
}

test("OAuth binds PKCE and state to the browser and ignores callback organization input", async () => {
  const f = fixture();
  const { state, challenge, cookie } = await f.connect();
  const digest = createHash("sha256").update(state).digest("hex");
  assert.equal(f.states.get(digest)?.organizationId, tenant);
  assert.equal(f.states.has(state), false);
  const response = await f.callback(state, cookie);
  assert.equal(response.status, 200);
  assert.match(response.wire, /"connected":true/);
  assert.match(response.wire, new RegExp(`"githubAccountId":"${tenant}"`));
  assert.match(response.header("set-cookie")!, /Expires=Thu, 01 Jan 1970/);
  assert.equal(createHash("sha256").update(f.exchanges[0]).digest("base64url"), challenge);
  const [account] = f.accounts;
  assert.equal(account.organizationId, tenant);
  assert.equal(account.login, "octocat");
  assert.equal(account.tokenScope, "read:user");
  assert.equal(account.tokenExpiresAt?.getTime(), 30_000);
  assert.equal(decryptGitHubToken(account.encryptedAccessToken, key, identity), token);
  assert.throws(() => decryptGitHubToken(account.encryptedAccessToken, key, { ...identity, organizationId: otherTenant }));
  assert.ok(!response.wire.includes(token) && !response.wire.includes(authCode));
});

test("OAuth denies spoofed tenants, cross-site starts, and callback HEAD requests", async () => {
  const f = fixture();
  const headers = { "X-DevOpsAI-Organization": tenant, "X-DevOpsAI-Gateway-Key": config.GITHUB_OAUTH_GATEWAY_KEY };
  assert.equal((await f.request(`/connect?organizationId=${tenant}`)).status, 403);
  assert.equal((await f.request("/connect", { ...headers, "X-DevOpsAI-Gateway-Key": "f".repeat(64) })).status, 403);
  assert.equal((await f.request("/connect", { ...headers, "X-DevOpsAI-Organization": randomUUID() })).status, 403);
  assert.equal((await f.request("/connect", { ...headers, "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await f.request("/callback", {}, "HEAD")).status, 405);
  assert.equal(f.states.size, 0);
});

test("OAuth rejects invalid, expired, and replayed state and concurrent callback attempts", async () => {
  const f = fixture();
  const { state, cookie } = await f.connect();
  assert.equal((await f.callback(randomBytes(32).toString("base64url"), cookie)).status, 400);
  assert.equal((await f.callback(state, "")).status, 400);
  assert.equal((await f.callback(state, `${cookie}; ${cookie}`)).status, 400);
  const results = await Promise.all([f.callback(state, cookie), f.callback(state, cookie)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  assert.equal((await f.callback(state, cookie)).status, 400);
  const second = await f.connect(otherTenant);
  f.expire();
  assert.equal((await f.callback(second.state, second.cookie)).status, 400);
  assert.equal(f.exchanges.length, 1);
});

test("OAuth redacts callback, provider, and database errors", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const f = fixture();
  const denied = await f.connect();
  const deniedResponse = await f.callback(denied.state, denied.cookie, `error=access_denied&error_description=${authCode}`);
  assert.equal(deniedResponse.status, 400);
  assert.equal((await f.callback(denied.state, denied.cookie)).status, 400);
  assert.equal(f.exchanges.length, 0);
  f.failures.upstream = true;
  const upstream = await f.connect();
  const upstreamResponse = await f.callback(upstream.state, upstream.cookie);
  assert.equal(upstreamResponse.status, 502);
  f.failures.upstream = false;
  f.failures.database = true;
  const db = await f.connect();
  const dbResponse = await f.callback(db.state, db.cookie);
  assert.equal(dbResponse.status, 500);
  const output = [deniedResponse.wire, upstreamResponse.wire, dbResponse.wire,
    JSON.stringify(log.mock.calls.map((call) => call.arguments))].join("\n");
  assert.equal(log.mock.callCount(), 1);
  for (const secret of [token, authCode, config.GITHUB_OAUTH_CLIENT_SECRET]) assert.ok(!output.includes(secret));
  assert.equal(f.accounts.length, 0);
});

test("AES-GCM uses fresh nonces and rejects incorrect keys or tags", () => {
  const first = encryptGitHubToken(token, key, identity);
  const second = encryptGitHubToken(token, key, identity);
  assert.notEqual(first.split(".")[1], second.split(".")[1]);
  assert.equal(decryptGitHubToken(first, key, identity), token);
  assert.throws(() => decryptGitHubToken(first, randomBytes(32), identity), /could not be decrypted/);
  const [version, nonce, ciphertext, tag] = first.split(".");
  const changedTag = Buffer.from(tag, "base64url");
  changedTag[0] ^= 1;
  assert.throws(() => decryptGitHubToken(
    [version, nonce, ciphertext, changedTag.toString("base64url")].join("."), key, identity,
  ), /could not be decrypted/);
});

const testDatabase = process.env.DEVOPSAI_OAUTH_TEST_DATABASE_URL;
test("PostgreSQL consumes state atomically and scopes account upserts by tenant", {
  skip: !testDatabase && "set DEVOPSAI_OAUTH_TEST_DATABASE_URL to a disposable migrated database",
}, async () => {
  const db = new PrismaClient({ datasourceUrl: testDatabase });
  const store = createGitHubOAuthStore(db);
  const now = new Date();
  const organizationIds = [tenant, otherTenant];
  const state = {
    stateDigest: randomBytes(32).toString("hex"),
    browserDigest: randomBytes(32).toString("hex"),
    organizationId: tenant,
    expiresAt: new Date(now.getTime() + 60_000),
  };
  try {
    await db.organization.createMany({
      data: organizationIds.map((id) => ({ id, slug: id, name: "OAuth fixture" })),
    });
    assert.equal(await store.start({ ...state, organizationId: randomUUID() }, now), false);
    assert.equal(await store.start(state, now), true);
    assert.equal(await store.consume(state.stateDigest, "0".repeat(64), now), undefined);
    assert.equal(await store.consume(state.stateDigest, state.browserDigest, state.expiresAt), undefined);
    const claims = await Promise.all(Array.from({ length: 5 }, () =>
      store.consume(state.stateDigest, state.browserDigest, now)));
    assert.deepEqual(claims.filter(Boolean), [tenant]);

    const base = { githubUserId: identity.githubUserId, tokenType: "bearer", tokenScope: "read:user", tokenExpiresAt: null };
    for (const organizationId of organizationIds) {
      await store.saveAccount({
        ...base, organizationId, login: "octocat",
        encryptedAccessToken: encryptGitHubToken(token, key, { ...identity, organizationId }),
      });
    }
    await store.saveAccount({
      ...base, ...identity, login: "renamed", encryptedAccessToken: encryptGitHubToken("new-fixture-token", key, identity),
    });
    const accounts = await db.gitHubAccount.findMany({ where: { organizationId: { in: organizationIds } } });
    const first = accounts.find((account) => account.organizationId === tenant);
    const second = accounts.find((account) => account.organizationId === otherTenant);
    assert.equal(accounts.length, 2);
    assert.ok(first && second);
    assert.equal(first.login, "renamed");
    assert.equal(second.login, "octocat");
    assert.equal(decryptGitHubToken(first.encryptedAccessToken, key, identity), "new-fixture-token");
    assert.equal(decryptGitHubToken(second.encryptedAccessToken, key, { ...identity, organizationId: otherTenant }), token);
  } finally {
    try {
      await db.gitHubAccount.deleteMany({ where: { organizationId: { in: organizationIds } } });
      await db.organization.deleteMany({ where: { id: { in: organizationIds } } });
    } finally {
      await db.$disconnect();
    }
  }
});
