import type { PrismaClient } from "@devopsai/database";
import { legacyLogKeyId, logKeyring, openLog, seal } from "./log-crypto.ts";
import type { LogKeyring } from "./log-crypto.ts";

const day = 86_400_000;
const batchSize = 30;
const intervalMs = 60_000;

interface JobScope {
  id: string;
  organizationId: string;
  repositoryId: string;
  runId: string;
}

function scopedAnalysis({ id, ...scope }: JobScope) {
  return { ...scope, jobId: id };
}

function days(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (!/^\d{1,4}$/.test(value) || Number(value) < 1 || Number(value) > 3650) {
    throw new Error("Invalid Actions retention period");
  }
  return Number(value);
}

function flag(value: string | undefined) {
  if (value === undefined || value === "" || value === "false") return false;
  if (value === "true") return true;
  throw new Error("Invalid Actions log lifecycle configuration");
}

export function lifecycleConfig(env = process.env) {
  const retention = flag(env.ACTIONS_RETENTION_ENABLED) ? {
    excerptDays: days(env.ACTIONS_LOG_RETENTION_DAYS, 30),
    analysisDays: days(env.ACTIONS_ANALYSIS_RETENTION_DAYS, 90),
  } : undefined;
  return { retention, rotate: flag(env.ACTIONS_LOG_ROTATION_ENABLED) };
}

export async function expireExcerpts(db: PrismaClient, cutoff: Date, now: Date) {
  return db.$transaction(async tx => {
    const jobs = await tx.$queryRaw<JobScope[]>`
      SELECT id, organization_id AS "organizationId", repository_id AS "repositoryId", run_id AS "runId"
      FROM workflow_jobs WHERE log_status = 'collected' AND collected_at <= ${cutoff}
      ORDER BY collected_at, id LIMIT ${batchSize} FOR UPDATE SKIP LOCKED
    `;
    if (!jobs.length) return 0;
    await tx.workflowJob.updateMany({ where: { OR: jobs }, data: {
      logStatus: "expired", encryptedLog: null, logKeyId: null, collectAt: null, logError: null,
    } });
    await tx.failureAnalysis.updateMany({
      where: { status: { in: ["pending", "processing"] }, OR: jobs.map(scopedAnalysis) },
      data: { status: "failed", errorCode: "input_expired", completedAt: now, availableAt: null, lease: null },
    });
    return jobs.length;
  });
}

export async function expireAnalyses(db: PrismaClient, cutoff: Date, now: Date) {
  return db.$transaction(async tx => {
    const rows = await tx.$queryRaw<(JobScope & { analysisId: string })[]>`
      SELECT j.id, j.organization_id AS "organizationId", j.repository_id AS "repositoryId",
        j.run_id AS "runId", a.id AS "analysisId"
      FROM failure_analyses a
      JOIN workflow_jobs j ON (j.organization_id,j.repository_id,j.run_id,j.id)
        = (a.organization_id,a.repository_id,a.run_id,a.job_id)
      WHERE a.status IN ('completed','failed','insufficient') AND a.completed_at <= ${cutoff}
      ORDER BY a.completed_at, a.id LIMIT ${batchSize} FOR UPDATE OF j SKIP LOCKED
    `;
    if (!rows.length) return 0;
    const scopes = rows.map(({ analysisId, ...job }) => ({ analysisId, job }));
    await tx.workflowJob.updateMany({
      where: { analysisPurgedAt: null, OR: scopes.map(({ job }) => job) },
      data: { analysisPurgedAt: now },
    });
    const removed = await tx.failureAnalysis.deleteMany({ where: { OR: scopes.map(({ analysisId, job }) => ({
      id: analysisId, ...scopedAnalysis(job),
    })) } });
    return removed.count;
  });
}

export async function rotateLogBatch(db: PrismaClient, key: LogKeyring | Buffer, after?: string) {
  const { keys, writeId } = logKeyring(key);
  const knownOld = [...keys.keys()].filter(id => id !== writeId);
  const rows = await db.workflowJob.findMany({
    where: {
      logStatus: "collected", encryptedLog: { not: null }, id: after ? { gt: after } : undefined,
      OR: [{ logKeyId: { in: knownOld } }, ...(keys.has(legacyLogKeyId) ? [{ logKeyId: null }] : [])],
    },
    orderBy: { id: "asc" }, take: batchSize,
    select: { id: true, organizationId: true, repositoryId: true, runId: true,
      logKeyId: true, encryptedLog: true, digest: true, logBytes: true },
  });
  let rotated = 0, backfilled = 0, invalid = 0;
  for (const row of rows) {
    const { encryptedLog, logKeyId, logBytes, digest, ...scope } = row;
    if (!encryptedLog) continue;
    const where = { ...scope, logStatus: "collected", encryptedLog, logKeyId };
    if (logKeyId === null && writeId === legacyLogKeyId) {
      backfilled += (await db.workflowJob.updateMany({ where, data: { logKeyId: writeId } })).count;
      continue;
    }
    let replacement;
    try {
      if (!digest || logBytes === null) throw new Error("invalid_log");
      const plain = openLog(encryptedLog, key, scope.organizationId, scope.id, logBytes, digest, logKeyId);
      try { replacement = seal(plain, key, scope.organizationId, scope.id); }
      finally { plain.fill(0); }
    } catch {
      invalid++;
      continue;
    }
    // The row must still hold the same ciphertext. Expiry and concurrent rotation win over stale work.
    rotated += (await db.workflowJob.updateMany({ where, data: replacement })).count;
  }
  return { rotated, backfilled, invalid, after: rows.length === batchSize ? rows.at(-1)?.id : undefined };
}

export function startLogLifecycle(
  db: PrismaClient, config: ReturnType<typeof lifecycleConfig>, key: LogKeyring | Buffer | undefined,
  log: (event: string, fields?: Record<string, number>) => void,
) {
  let after: string | undefined;
  let sweep: Promise<void> | undefined;
  async function run() {
    const now = new Date();
    if (config.retention) {
      const excerpts = await expireExcerpts(db, new Date(now.getTime() - config.retention.excerptDays * day), now);
      const analyses = await expireAnalyses(db, new Date(now.getTime() - config.retention.analysisDays * day), now);
      if (excerpts || analyses) log("actions_retention_expired", { excerpts, analyses });
    }
    if (config.rotate && key) {
      const result = await rotateLogBatch(db, key, after);
      after = result.after;
      const { rotated, backfilled, invalid } = result;
      if (rotated || backfilled || invalid) log("actions_key_rotation", { rotated, backfilled, invalid });
    }
  }

  function tick() {
    sweep ??= run().catch(() => log("actions_log_lifecycle_error")).finally(() => { sweep = undefined; });
  }
  const timer = setInterval(tick, intervalMs);
  tick();
  return { async close() { clearInterval(timer); await sweep; } };
}
