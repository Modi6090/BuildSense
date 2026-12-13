import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, raw } from "express";
import type { ErrorRequestHandler } from "express";
import { uuid } from "./gateway-organization.ts";
import { lockRepository, parseWorkflowSnapshot, recordWorkflowRun, webhookObject } from "@devopsai/database";
import type { PrismaClient, WorkflowSnapshot } from "@devopsai/database";

export function webhookSigningSecret(key: Buffer, connectionId: string) {
  return createHmac("sha256", key).update(`devopsai:github-webhook:v1:${connectionId.toLowerCase()}`).digest("hex");
}

export function createGitHubWebhookRouter(db: PrismaClient, key: Buffer) {
  const router = Router();
  router.post("/webhooks/github", raw({ type: "application/json", limit: "1mb", inflate: false }), async (request, response) => {
    response.set("Cache-Control", "no-store");
    const { connectionId } = request.query;
    const delivery = request.get("X-GitHub-Delivery");
    const eventType = request.get("X-GitHub-Event");
    const signature = request.get("X-Hub-Signature-256");
    if (typeof connectionId !== "string" || !uuid.test(connectionId) || !delivery || !uuid.test(delivery) ||
        !eventType || !/^[a-z_]{1,64}$/.test(eventType)) {
      response.status(400).json({ error: "Invalid webhook routing or headers" });
      return;
    }
    if (!request.is("application/json") || !Buffer.isBuffer(request.body)) {
      response.status(415).json({ error: "Expected an uncompressed JSON body" });
      return;
    }
    const expected = createHmac("sha256", webhookSigningSecret(key, connectionId)).update(request.body).digest();
    if (!signature || !/^sha256=[0-9a-f]{64}$/.test(signature) ||
        !timingSafeEqual(Buffer.from(signature.slice(7), "hex"), expected)) {
      response.status(401).json({ error: "Invalid webhook signature" });
      return;
    }

    let snapshot: WorkflowSnapshot;
    try {
      const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(request.body));
      if (eventType !== "workflow_run") {
        const body = webhookObject(payload);
        if (eventType === "ping" && body.repository && body.hook_id) {
          const repository = webhookObject(body.repository);
          if (typeof repository.id === "number" && Number.isSafeInteger(repository.id)) {
            await db.repository.updateMany({
              where: { id: connectionId, githubRepositoryId: BigInt(repository.id), disconnectedAt: null },
              data: { hookVerifiedAt: new Date() },
            });
          }
        }
        response.status(200).json({ ignored: true });
        return;
      }
      snapshot = parseWorkflowSnapshot(payload);
    } catch {
      response.status(400).json({ error: "Invalid webhook payload" });
      return;
    }

    try {
      const outcome = await db.$transaction(async (tx) => {
        const repository = await lockRepository(tx, connectionId, snapshot.repository.id, snapshot.repository.full_name);
        if (!repository) return "missing";
        const created = await tx.webhookEvent.createMany({
          data: [{
            organizationId: repository.organizationId, repositoryId: repository.id, deliveryId: delivery.toLowerCase(),
            eventType, action: snapshot.action, payload: snapshot, dispatchAvailableAt: new Date(),
          }],
          skipDuplicates: true,
        });
        if (!created.count) {
          const prior = await tx.webhookEvent.findUnique({
            where: { deliveryId: delivery.toLowerCase() }, select: { repositoryId: true },
          });
          return prior?.repositoryId === repository.id ? "duplicate" : "conflict";
        }
        await recordWorkflowRun(tx, repository, snapshot);
        return "accepted";
      });
      if (outcome === "missing" || outcome === "conflict") {
        response.status(404).json({ error: "Webhook connection not found" });
        return;
      }
      response.status(outcome === "duplicate" ? 200 : 202).json({
        accepted: true, duplicate: outcome === "duplicate",
      });
    } catch {
      console.error(JSON.stringify({ service: "api", event: "github_webhook_persistence_failed" }));
      response.set("Retry-After", "10").status(503).json({ error: "Webhook storage unavailable" });
    }
  });
  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (error?.type === "entity.too.large" || error?.type === "encoding.unsupported" ||
        error?.type === "request.size.invalid") {
      response.status(error.status).json({ error: "Invalid webhook request body" });
      return;
    }
    next(error);
  };
  router.use(handleError);
  return router;
}
