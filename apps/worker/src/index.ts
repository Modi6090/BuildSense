import { lifecycleConfig, startLogLifecycle } from "./log-lifecycle.ts";
import { analysisConfig, localProvider } from "./analysis/provider.ts";
import { startAnalysis } from "./analysis/queue.ts";
import { pipelineKeys, startPipeline } from "./pipeline.ts";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { workerEnv, workflowQueueEnv } from "@devopsai/config";
import { PrismaClient } from "@devopsai/database";
import { dispatchWorkflowEvents, processWorkflowEvent, workflowQueueName } from "./workflow-queue.ts";
import type { WorkflowJob } from "./workflow-queue.ts";

function log(event: string, fields?: Record<string, string | number>) {
  console.info(JSON.stringify({ service: "worker", event, ...fields }));
}

async function start() {
  const { REDIS_URL, WORKER_HOST, WORKER_PORT } = workerEnv();
  const config = workflowQueueEnv();
  const keys = pipelineKeys();
  const model = analysisConfig();
  const lifecycle = lifecycleConfig();
  if (model && !keys) throw new Error("Failure analysis requires Actions monitoring");
  if (keys && !config) throw new Error("Monitoring requires workflow queue");
  if ((lifecycle.retention || lifecycle.rotate) && !config) throw new Error("Log lifecycle requires workflow queue");
  if (lifecycle.rotate && !keys) throw new Error("Log key rotation requires Actions monitoring");
  const db = config && new PrismaClient({ datasourceUrl: config.DATABASE_URL });
  const redis = new Redis(REDIS_URL, {
    connectTimeout: 5000, commandTimeout: 2000, maxRetriesPerRequest: 1, enableOfflineQueue: false,
  });
  redis.on("error", () => log("redis_connection_error"));
  const queue = new Queue<WorkflowJob, void, string>(workflowQueueName, { connection: redis });
  queue.on("error", () => log("queue_error"));
  const consumerRedis = db && redis.duplicate({
    maxRetriesPerRequest: null, enableOfflineQueue: true, commandTimeout: undefined,
  });
  consumerRedis?.on("error", () => log("consumer_redis_error"));
  const worker = db && consumerRedis && new Worker<WorkflowJob, void, string>(
    workflowQueueName, (job) => processWorkflowEvent(db, job),
    { connection: consumerRedis, maxStalledCount: 1 },
  );
  worker?.on("error", () => log("worker_error"));
  worker?.on("completed", (job) => log("workflow_job_completed", { jobId: job.id ?? "unknown" }));
  worker?.on("failed", (job) => log("workflow_job_failed", { attemptsMade: job?.attemptsMade ?? 0 }));
  worker?.on("stalled", () => log("workflow_job_stalled"));

  const pipeline = keys && db && consumerRedis && config ? startPipeline(db, redis, consumerRedis, keys, {
    attempts: config.WORKFLOW_QUEUE_ATTEMPTS, backoff: config.WORKFLOW_QUEUE_BACKOFF_MS, interval: 5000,
  }, log) : undefined;
  const analysis = model && db && consumerRedis && keys && config
    ? startAnalysis(db, redis, consumerRedis, keys.storage, localProvider(model.kind, model.url, model.model, model.apiKey, fetch, model.timeout), {
      interval: 5000, leaseMs: model.timeout + 60_000,
      attempts: config.WORKFLOW_QUEUE_ATTEMPTS, backoff: config.WORKFLOW_QUEUE_BACKOFF_MS,
    }, log) : undefined;
  const maintenance = db && (lifecycle.retention || lifecycle.rotate)
    ? startLogLifecycle(db, lifecycle, keys?.storage, log) : undefined;
  const stopping = new AbortController();
  let lastDispatchCheck = 0;
  const dispatch = async () => {
    if (!db || !config) return;
    let healthy = true;
    while (!stopping.signal.aborted) {
      try {
        if (redis.status !== "ready") throw new Error();
        await dispatchWorkflowEvents(db, queue, {
          attempts: config.WORKFLOW_QUEUE_ATTEMPTS, backoffMs: config.WORKFLOW_QUEUE_BACKOFF_MS,
        }, log);
        lastDispatchCheck = Date.now();
        if (!healthy) log("workflow_dispatch_recovered");
        healthy = true;
      } catch {
        lastDispatchCheck = 0;
        if (healthy) log("workflow_dispatch_unavailable");
        healthy = false;
      }
      await delay(config.WORKFLOW_DISPATCH_INTERVAL_MS, undefined, { signal: stopping.signal }).catch(() => {});
    }
  };
  const dispatching = dispatch();

  const server = createServer(async (request, response) => {
    if (request.method !== "GET" || request.url !== "/health") {
      response.writeHead(404).end();
      return;
    }
    try {
      if ((analysis && !analysis.worker.isRunning()) || (pipeline && !pipeline.worker.isRunning()) || stopping.signal.aborted || redis.status !== "ready" ||
          (config && (!worker?.isRunning() || consumerRedis?.status !== "ready" ||
            Date.now() - lastDispatchCheck > Math.max(10_000, config.WORKFLOW_DISPATCH_INTERVAL_MS * 3)))) {
        response.writeHead(503).end();
        return;
      }
      await redis.ping();
      response.writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ status: "ok", service: "worker" }));
    } catch {
      response.writeHead(503).end();
    }
  });

  const shutdown = async () => {
    if (stopping.signal.aborted) return;
    stopping.abort();
    server.close();
    server.closeAllConnections();
    try {
      await Promise.all([dispatching, worker?.close(), pipeline?.close(), analysis?.close(), maintenance?.close()]);
      await queue.close();
    } catch {
      log("shutdown_error");
      process.exitCode = 1;
    } finally {
      consumerRedis?.disconnect();
      redis.disconnect();
      await db?.$disconnect().catch(() => { process.exitCode = 1; });
    }
  };
  server.on("error", () => {
    log("server_error");
    process.exitCode = 1;
    void shutdown();
  });
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  server.once("listening", () => log("listening"));
  server.listen(WORKER_PORT, WORKER_HOST);
}

start().catch(() => {
  console.error(JSON.stringify({ service: "worker", event: "startup_error" }));
  process.exitCode = 1;
});
