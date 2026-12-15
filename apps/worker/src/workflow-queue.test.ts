import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "../../api/src/app.ts";
import { createGitHubWebhookRouter, webhookSigningSecret } from "../../api/src/github-webhook.ts";
import { dispatchWorkflowEvents, processWorkflowEvent, workflowJobId, workflowQueueName } from "./workflow-queue.ts";
import type { WorkflowJob } from "./workflow-queue.ts";

const databaseUrl = process.env.DEVOPSAI_QUEUE_TEST_DATABASE_URL;
const redisUrl = process.env.DEVOPSAI_QUEUE_TEST_REDIS_URL;

async function until<T>(read: () => Promise<T | false>, timeout = 10_000): Promise<T> {
  const deadline = Date.now() + timeout;
  do {
    const value = await read();
    if (value) return value;
    await delay(30);
  } while (Date.now() < deadline);
  throw new Error("Condition did not become true before timeout");
}

test("workflow queue delivers, reconciles, retries and survives worker and dispatcher restarts", {
  skip: !databaseUrl || !redisUrl,
  timeout: 60_000,
}, async (t) => {
  assert.ok(databaseUrl && redisUrl);
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1, commandTimeout: 1_000 });
  await redis.ping();
  const queue = new Queue<WorkflowJob, void, string>(workflowQueueName, { connection: redis });
  const policy = { attempts: 3, backoffMs: 100 };
  const dispatch = () => dispatchWorkflowEvents(db, queue, policy, () => {});
  const key = randomBytes(32);
  const server = createServer(createApp(undefined, undefined, createGitHubWebhookRouter(db, key))).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const webhookUrl = `http://127.0.0.1:${address.port}/api/webhooks/github`;
  const fixture = await db.organization.create({ data: { slug: randomUUID(), name: "Queue fixture" } });
  const account = await db.gitHubAccount.create({ data: {
    organizationId: fixture.id, githubUserId: 1n, login: "fixture", encryptedAccessToken: "synthetic",
  } });
  const repository = await db.repository.create({ data: {
    organizationId: fixture.id, githubAccountId: account.id, githubRepositoryId: 42n,
    owner: "fixture", name: "queue", isPrivate: false,
  } });

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await queue.close();
    redis.disconnect();
    try {
      const where = { organizationId: fixture.id };
      await db.webhookEvent.deleteMany({ where });
      await db.workflowRun.deleteMany({ where });
      await db.repository.deleteMany({ where });
      await db.gitHubAccount.deleteMany({ where });
      await db.organization.delete({ where: { id: fixture.id } });
    } finally {
      await db.$disconnect();
    }
  });

  let runId = 500;
  function delivery() {
    const id = ++runId;
    const text = JSON.stringify({
      action: "completed", repository: { id: 42, full_name: "fixture/queue" },
      workflow_run: { id, run_attempt: 1, name: "CI", head_branch: "main", head_sha: "a".repeat(40),
        status: "completed", conclusion: "failure", html_url: `https://github.com/fixture/queue/actions/runs/${id}`,
        created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:02Z" },
    });
    const deliveryId = randomUUID();
    const signature = createHmac("sha256", webhookSigningSecret(key, repository.id)).update(text).digest("hex");
    const send = () => fetch(`${webhookUrl}?connectionId=${repository.id}`, {
      method: "POST", body: text, headers: {
        "Content-Type": "application/json", "X-GitHub-Event": "workflow_run",
        "X-GitHub-Delivery": deliveryId, "X-Hub-Signature-256": `sha256=${signature}`,
      },
    });
    return { id, deliveryId, send };
  }

  const find = (id: string) => db.webhookEvent.findUniqueOrThrow({ where: { id } });
  const expireLease = (id: string) => db.webhookEvent.updateMany({
    where: { id, dispatchAvailableAt: { not: null } }, data: { dispatchAvailableAt: new Date(0) },
  });
  async function accept() {
    const fixture = delivery();
    const response = await fixture.send();
    assert.equal(response.status, 202);
    await response.json();
    const event = await db.webhookEvent.findUniqueOrThrow({ where: { deliveryId: fixture.deliveryId } });
    assert.ok(event.dispatchAvailableAt);
    assert.equal(event.dispatchedAt, null);
    return { ...fixture, event };
  }

  let retryJobId: string | undefined;
  let exhaustJobId: string | undefined;
  let failCount = 0;
  const consumerRedis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const consumer = new Worker<WorkflowJob, void, string>(workflowQueueName, async (job) => {
    if (job.id === retryJobId && failCount++ === 0) throw new Error("Injected transient failure");
    if (job.id === exhaustJobId) throw new Error("Injected persistent failure");
    await processWorkflowEvent(db, job);
  }, { connection: consumerRedis, stalledInterval: 500, lockDuration: 5_000 });
  consumer.on("error", () => {});
  await consumer.waitUntilReady();
  try {
    await t.test("accepted receipt survives a Redis connection loss and a stale dispatcher lease", async () => {
      const dead = redis.duplicate({ enableOfflineQueue: false, retryStrategy: () => null });
      dead.on("error", () => {});
      await once(dead, "ready");
      const unavailable = new Queue<WorkflowJob, void, string>(workflowQueueName, { connection: dead });
      await unavailable.waitUntilReady();
      dead.disconnect();
      const fixture = await accept();
      try {
        await assert.rejects(dispatchWorkflowEvents(db, unavailable, policy, () => {}));
      } finally {
        await unavailable.close().catch(() => {});
      }
      const pending = await find(fixture.event.id);
      assert.ok(pending.dispatchAvailableAt);
      assert.equal(pending.dispatchedAt, null);
      assert.equal(await queue.getJob(workflowJobId(pending.id)), undefined);
      await expireLease(pending.id);
      await Promise.all([dispatch(), dispatch()]);
      const jobId = workflowJobId(pending.id);
      const job = await until(async () => (await queue.getJob(jobId)) || false);
      assert.equal(job.id, jobId);
      assert.deepEqual(job.data, { eventId: pending.id });
      assert.equal(job.opts.attempts, 3);
      assert.deepEqual(job.opts.backoff, { type: "exponential", delay: 100 });
      await until(async () => Boolean((await find(pending.id)).processedAt));
      await until(async () => (await job.getState()) === "completed");
      assert.equal((await find(pending.id)).dispatchAvailableAt, null);
      assert.equal(await db.workflowRun.count({ where: { organizationId: fixture.event.organizationId, githubRunId: BigInt(fixture.id) } }), 1);
      assert.equal((await fixture.send()).status, 200);
      await job.remove();
      await dispatch();
      assert.equal(await queue.getJob(jobId), undefined);
    });

    await t.test("publisher crash after Redis insertion reuses the queued job", async () => {
      await consumer.pause();
      const fixture = await accept();
      const jobId = workflowJobId(fixture.event.id);
      try {
        const inserted = await queue.add("workflow-event", { eventId: fixture.event.id }, { jobId });
        assert.equal((await find(fixture.event.id)).dispatchedAt, null);
        await dispatch();
        assert.equal((await queue.getJob(jobId))?.timestamp, inserted.timestamp);
        assert.ok((await find(fixture.event.id)).dispatchedAt);
      } finally {
        consumer.resume();
      }
      await until(async () => Boolean((await find(fixture.event.id)).processedAt));
    });

    await t.test("a lost Redis job is rebuilt while its PostgreSQL receipt remains pending", async () => {
      await consumer.pause();
      const fixture = await accept();
      const runScope = { organizationId: fixture.event.organizationId, githubRunId: BigInt(fixture.id) };
      const jobId = workflowJobId(fixture.event.id);
      try {
        assert.equal(await db.workflowRun.count({ where: runScope }), 1);
        await dispatch();
        const job = await queue.getJob(jobId);
        assert.ok(job);
        assert.ok((await find(fixture.event.id)).dispatchedAt);
        await job.remove();
        // Exercise the consumer's projection independently of the webhook transaction.
        await db.workflowRun.deleteMany({ where: runScope });
        await expireLease(fixture.event.id);
        await dispatch();
        assert.equal((await queue.getJob(jobId))?.id, jobId);
      } finally {
        consumer.resume();
      }
      await until(async () => Boolean((await find(fixture.event.id)).processedAt));
      assert.equal(await db.workflowRun.count({ where: runScope }), 1);
    });

    await t.test("transient failures retry and terminal failures reconcile to PostgreSQL", async () => {
      const transient = await accept();
      retryJobId = workflowJobId(transient.event.id);
      const terminal = await accept();
      exhaustJobId = workflowJobId(terminal.event.id);
      await dispatch();
      await until(async () => Boolean((await find(transient.event.id)).processedAt));
      assert.equal(failCount, 2);
      const failedJob = await until(async () => {
        const job = await queue.getJob(exhaustJobId!);
        return job && await job.getState() === "failed" ? (await queue.getJob(exhaustJobId!)) ?? false : false;
      });
      assert.equal(failedJob.attemptsMade, 3);
      await expireLease(terminal.event.id);
      await dispatch();
      assert.equal((await find(terminal.event.id)).failureCode, "job_exhausted");
      assert.equal((await find(terminal.event.id)).dispatchAvailableAt, null);
    });

    await t.test("worker crash leaves active jobs recoverable via BullMQ stalled recovery", async () => {
      await consumer.pause();
      const fixture = await accept();
      await dispatch();
      const jobId = workflowJobId(fixture.event.id);
      const child = spawn(process.execPath, ["--input-type=module", "-e", `
        import { Worker } from "bullmq";
        import { Redis } from "ioredis";
        const redis = new Redis(process.env.DEVOPSAI_QUEUE_TEST_REDIS_URL, { maxRetriesPerRequest: null });
        const worker = new Worker("pipeline-analysis", () => new Promise(() => {}), {
          connection: redis, lockDuration: 5000, stalledInterval: 500,
        });
        worker.on("error", () => {});
      `], { cwd: new URL("..", import.meta.url), stdio: "ignore" });
      const exited = once(child, "exit");
      try {
        await until(async () => (await (await queue.getJob(jobId))?.getState()) === "active");
      } finally {
        child.kill("SIGKILL");
        await exited;
      }
      assert.equal((await find(fixture.event.id)).processedAt, null);
      const restarted = new Worker<WorkflowJob>(workflowQueueName, (job) => processWorkflowEvent(db, job), {
        connection: consumerRedis, stalledInterval: 500, lockDuration: 5_000,
      });
      restarted.on("error", () => {});
      try {
        await until(async () => Boolean((await find(fixture.event.id)).processedAt), 20_000);
      } finally {
        await restarted.close();
        consumer.resume();
      }
    });

    await t.test("invalid queue jobs and invalid persisted snapshots fail permanently", async () => {
      const invalid = await queue.add("workflow-event", { eventId: "invalid" }, { attempts: 3 });
      await until(async () => (await invalid.getState()) === "failed");
      assert.equal((await queue.getJob(invalid.id!))?.attemptsMade, 1);
      const fixture = await accept();
      await db.webhookEvent.update({ where: { id: fixture.event.id }, data: { payload: {} } });
      await dispatch();
      await until(async () => Boolean((await find(fixture.event.id)).failedAt));
      assert.equal((await find(fixture.event.id)).failureCode, "invalid_event");
    });
  } finally {
    await consumer.close();
    consumerRedis.disconnect();
  }

  await t.test("production worker drains on SIGTERM without losing an active receipt", async () => {
    const fixture = await accept();
    // Hold dispatch until the child is ready and the repository lock is in place.
    await db.webhookEvent.update({ where: { id: fixture.event.id }, data: { dispatchAvailableAt: new Date(Date.now() + 60_000) } });
    const port = createServer().listen(0, "127.0.0.1");
    await once(port, "listening");
    const workerAddress = port.address();
    assert.ok(workerAddress && typeof workerAddress === "object");
    await new Promise<void>((resolve) => port.close(() => resolve()));
    const child = spawn(process.execPath, ["src/index.ts"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, REDIS_URL: redisUrl, DATABASE_URL: databaseUrl,
        WORKFLOW_QUEUE_ENABLED: "true", WORKFLOW_DISPATCH_INTERVAL_MS: "50",
        WORKER_PORT: String(workerAddress.port) },
      stdio: "ignore",
    });
    const exited = once(child, "exit");
    try {
      await until(async () => {
        assert.equal(child.exitCode, null, "Worker exited before becoming ready");
        const health = await fetch(`http://127.0.0.1:${workerAddress.port}/health`, { signal: AbortSignal.timeout(1_000) }).catch(() => null);
        await health?.text();
        return health?.status === 200;
      }, 20_000);
      let unlock!: () => void;
      const released = new Promise<void>((resolve) => { unlock = resolve; });
      let markLocked!: () => void;
      const locked = new Promise<void>((resolve) => { markLocked = resolve; });
      const lock = db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM repositories WHERE id = ${repository.id}::uuid FOR UPDATE`;
        markLocked();
        await released;
      }, { timeout: 20_000 });
      try {
        await Promise.race([locked, lock]);
        await expireLease(fixture.event.id);
        const jobId = workflowJobId(fixture.event.id);
        await until(async () => (await (await queue.getJob(jobId))?.getState()) === "active");
        child.kill("SIGTERM");
        assert.equal((await find(fixture.event.id)).processedAt, null);
        unlock();
        assert.deepEqual(await Promise.race([exited, delay(8_000, null, { ref: false })]), [0, null]);
        assert.ok((await find(fixture.event.id)).processedAt);
      } finally {
        unlock();
        await lock;
      }
    } finally {
      child.kill("SIGKILL");
      await exited;
    }
  });
});
