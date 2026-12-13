import { Queue, Worker, UnrecoverableError } from "bullmq";
import type { Redis } from "ioredis";
import type { PrismaClient } from "@devopsai/database";
import { ActionError, discover } from "./actions.ts";
import { monitor } from "./monitor.ts";
import { collect } from "./collect.ts";
import { logKeysFromEnv } from "./log-crypto.ts";
import type { LogKeyring } from "./log-crypto.ts";

type Kind = "discover" | "monitor" | "collect";
type Task = { organizationId: string; repositoryId: string; id: string };
type Keys = { token: Buffer; storage: Buffer | LogKeyring };
type Settings = { attempts: number; backoff: number; interval: number };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function pipelineKeys(env = process.env): Keys | undefined {
  if (!env.ACTIONS_MONITORING_ENABLED || env.ACTIONS_MONITORING_ENABLED === "false") return;
  const token = env.GITHUB_TOKEN_ENCRYPTION_KEY ?? "";
  if (env.ACTIONS_MONITORING_ENABLED !== "true" || !/^[a-f0-9]{64}$/i.test(token)) {
    throw new Error("Invalid monitoring configuration");
  }
  return { token: Buffer.from(token,"hex"), storage: logKeysFromEnv(env, token) };
}

export async function schedule(db: PrismaClient, queue: Queue<Task>, settings: Settings) {
  const due = { lte: new Date() };
  const active = { disconnectedAt: null };
  const select = { organizationId: true, repositoryId: true, id: true };
  const [repos, runs, jobs] = await Promise.all([
    db.repository.findMany({ where: { ...active, discoverAt: due }, take: 20,
      select: { organizationId: true, id: true }, orderBy: { discoverAt: "asc" } }),
    db.workflowRun.findMany({ where: { monitorAt: due, repository: active }, take: 30,
      select, orderBy: { monitorAt: "asc" } }),
    db.workflowJob.findMany({ where: { collectAt: due, logStatus: "pending", run: { repository: active } },
      take: 30, select, orderBy: { collectAt: "asc" } }),
  ]);
  function task(name: Kind, data: Task) {
    return { name, data, opts: { jobId: name + "-" + data.id, attempts: settings.attempts,
      backoff: { type: "exponential", delay: settings.backoff }, removeOnComplete: true, removeOnFail: true } };
  }
  const batch = [...repos.map(r => task("discover", { ...r, repositoryId: r.id })),
    ...runs.map(r => task("monitor", r)), ...jobs.map(j => task("collect", j))];
  if (batch.length) await queue.addBulk(batch);
}

async function recordError(db: PrismaClient, name: string, task: Task, error: ActionError) {
  const { id, repositoryId, organizationId } = task;
  const where = { id, organizationId, repositoryId };
  const next = new Date(Date.now() + Math.max(error.wait, error.retry ? 300000 : 3600000));
  if (name === "discover") await db.repository.updateMany({ where: { id, organizationId, disconnectedAt: null },
    data: { discoveryError: error.message, discoverAt: next } });
  if (name === "monitor") await db.workflowRun.updateMany({ where: { ...where, monitorAt: { not: null } },
    data: { monitorError: error.message, monitorAt: next } });
  if (name === "collect") {
    const terminal = ["unavailable","unsafe_redirect"].includes(error.message);
    await db.workflowJob.updateMany({ where: { ...where, logStatus: "pending" }, data: {
      logError: error.message, collectAt: terminal ? null : next, logStatus: terminal ? "unavailable" : "pending" } });
  }
}

export function startPipeline(db: PrismaClient, redis: Redis, consumer: Redis, keys: Keys,
  settings: Settings, log: (event: string, fields?: Record<string,string|number>) => void, fetcher = fetch) {
  const queue = new Queue<Task>("actions-monitoring", { connection: redis });
  const worker = new Worker<Task>("actions-monitoring", async job => {
    const { name, data } = job;
    if (!data || !["discover","monitor","collect"].includes(name) ||
        ![data.id,data.organizationId,data.repositoryId].every(x => typeof x === "string" && uuid.test(x)) ||
        job.id !== name + "-" + data.id || (name === "discover" && data.repositoryId !== data.id))
      throw new UnrecoverableError("invalid_task");
    const scope = { organizationId: data.organizationId, repositoryId: data.repositoryId };
    try {
      if (name === "discover") await discover(db, scope, keys.token, fetcher);
      if (name === "monitor") await monitor(db, scope, data.id, keys.token, fetcher);
      if (name === "collect") await collect(db, scope, data.id, keys.token, keys.storage, fetcher);
    } catch (cause) {
      const error = cause instanceof ActionError ? cause : new ActionError("sync_failed", true);
      if (error.wait) {
        // Back off this resource durably and pause other callers sharing the limit.
        try {
          await recordError(db, name, data, error);
          await worker.rateLimit(error.wait);
        } catch { throw new Error("rate_limit_write_failed"); }
        throw new UnrecoverableError("rate_limited");
      }
      if (error.retry && job.attemptsMade + 1 < settings.attempts) throw new Error(error.message);
      try { await recordError(db, name, data, error); }
      catch { throw new Error("status_write_failed"); }
      throw new UnrecoverableError(error.message);
    }
  }, { connection: consumer, concurrency: 2, limiter: { max: 30, duration: 60000 }, maxStalledCount: 2 });
  worker.on("completed", job => log("actions_completed", { jobId: job.id! }));
  worker.on("failed", job => log("actions_failed", { attempts: job?.attemptsMade ?? 0 }));
  worker.on("error", () => log("actions_worker_error"));
  queue.on("error", () => log("actions_queue_error"));
  let pending: Promise<void> | undefined;
  function tick() {
    pending ??= schedule(db,queue,settings).catch(()=> log("actions_schedule_failed")).finally(()=> { pending = undefined; });
  }
  const timer = setInterval(tick, settings.interval);
  return { queue, worker, async close() {
    clearInterval(timer);
    await pending;
    await worker.close();
    await queue.close();
  }};
}
