import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { Redis } from "ioredis";
import { lifecycleConfig, expireExcerpts, expireAnalyses, rotateLogBatch, startLogLifecycle } from "./log-lifecycle.ts";
import { logKeysFromEnv, LogKeyUnavailable, openLog, seal } from "./log-crypto.ts";
import type { LogKeyring } from "./log-crypto.ts";
import { processAnalysis, scheduleAnalysis, startAnalysis } from "./analysis/queue.ts";

const url = process.env.DEVOPSAI_QUEUE_TEST_DATABASE_URL;
const redisUrl = process.env.DEVOPSAI_QUEUE_TEST_REDIS_URL;
const day = 86_400_000;
const raw = Buffer.from("##[error] AssertionError: fixture disagreement");
const legacy = randomBytes(32);
const next = randomBytes(32);
const keys = new Map([["legacy", legacy], ["next", next]]);
const ring: LogKeyring = { writeId: "next", keys };

test("versioned log keys preserve legacy compatibility and authenticate key, tenant and job", () => {
  const prior = seal(raw, legacy, "org", "job");
  assert.deepEqual(openLog(prior.encryptedLog, ring, "org", "job", prior.logBytes, prior.digest), raw);
  const current = seal(raw, ring, "org", "job");
  assert.deepEqual(openLog(current.encryptedLog, ring, "org", "job", current.logBytes, current.digest, current.logKeyId), raw);
  assert.throws(() => openLog(current.encryptedLog, ring, "other", "job", current.logBytes, current.digest, "next"));
  assert.throws(() => openLog(current.encryptedLog, ring, "org", "other", current.logBytes, current.digest, "next"));
  const sameMaterial = { writeId: "alias", keys: new Map([["alias", next]]) };
  assert.throws(() => openLog(current.encryptedLog, sameMaterial, "org", "job", current.logBytes, current.digest, "alias"));
  assert.throws(() => openLog(current.encryptedLog, legacy, "org", "job", current.logBytes, current.digest, "next"), LogKeyUnavailable);
});

test("environment rejects ambiguous keys and invalid lifecycle settings", () => {
  const token = "a".repeat(64);
  const value = JSON.stringify({ legacy: legacy.toString("hex"), next: next.toString("hex") });
  const env = { ACTIONS_LOG_KEYS: value, ACTIONS_LOG_WRITE_KEY_ID: "next" };
  assert.equal(logKeysFromEnv(env, token).writeId, "next");
  assert.throws(() => logKeysFromEnv({ ...env, ACTIONS_LOG_KEY: legacy.toString("hex") }, token));
  assert.throws(() => logKeysFromEnv({ ...env, ACTIONS_LOG_WRITE_KEY_ID: "missing" }, token));
  assert.throws(() => logKeysFromEnv({ ...env, ACTIONS_LOG_KEYS: JSON.stringify({ next: token }) }, token));
  assert.deepEqual(lifecycleConfig({ ACTIONS_RETENTION_ENABLED: "true" }), {
    retention: { excerptDays: 30, analysisDays: 90 }, rotate: false,
  });
  assert.throws(() => lifecycleConfig({ ACTIONS_RETENTION_ENABLED: "true", ACTIONS_LOG_RETENTION_DAYS: "0" }));
  assert.throws(() => lifecycleConfig({ ACTIONS_LOG_ROTATION_ENABLED: "yes" }));
});

