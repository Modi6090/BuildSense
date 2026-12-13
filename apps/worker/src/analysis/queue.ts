import { randomUUID } from "node:crypto";
import { Queue, UnrecoverableError, Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { PrismaClient } from "@devopsai/database";
import { analyzeFailure } from "./analyze.ts";
import { extractEvidence } from "./evidence.ts";
import { LogKeyUnavailable, openLog } from "../log-crypto.ts";
import type { LogKeyring } from "../log-crypto.ts";
import { ProviderError } from "./provider.ts";
import type { AnalysisProvider } from "./provider.ts";

const queueName = "failure-analysis";
const version = 2;
const active = { disconnectedAt: null };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

interface Scope {
  organizationId: string;
  repositoryId: string;
  runId: string;
  jobId: string;
}

interface Task extends Scope {
  id: string;
}

interface Settings {
  interval: number;
  attempts: number;
  backoff: number;
  leaseMs?: number;
}

type Log = (event: string) => void;

export async function scheduleAnalysis(db: PrismaClient, queue: Queue<Task>, settings: Settings) {
  const now = new Date();
  const eligible = { status: "completed", conclusion: "failure", logStatus: "collected", run: {
    status: "completed", conclusion: "failure", repository: active,
  } };
  await db.$transaction(async tx => {
    const candidates = await tx.$queryRaw<(Scope & { inputDigest: string })[]>`
    SELECT j.organization_id AS "organizationId", j.repository_id AS "repositoryId",
      j.run_id AS "runId", j.id AS "jobId", j.digest AS "inputDigest"
    FROM workflow_jobs j
    JOIN workflow_runs r ON (r.organization_id, r.repository_id, r.id) = (j.organization_id, j.repository_id, j.run_id)
    JOIN repositories p ON (p.organization_id, p.id) = (j.organization_id, j.repository_id)
    WHERE j.status = 'completed' AND j.conclusion = 'failure' AND j.log_status = 'collected'
      AND j.encrypted_log IS NOT NULL AND j.analysis_purged_at IS NULL
      AND j.digest IS NOT NULL AND r.status = 'completed' AND r.conclusion = 'failure'
      AND p.disconnected_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM failure_analyses a
        WHERE (a.organization_id, a.repository_id, a.run_id, a.job_id, a.version, a.input_digest)
          = (j.organization_id, j.repository_id, j.run_id, j.id, ${version}::integer, j.digest)
      )
    ORDER BY j.collected_at, j.id LIMIT 30
    FOR SHARE OF j SKIP LOCKED
    `;
    if (candidates.length) {
      // Lock inputs until inserts finish so expiry can cancel every matching analysis.
      await tx.failureAnalysis.createMany({
        data: candidates.map(item => ({ ...item, version, availableAt: now })), skipDuplicates: true,
      });
    }
  });
  const due = { version, status: { in: ["pending", "processing"] }, availableAt: { lte: now } };
  await db.failureAnalysis.updateMany({
    where: { ...due, attempts: { gte: settings.attempts } },
    data: { status: "failed", errorCode: "attempts_exhausted", lease: null, availableAt: null, completedAt: now },
  });
  const ready = await db.failureAnalysis.findMany({
    where: { ...due, attempts: { lt: settings.attempts }, job: eligible },
    select: { id: true, organizationId: true, repositoryId: true, runId: true, jobId: true },
    take: 30, orderBy: [{ availableAt: "asc" }, { id: "asc" }],
  });
  if (ready.length) await queue.addBulk(ready.map(data => ({
    name: "analyze", data, opts: { jobId: data.id, removeOnComplete: true, removeOnFail: true },
  })));
}

export async function processAnalysis(
  db: PrismaClient, task: Task, key: Buffer | LogKeyring, provider: AnalysisProvider, settings: Settings,
) {
  const now = new Date();
  const lease = randomUUID();
  const where = {
    ...task, version, status: { in: ["pending", "processing"] }, availableAt: { lte: now },
    attempts: { lt: settings.attempts },
    job: { status: "completed", conclusion: "failure", logStatus: "collected",
      run: { status: "completed", conclusion: "failure", repository: active } },
  };
  const claim = await db.failureAnalysis.updateMany({
    where, data: { status: "processing", startedAt: now, attempts: { increment: 1 },
      availableAt: new Date(now.getTime() + (settings.leaseMs ?? 120_000)), errorCode: null, lease },
  });
  if (!claim.count) return;
  const claimed = { ...task, version, lease, status: "processing" };
  const row = await db.failureAnalysis.findFirst({
    where: claimed,
    select: { attempts: true, inputDigest: true, job: { select: {
      logBytes: true, digest: true, encryptedLog: true, logKeyId: true, truncated: true,
    } } },
  });
  if (!row) return;
  const job = row.job;
  const save = (data: Parameters<typeof db.failureAnalysis.updateMany>[0]["data"]) =>
    db.failureAnalysis.updateMany({
      where: { ...claimed, job: { digest: row.inputDigest, logStatus: "collected", run: { repository: active } } }, data,
    });
  const finish = { lease: null, availableAt: null, completedAt: new Date() };
  if (job.digest !== row.inputDigest) {
    await db.failureAnalysis.updateMany({ where: claimed, data: { ...finish, status: "failed", errorCode: "input_changed" } });
    return;
  }
  let evidence;
  try {
    if (job.logBytes === null || !job.encryptedLog) throw new Error("invalid_log");
    const raw = openLog(job.encryptedLog, key, task.organizationId, task.jobId, job.logBytes, row.inputDigest, job.logKeyId);
    try { evidence = extractEvidence(raw, job.truncated === true); }
    finally { raw.fill(0); }
  } catch (error) {
    if (error instanceof LogKeyUnavailable) {
      await save({ status: "pending", errorCode: "log_key_unavailable", lease: null,
        attempts: { decrement: 1 }, availableAt: new Date(Date.now() + 300_000) });
    } else {
      await save({ ...finish, status: "failed", errorCode: "invalid_log" });
    }
    return;
  }

  let result;
  try {
    result = await analyzeFailure(evidence, provider);
  } catch (error) {
    const providerError = error instanceof ProviderError ? error : undefined;
    const errorCode = providerError?.message ?? "invalid_model_output";
    if (providerError?.retryable && row.attempts < settings.attempts) {
      const backoff = Math.min(300_000, settings.backoff * 2 ** (row.attempts - 1));
      await save({ status: "pending", errorCode, lease: null,
        availableAt: new Date(Date.now() + Math.max(providerError.retryAfterMs, backoff)) });
    } else {
      await save({ ...finish, completedAt: new Date(), status: "failed", errorCode });
    }
    return;
  }
  await save({ ...finish, completedAt: new Date(), ...result });
}

export function startAnalysis(
  db: PrismaClient, redis: Redis, consumer: Redis, key: Buffer | LogKeyring, provider: AnalysisProvider,
  settings: Settings, log: Log,
) {
  const queue = new Queue<Task>(queueName, { connection: redis });
  const worker = new Worker<Task>(queueName, async job => {
    const { data } = job;
    if (job.name !== "analyze" || !data || job.id !== data.id ||
        Object.keys(data).length !== 5 || ![data.id, data.organizationId, data.repositoryId, data.runId, data.jobId]
          .every(value => typeof value === "string" && uuid.test(value))) throw new UnrecoverableError("invalid_analysis_task");
    await processAnalysis(db, data, key, provider, settings);
  }, { connection: consumer, concurrency: 1, maxStalledCount: 1 });
  queue.on("error", () => log("analysis_queue_error"));
  worker.on("error", () => log("analysis_worker_error"));
  worker.on("failed", () => log("analysis_task_failed"));
  let pending: Promise<void> | undefined;
  const timer = setInterval(() => {
    pending ??= scheduleAnalysis(db, queue, settings).catch(() => log("analysis_schedule_error"))
      .finally(() => { pending = undefined; });
  }, settings.interval);
  return { queue, worker, async close() {
    clearInterval(timer);
    await pending;
    await worker.close();
    await queue.close();
  } };
}
