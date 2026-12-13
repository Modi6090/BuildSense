import { Router } from "express";
import type { PrismaClient } from "@devopsai/database";
import { uuid } from "./gateway-organization.ts";

export function failureAnalysisRouter(db: PrismaClient) {
  const router = Router({ mergeParams: true });
  router.get("/runs/:runId/jobs/:jobId/analysis", async (req, res) => {
    const { id, runId, jobId } = req.params as Record<string, string>;
    if (![id, runId, jobId].every(value => typeof value === "string" && uuid.test(value))) {
      res.status(400).json({ error: "Invalid analysis request" });
      return;
    }
    const organizationId: string = res.locals.organizationId;
    const scope = { organizationId, repositoryId: id, runId };
    const job = await db.workflowJob.findFirst({
      where: { ...scope, id: jobId, run: { repository: { disconnectedAt: null } } },
      select: { digest: true, name: true },
    });
    const analysis = job?.digest ? await db.failureAnalysis.findFirst({
      where: { ...scope, jobId, inputDigest: job.digest, job: { digest: job.digest, run: { repository: { disconnectedAt: null } } } },
      orderBy: { version: "desc" },
      select: { id: true, version: true, status: true, category: true, confidence: true, result: true,
        attempts: true, errorCode: true, createdAt: true, startedAt: true, completedAt: true },
    }) : null;
    res.set("Cache-Control", "no-store");
    if (!analysis) {
      res.status(404).json({ error: "Failure analysis not found" });
      return;
    }
    res.json({ ...analysis, jobId, jobName: job?.name });
  });
  return router;
}
