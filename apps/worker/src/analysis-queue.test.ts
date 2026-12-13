import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { Redis } from "ioredis";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "../../api/src/app.ts";
import { createRepositoryRouter } from "../../api/src/repositories.ts";
import { createRepositoryStore } from "../../api/src/repository-store.ts";
import { seal } from "./collect.ts";
import { ProviderError } from "./analysis/provider.ts";
import { processAnalysis, scheduleAnalysis, startAnalysis } from "./analysis/queue.ts";

const datasourceUrl = process.env.DEVOPSAI_QUEUE_TEST_DATABASE_URL;
const redisUrl = process.env.DEVOPSAI_QUEUE_TEST_REDIS_URL;

test("failure-analysis worker retries, deduplicates and serves tenant-scoped results", {
  skip: !datasourceUrl || !redisUrl, timeout: 30000,
}, async () => {
  const db = new PrismaClient({ datasourceUrl });
  const redis = new Redis(redisUrl!);
  const consumer = redis.duplicate({ maxRetriesPerRequest: null });
  const settings = { interval: 100, attempts: 3, backoff: 80 };
  const key = randomBytes(32);
  const organizationId = randomUUID();
  const otherOrg = randomUUID();
  const headers = { "X-DevOpsAI-Gateway-Key": key.toString("hex"), "X-DevOpsAI-Organization": organizationId };
  const router = createRepositoryRouter({
    GITHUB_OAUTH_GATEWAY_KEY: key.toString("hex"), GITHUB_TOKEN_ENCRYPTION_KEY: key.toString("hex"),
  }, createRepositoryStore(db), undefined, undefined, { db, key });
  const server = createApp(undefined, router).listen(0, "127.0.0.1");
  await once(server, "listening");
  let calls = 0;
  let invalidCalls = 0;
  const callTimes: number[] = [];
  const pipeline = startAnalysis(db, redis, consumer, key, {
    async analyze(input) {
      const primary = input.evidence.primary!;
      if (input.evidence.lines.some(row => row.text.includes("invalid fixture"))) {
        invalidCalls++;
        return { extra: true };
      }
      assert.equal(input.categoryHint, "test");
      assert(!JSON.stringify(input).includes("fixture-value"));
      callTimes.push(Date.now());
      if (++calls === 1) throw new ProviderError("provider_rate_limit", true, 400);
      if (calls === 2) throw new ProviderError("provider_unavailable", true);
      return {
        category: "test", rootCause: "Assertion differs from the expected result", explanation: "The CI assertion failed.",
        confidence: 0.9, evidenceLines: [primary], relatedLines: [], alternatives: [], fixes: [],
      };
    },
  }, settings, () => {});
  try {
    await pipeline.worker.pause();
    await db.organization.createMany({ data: [organizationId, otherOrg].map(id => ({ id, slug: id, name: "fixture" })) });
    const account = await db.gitHubAccount.create({ data: {
      organizationId, githubUserId: 20n, login: "fixture", encryptedAccessToken: "fixture",
    } });
    const repo = await db.repository.create({ data: {
      organizationId, githubAccountId: account.id, owner: "fixture", name: "repo", githubRepositoryId: 1n, isPrivate: true,
    } });
    const scope = { organizationId, repositoryId: repo.id };
    const run = await db.workflowRun.create({ data: { ...scope, githubRunId: 2n, runAttempt: 1, status: "completed",
      conclusion: "failure", headSha: "a".repeat(40) } });
    const successful = await db.workflowRun.create({ data: { ...scope, githubRunId: 3n, runAttempt: 1, status: "completed",
      conclusion: "success", headSha: "b".repeat(40) } });

    async function createJob(githubJobId: bigint, runId: string, conclusion: string, log: string) {
      const id = randomUUID();
      return db.workflowJob.create({ data: { ...scope, id, runId, githubJobId,
        name: "ci", url: "fixture", status: "completed", conclusion, logStatus: "collected", collectedAt: new Date(),
        ...seal(Buffer.from(log), key, organizationId, id) } });
    }
    const job = await createJob(4n, run.id, "failure", "##[group]Run pnpm test\nTOKEN=fixture-value\n##[error] AssertionError");
    await db.failureAnalysis.create({ data: {
      ...scope, runId: run.id, jobId: job.id, inputDigest: job.digest!, version: 1, status: "completed",
      availableAt: null, category: "unknown", confidence: 0, completedAt: new Date(),
    } });
    const invalid = await createJob(5n, run.id, "failure", "##[error] invalid fixture");
    await createJob(6n, run.id, "success", "##[error] unrelated");
    await createJob(7n, successful.id, "failure", "##[error] tolerated failure");
    await Promise.all([scheduleAnalysis(db, pipeline.queue, settings), scheduleAnalysis(db, pipeline.queue, settings)]);
    assert.equal(await db.failureAnalysis.count({ where: { ...scope, version: 2 } }), 2);
    const row = await db.failureAnalysis.findFirstOrThrow({ where: { ...scope, jobId: job.id, version: 2 } });
    assert.equal(await pipeline.queue.getWaitingCount(), 2);
    await assert.rejects(db.failureAnalysis.create({ data: {
      ...scope, organizationId: otherOrg, runId: run.id, jobId: job.id, inputDigest: row.inputDigest, version: 1,
    } }), { code: "P2003" });
    await processAnalysis(db, { id: row.id, ...scope, organizationId: otherOrg, runId: run.id, jobId: job.id }, key, {
      analyze: async () => assert.fail("Cross-tenant claim"),
    }, settings);
    const queued = await pipeline.queue.getJob(row.id);
    await queued!.remove();
    await pipeline.worker.resume();
    let done;
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      done = await db.failureAnalysis.findUniqueOrThrow({ where: { id: row.id } });
      if (done.status === "completed" || done.status === "failed") break;
      await delay(100);
    }
    assert.equal(done?.status, "completed");
    assert.equal(done?.attempts, 3);
    assert.equal(calls, 3);
    assert.equal(invalidCalls, 1);
    assert(callTimes[1] - callTimes[0] >= 400);
    assert(callTimes[2] - callTimes[1] >= 160);
    const failed = await db.failureAnalysis.findFirstOrThrow({ where: { ...scope, jobId: invalid.id } });
    assert.equal(failed.status, "failed");
    assert.equal(failed.errorCode, "invalid_model_output");
    assert.equal(failed.attempts, 1);
    await scheduleAnalysis(db, pipeline.queue, settings);
    assert.equal(await db.failureAnalysis.count({ where: { ...scope, version: 2 } }), 2);

    const address = server.address();
    assert(address && typeof address !== "string");
    const url = "http://127.0.0.1:" + address.port + "/api/repositories/" + repo.id +
      "/monitoring/runs/" + run.id + "/jobs/" + job.id + "/analysis";
    assert.equal((await fetch(url)).status, 403);
    assert.equal((await fetch(url, { headers: { ...headers, "X-DevOpsAI-Organization": otherOrg } })).status, 404);
    const result = await fetch(url, { headers });
    assert.equal(result.status, 200);
    const body = await result.json();
    assert.equal(body.version, 2);
    assert.equal(body.category, "test");
    assert.equal(body.jobName, "ci");
    assert.equal(body.result.evidence[0].text, "##[error] AssertionError");
    assert.doesNotMatch(JSON.stringify(body), /encryptedLog|fixture-value|inputDigest/);

    await pipeline.worker.pause();
    const recoveredJob = await createJob(8n, run.id, "failure", "##[error] AssertionError");
    await scheduleAnalysis(db, pipeline.queue, settings);
    const recovered = await db.failureAnalysis.findFirstOrThrow({ where: { jobId: recoveredJob.id } });
    const task = { ...scope, id: recovered.id, runId: run.id, jobId: recoveredJob.id };
    const modelResult = (rootCause: string) => ({
      category: "test", rootCause, explanation: "The assertion failed.", confidence: 0.5,
      evidenceLines: [1], relatedLines: [], alternatives: [], fixes: [],
    });
    let signalClaim!: () => void;
    let releaseStale!: () => void;
    const claimed = new Promise<void>(resolve => { signalClaim = resolve; });
    const release = new Promise<void>(resolve => { releaseStale = resolve; });
    const stale = processAnalysis(db, task, key, { async analyze() {
      signalClaim();
      await release;
      return modelResult("Stale attempt");
    } }, settings);
    try {
      await Promise.race([claimed, stale.then(() => assert.fail("First attempt did not claim"))]);
      await db.failureAnalysis.update({ where: { id: task.id }, data: { availableAt: new Date(0) } });
      await processAnalysis(db, task, key, { analyze: async () => modelResult("Recovered attempt") }, settings);
    } finally {
      releaseStale();
      await stale;
    }
    const latest = await db.failureAnalysis.findUniqueOrThrow({ where: { id: task.id } });
    assert.equal(latest.status, "completed");
    assert.equal(latest.attempts, 2);
    assert.match(JSON.stringify(latest.result), /Recovered attempt/);
    assert.doesNotMatch(JSON.stringify(latest.result), /Stale attempt/);

  } finally {
    server.close();
    server.closeAllConnections();
    await pipeline.close();
    redis.disconnect();
    consumer.disconnect();
    await db.failureAnalysis.deleteMany({ where: { organizationId } });
    await db.workflowJob.deleteMany({ where: { organizationId } });
    await db.workflowRun.deleteMany({ where: { organizationId } });
    await db.repository.deleteMany({ where: { organizationId } });
    await db.gitHubAccount.deleteMany({ where: { organizationId } });
    await db.organization.deleteMany({ where: { id: { in: [organizationId, otherOrg] } } });
    await db.$disconnect();
  }
});
