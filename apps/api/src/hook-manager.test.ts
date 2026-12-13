import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { githubWebhookEnv } from "@devopsai/config";
import { hookManager, recentDelivery, syncHook } from "./hook-manager.ts";
import { webhookSigningSecret } from "./github-webhook.ts";

const origin = "https://hooks.example.org";
const key = randomBytes(32);
const repo = { id: randomUUID(), owner: "fixture", name: "demo", githubRepositoryId: 123n, githubHookId: null };

test("management requires an HTTPS origin and persistent master key", () => {
  const env = { DATABASE_URL: "postgresql://localhost/test", GITHUB_WEBHOOK_MASTER_KEY: key.toString("hex") };
  for (const value of ["http://localhost", origin + "/path", "https://user@host", origin + "?x"]) {
    assert.throws(() => githubWebhookEnv({ ...env, GITHUB_WEBHOOK_ORIGIN: value }));
  }
  assert.throws(() => githubWebhookEnv({ GITHUB_WEBHOOK_ORIGIN: origin }));
  assert.equal(githubWebhookEnv({ ...env, GITHUB_WEBHOOK_ORIGIN: origin + "/" })?.GITHUB_WEBHOOK_ORIGIN, origin);
});

function github() {
  const methods: string[] = [];
  const hooks: { id: number; config: { url: string; secret: string } }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    const method = init!.method!;
    assert.equal(init!.redirect, "error");
    if (method === "GET") return Response.json(path.endsWith("/hooks") ? hooks : { id: 123 });
    methods.push(method);
    if (path.endsWith("/pings") || method === "DELETE") return new Response(null, { status: 204 });
    const body = JSON.parse(String(init!.body));
    assert.deepEqual(body.events, ["workflow_run"]);
    assert.equal(body.config.insecure_ssl, "0");
    hooks[0] = { id: 7, config: body.config };
    return Response.json(hooks[0]);
  };
  return { methods, hooks, fetcher };
}

test("retry adopts exact callback and rotates in place, without exposing credentials on errors", async () => {
  const { methods, hooks, fetcher } = github();
  const sync = () => syncHook(repo, "fixture", origin, key, false, fetcher);
  assert.equal(await sync(), 7n);
  assert.equal(hooks[0].config.secret, webhookSigningSecret(key, repo.id));
  await sync();
  const saved = { ...repo, githubHookId: 7n };
  await syncHook(saved, "fixture", "https://new.example.org", randomBytes(32), false, fetcher);
  assert.ok(hooks[0].config.url.startsWith("https://new.example.org/"));
  assert.notEqual(hooks[0].config.secret, webhookSigningSecret(key, repo.id));
  await syncHook(saved, "fixture", origin, key, true, fetcher);
  assert.deepEqual(methods, ["POST", "PATCH", "POST", "PATCH", "POST", "DELETE"]);
  await assert.rejects(syncHook(repo, "fixture", origin, key, false, async () => new Response("private", { status: 403 })), /admin access/);
});

const datasourceUrl = process.env.DEVOPSAI_REPOSITORY_TEST_DATABASE_URL;
test("managed lifecycle persists failures, isolates tenants and cleans up once", { skip: !datasourceUrl }, async () => {
  const db = new PrismaClient({ datasourceUrl });
  const organizationId = randomUUID();
  const { methods, fetcher } = github();
  const access = async () => ({ token: "fixture" });
  const manager = hookManager(db, origin, key, access, fetcher);
  try {
    await db.organization.create({ data: { id: organizationId, name: "Fixture", slug: organizationId } });
    const account = await db.gitHubAccount.create({ data: { organizationId, login: "fixture", githubUserId: 1n, encryptedAccessToken: "fixture" } });
    await db.repository.create({ data: { ...repo, organizationId, githubAccountId: account.id, isPrivate: false } });
    await assert.rejects(manager.sync(randomUUID(), repo.id), /not found/);
    const offline = hookManager(db, origin, key, access, async () => { throw new Error("private"); });
    await assert.rejects(offline.sync(organizationId, repo.id), /Retry sync/);
    assert.equal((await manager.list(organizationId)).repositories[0].error, "Webhook sync failed. Retry sync.");
    await manager.sync(organizationId, repo.id);
    await manager.reconcile();
    await hookManager(db, origin, randomBytes(32), access, fetcher).reconcile();
    await manager.sync(organizationId, repo.id, true);
    await manager.sync(organizationId, repo.id, true);
    assert.deepEqual(methods, ["POST", "PATCH", "POST", "DELETE"]);
    assert.equal((await manager.list(organizationId)).repositories.length, 0);
  } finally {
    await db.repository.deleteMany({ where: { organizationId } });
    await db.gitHubAccount.deleteMany({ where: { organizationId } });
    await db.organization.deleteMany({ where: { id: organizationId } });
    await db.$disconnect();
  }
});

test("redelivery checks the latest failed workflow and rejects stale IDs", async () => {
  let attempts = 0;
  const fetcher: typeof fetch = async (input, init) => {
    if (init?.method === "POST") {
      assert.ok(String(input).endsWith("/hooks/7/deliveries/91/attempts"));
      attempts++;
      return new Response(null, { status: 202 });
    }
    return Response.json(String(input).includes("deliveries")
      ? [{ event: "ping" }, { id: 91, event: "workflow_run", status: "Failure", status_code: 503 }]
      : { id: 123 });
  };
  const target = { ...repo, githubHookId: 7n };
  await assert.rejects(recentDelivery(target, "fixture", fetcher, "90"), /Refresh/);
  assert.equal((await recentDelivery(target, "fixture", fetcher, "91"))?.code, 503);
  assert.equal(attempts, 1);
});

test("preserves 19-digit delivery IDs through lookup and retry", async () => {
  const id = "3859325432465719296";
  const target = { ...repo, githubHookId: 7n };
  let failed = false;
  const fetcher: typeof fetch = async (url, init) => {
    if (init?.method === "POST") {
      assert.ok(String(url).endsWith("/deliveries/" + id + "/attempts"));
      return new Response(null, { status: 202 });
    }
    if (!String(url).includes("/deliveries?")) return Response.json({ id: 123 });
    return new Response('[{"event":"workflow_run","id":' + id +
      ',"status":"' + (failed ? "Failure" : "OK") + '","status_code":' + (failed ? 503 : 202) + '}]');
  };
  const result = await recentDelivery(target, "fixture", fetcher);
  assert.equal(result?.id, id);
  assert.equal(result?.failed, false);
  assert.equal(result?.code, 202);
  failed = true;
  await assert.rejects(recentDelivery(target, "fixture", fetcher, String(Number(id))), /Refresh/);
  await recentDelivery(target, "fixture", fetcher, id);
});
