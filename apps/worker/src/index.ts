import { createServer } from "node:http";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { workerEnv } from "@devopsai/config";

const log = (event: string) => console.info(JSON.stringify({ service: "worker", event }));

async function start() {
  const { REDIS_URL, WORKER_HOST, WORKER_PORT } = workerEnv();
  const redis = new Redis(REDIS_URL, { connectTimeout: 5000, commandTimeout: 2000 });
  redis.on("error", () => log("redis_connection_error"));
  const queue = new Queue("pipeline-analysis", { connection: redis });
  queue.on("error", () => log("redis_error"));

  const server = createServer(async (request, response) => {
    if (request.method !== "GET" || request.url !== "/health") {
      response.writeHead(404).end();
      return;
    }
    try {
      if (redis.status !== "ready") {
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
    server.close();
    server.closeAllConnections();
    redis.disconnect();
    try {
      await queue.close();
    } catch {
      log("shutdown_error");
      process.exitCode = 1;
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

start().catch((error: Error) => {
  console.error(JSON.stringify({ service: "worker", event: "startup_error", message: error.message }));
  process.exitCode = 1;
});
