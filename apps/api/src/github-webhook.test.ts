import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "./app.ts";
import { createGitHubWebhookRouter, webhookSigningSecret } from "./github-webhook.ts";

const databaseUrl = process.env.DEVOPSAI_WEBHOOK_TEST_DATABASE_URL;
test("signed GitHub webhook validates, persists, isolates and deduplicates", { skip: !databaseUrl }, async (t) => {
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const key = randomBytes(32);
  const server = createServer(createApp(undefined, undefined, createGitHubWebhookRouter(db, key))).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const endpoint = `http://127.0.0.1:${address.port}/api/webhooks/github`;
  const orgs = await Promise.all([1, 2].map(() => db.organization.create({ data: { slug: randomUUID(), name: "Fixture" } })));
  const repos = await Promise.all(orgs.map(async ({ id }) => {
    const account = await db.gitHubAccount.create({ data: {
      organizationId: id, githubUserId: 1n, login: "fixture", encryptedAccessToken: "synthetic",
    } });
    return db.repository.create({ data: {
      organizationId: id, githubAccountId: account.id, githubRepositoryId: 123n,
      owner: "fixture", name: "project", isPrivate: false,
    } });
  }));
  const [repo, other] = repos;
  t.after(async () => {
    const where = { organizationId: { in: orgs.map(({ id }) => id) } };
    try {
      await db.webhookEvent.deleteMany({ where });
      await db.workflowRun.deleteMany({ where });
      await db.repository.deleteMany({ where });
      await db.gitHubAccount.deleteMany({ where });
      await db.organization.deleteMany({ where: { id: where.organizationId } });
    } finally {
      await db.$disconnect();
    }
  });
  const payload = {
    action: "completed", repository: { id: 123, full_name: "fixture/project" },
    workflow_run: { id: 456, run_attempt: 1, name: "CI", head_branch: "main",
      head_sha: "a".repeat(40), status: "completed", conclusion: "failure",
      html_url: "https://github.com/fixture/project/actions/runs/456",
      created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:02Z" },
  };
  const body = JSON.stringify(payload);
  const sign = (text: string, id = repo.id) =>
    "sha256=" + createHmac("sha256", webhookSigningSecret(key, id)).update(text).digest("hex");
  async function send(options: {
    body?: string; signature?: string | null; event?: string; delivery?: string; connection?: string; url?: string;
  } = {}) {
    const text = options.body ?? body;
    const connection = options.connection ?? repo.id;
    const signature = options.signature === undefined ? sign(text, connection) : options.signature;
    const response = await fetch(`${options.url ?? endpoint}?connectionId=${connection}`, {
      method: "POST", body: text,
      headers: {
        "Content-Type": "application/json", "X-GitHub-Event": options.event ?? "workflow_run",
        "X-GitHub-Delivery": options.delivery ?? randomUUID(),
        ...(signature ? { "X-Hub-Signature-256": signature } : {}),
      },
    });
    return { status: response.status, body: await response.json() };
  }
  const scope = { organizationId: { in: orgs.map(({ id }) => id) } };
  for (const signature of [null, "sha256=bad", "sha256=" + "0".repeat(64)]) {
    assert.equal((await send({ signature })).status, 401);
  }
  assert.equal((await send({ body: body + " ", signature: sign(body) })).status, 401);
  assert.equal((await send({ delivery: "" })).status, 400);
  assert.equal((await send({ event: "" })).status, 400);
  assert.equal((await send({ body: "{" })).status, 400);
  assert.deepEqual(await send({ event: "ping", body: "{}" }), { status: 200, body: { ignored: true } });
  assert.equal((await send({ event: "ping", body: JSON.stringify({ repository: { id: 123 }, hook_id: 7 }) })).status, 200);
  assert.ok((await db.repository.findUniqueOrThrow({ where: { id: repos[0].id } })).hookVerifiedAt);
  assert.deepEqual(await send({ event: "push" }), { status: 200, body: { ignored: true } });
  assert.equal((await send({ body: JSON.stringify({ ...payload, repository: { ...payload.repository, id: 999 } }) })).status, 404);
  assert.equal((await send({ connection: randomUUID() })).status, 404);
  assert.equal((await send({ connection: other.id, signature: sign(body) })).status, 401);
  assert.equal(await db.webhookEvent.count({ where: scope }), 0);
  assert.equal(await db.workflowRun.count({ where: scope }), 0);

  await t.test("a PostgreSQL outage returns a sanitized 503 and permits redelivery", async () => {
    assert.ok(databaseUrl);
    const probe = createServer().listen(0, "127.0.0.1");
    await once(probe, "listening");
    const closed = probe.address();
    assert.ok(closed && typeof closed === "object");
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    const unavailableUrl = new URL(databaseUrl);
    unavailableUrl.hostname = "127.0.0.1";
    unavailableUrl.port = String(closed.port);
    unavailableUrl.searchParams.set("connect_timeout", "1");
    const unavailableDb = new PrismaClient({ datasourceUrl: unavailableUrl.href });
    const failedServer = createServer(
      createApp(undefined, undefined, createGitHubWebhookRouter(unavailableDb, key)),
    ).listen(0, "127.0.0.1");
    await once(failedServer, "listening");
    try {
      const address = failedServer.address();
      assert.ok(address && typeof address === "object");
      const delivery = randomUUID();
      const outage = await send({ url: `http://127.0.0.1:${address.port}/api/webhooks/github`, delivery });
      assert.deepEqual(outage, { status: 503, body: { error: "Webhook storage unavailable" } });
      assert.equal(await db.webhookEvent.count({ where: { deliveryId: delivery } }), 0);
      assert.equal((await send({ delivery })).status, 202);
      assert.equal(await db.webhookEvent.count({ where: { deliveryId: delivery } }), 1);
      await db.webhookEvent.delete({ where: { deliveryId: delivery } });
      await db.workflowRun.deleteMany({ where: scope });
    } finally {
      await new Promise<void>((resolve) => failedServer.close(() => resolve()));
      await unavailableDb.$disconnect();
    }
  });

  const delivery = randomUUID();
  const results = await Promise.all(Array.from({ length: 5 }, () => send({ delivery })));
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 200, 200, 200, 202]);
  assert.equal((await send({ delivery })).body.duplicate, true);
  assert.equal((await send({ delivery, connection: other.id })).status, 404);
  assert.equal(await db.webhookEvent.count({ where: scope }), 1);
  const run = await db.workflowRun.findFirstOrThrow({ where: scope });
  assert.equal(run.organizationId, repo.organizationId);
  assert.equal(run.workflowName, "CI");
  assert.equal(run.conclusion, "failure");
  assert.equal(run.githubCreatedAt?.toISOString(), "2026-01-01T00:00:00.000Z");

  const earlier = { ...payload, action: "in_progress", workflow_run: {
    ...payload.workflow_run, status: "in_progress", conclusion: null, updated_at: "2026-01-01T00:00:01Z",
  } };
  assert.equal((await send({ body: JSON.stringify(earlier) })).status, 202);
  assert.equal((await db.workflowRun.findUniqueOrThrow({ where: { id: run.id } })).status, "completed");
  await db.repository.update({ where: { id: repo.id }, data: { disconnectedAt: new Date() } });
  assert.equal((await send()).status, 404);
  assert.equal(await db.webhookEvent.count({ where: scope }), 2);
});