test("expiry and rotation coordinate with analysis, avoid regeneration and preserve tenant and job metadata", {
  skip: !url || !redisUrl, timeout: 40000,
}, async () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const redis = new Redis(redisUrl!);
  const consumer = redis.duplicate({ maxRetriesPerRequest: null });
  const settings = { interval: 60_000, attempts: 2, backoff: 50 };
  const service = startAnalysis(db, redis, consumer, ring, { analyze: async () => assert.fail("unexpected worker call") },
    settings, () => {});
  const tenants = [randomUUID(), randomUUID()];
  const now = new Date();
  const digest = seal(raw, legacy, "fixture", "fixture").digest;
  try {
    await service.worker.pause();
    async function fixture(organizationId: string) {
      await db.organization.create({ data: { id: organizationId, slug: organizationId, name: "lifecycle" } });
      const account = await db.gitHubAccount.create({ data: { organizationId, githubUserId: 10n,
        login: "fixture", encryptedAccessToken: "unused" } });
      const repo = await db.repository.create({ data: { organizationId, githubAccountId: account.id,
        owner: "fixture", name: "repo", githubRepositoryId: 11n, isPrivate: true } });
      const scope = { organizationId, repositoryId: repo.id };
      const run = await db.workflowRun.create({ data: { ...scope, githubRunId: 12n, runAttempt: 1,
        status: "completed", conclusion: "failure", headSha: "a".repeat(40) } });
      return { ...scope, runId: run.id };
    }
    const scope = await fixture(tenants[0]);
    const foreign = await fixture(tenants[1]);
    async function job(jobScope: typeof scope, githubJobId: bigint, collectedAt: Date) {
      const id = randomUUID();
      const envelope = seal(raw, legacy, jobScope.organizationId, id);
      return db.workflowJob.create({ data: { ...jobScope, id, githubJobId, name: "ci", url: "fixture",
        status: "completed", conclusion: "failure", logStatus: "collected", collectedAt, ...envelope, logKeyId: null } });
    }
    const aged = await job(scope, 20n, new Date(+now - 31 * day));
    const fresh = await job(scope, 21n, now);
    const other = await job(foreign, 22n, now);
    const corrupt = await job(scope, 23n, now);
    await db.workflowJob.update({ where: { id: corrupt.id }, data: { encryptedLog: Buffer.alloc(raw.length + 28) } });
    const backfill = await rotateLogBatch(db, legacy);
    assert.equal(backfill.backfilled, 4);
    const rawBefore = await db.workflowJob.findUniqueOrThrow({ where: { id: fresh.id } });
    assert.deepEqual(rawBefore.encryptedLog, fresh.encryptedLog);
    const rotation = await rotateLogBatch(db, ring);
    assert.equal(rotation.rotated, 3);
    assert.equal(rotation.invalid, 1);
    assert.equal((await db.workflowJob.findUniqueOrThrow({ where: { id: corrupt.id } })).logKeyId, "legacy");
    await db.workflowJob.update({ where: { id: corrupt.id }, data: { encryptedLog: corrupt.encryptedLog } });
    assert.equal((await rotateLogBatch(db, ring)).rotated, 1);
    const rotated = await db.workflowJob.findUniqueOrThrow({ where: { id: fresh.id } });
    assert.notDeepEqual(rotated.encryptedLog, fresh.encryptedLog);
    assert.deepEqual(openLog(rotated.encryptedLog!, ring, scope.organizationId, fresh.id, raw.length, digest, rotated.logKeyId), raw);

    // Re-select the old write key with both keys retained.
    assert.equal((await rotateLogBatch(db, { ...ring, writeId: "legacy" })).rotated, 4);
    assert.equal((await rotateLogBatch(db, ring)).rotated, 4);

    const running = await db.failureAnalysis.create({ data: {
      ...scope, jobId: aged.id, inputDigest: digest, version: 2,
    } });
    await processAnalysis(db, { ...scope, id: running.id, jobId: aged.id }, legacy, {
      analyze: async () => assert.fail("Missing key must not reach provider"),
    }, settings);
    const deferred = await db.failureAnalysis.findUniqueOrThrow({ where: { id: running.id } });
    assert.equal(deferred.errorCode, "log_key_unavailable");
    assert.equal(deferred.attempts, 0);
    await db.failureAnalysis.update({ where: { id: running.id }, data: { availableAt: now } });
    let signalStarted!: () => void;
    let releaseAnalysis!: () => void;
    const started = new Promise<void>(resolve => { signalStarted = resolve; });
    const release = new Promise<void>(resolve => { releaseAnalysis = resolve; });
    const inFlight = processAnalysis(db, { ...scope, id: running.id, jobId: aged.id }, ring, {
      async analyze() {
        signalStarted();
        await release;
        return { category: "test", rootCause: "Assertion disagreement", explanation: "Details", confidence: 0.5,
          evidenceLines: [1], relatedLines: [], alternatives: [], fixes: [] };
      },
    }, settings);
    try {
      await Promise.race([started, inFlight.then(() => assert.fail("Missing analysis claim"))]);
      assert.equal(await expireExcerpts(db, new Date(+now - 30 * day), now), 1);
      assert.equal(await expireExcerpts(db, new Date(+now - 30 * day), now), 0);
    } finally {
      releaseAnalysis();
      await inFlight;
    }
    const saved = await db.failureAnalysis.findUniqueOrThrow({ where: { id: running.id } });
    assert.equal(saved.errorCode, "input_expired");
    assert.equal(saved.result, null);
    const expired = await db.workflowJob.findUniqueOrThrow({ where: { id: aged.id } });
    assert.equal(expired.logStatus, "expired");
    assert.equal(expired.encryptedLog, null);
    assert.equal(expired.logKeyId, null);
    assert.equal(expired.digest, digest);
    assert.equal((await db.workflowJob.findUniqueOrThrow({ where: { id: other.id } })).logStatus, "collected");

    const oldResult = await db.failureAnalysis.create({ data: { ...scope, jobId: fresh.id, inputDigest: digest, version: 2,
      status: "completed", completedAt: new Date(+now - 91 * day), result: { quote: "fixture evidence" } } });
    assert.equal(await expireAnalyses(db, new Date(+now - 90 * day), now), 1);
    assert.equal(await expireAnalyses(db, new Date(+now - 90 * day), now), 0);
    assert.equal(await db.failureAnalysis.findUnique({ where: { id: oldResult.id } }), null);
    assert((await db.workflowJob.findUniqueOrThrow({ where: { id: fresh.id } })).analysisPurgedAt);
    await scheduleAnalysis(db, service.queue, settings);
    assert.equal(await db.failureAnalysis.count({ where: { jobId: fresh.id } }), 0);
    assert.equal(await db.failureAnalysis.count({ where: { jobId: other.id } }), 1);
    assert.equal(await service.queue.getJob(running.id), undefined);

    const dueOnStartup = await job(scope, 24n, new Date(+now - 31 * day));
    const maintenance = startLogLifecycle(db, {
      retention: { excerptDays: 30, analysisDays: 90 }, rotate: false,
    }, undefined, () => {});
    await maintenance.close();
    assert.equal((await db.workflowJob.findUniqueOrThrow({ where: { id: dueOnStartup.id } })).logStatus, "expired");
  } finally {
    await service.close();
    redis.disconnect();
    consumer.disconnect();
    await db.failureAnalysis.deleteMany({ where: { organizationId: { in: tenants } } });
    await db.workflowJob.deleteMany({ where: { organizationId: { in: tenants } } });
    await db.workflowRun.deleteMany({ where: { organizationId: { in: tenants } } });
    await db.repository.deleteMany({ where: { organizationId: { in: tenants } } });
    await db.gitHubAccount.deleteMany({ where: { organizationId: { in: tenants } } });
    await db.organization.deleteMany({ where: { id: { in: tenants } } });
    await db.$disconnect();
  }
});
