import { UnrecoverableError } from "bullmq";
import type { Job, Queue } from "bullmq";
import { lockRepository, parseWorkflowSnapshot, recordWorkflowRun } from "@devopsai/database";
import type { PrismaClient } from "@devopsai/database";

export const workflowQueueName = "pipeline-analysis";
const jobName = "workflow-event";
const dispatchLeaseMs = 30_000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type WorkflowJob = { eventId: string };
type WorkflowQueue = Queue<WorkflowJob, void, string>;
type Log = (event: string, fields?: Record<string, string | number>) => void;
type QueuePolicy = { attempts: number; backoffMs: number };

export function workflowJobId(eventId: string) {
  return `workflow-${eventId}`;
}

async function recordDispatch(db: PrismaClient, id: string) {
  // The consumer can lock the receipt as soon as Redis accepts the job.
  await db.$executeRaw`
    UPDATE webhook_events SET dispatched_at = CURRENT_TIMESTAMP
    WHERE id IN (
      SELECT id FROM webhook_events WHERE id = ${id}::uuid AND dispatched_at IS NULL
      FOR UPDATE SKIP LOCKED
    )
  `;
}

export async function dispatchWorkflowEvents(db: PrismaClient, queue: WorkflowQueue, policy: QueuePolicy, log: Log) {
  const now = new Date();
  const due = await db.webhookEvent.findMany({
    where: { dispatchAvailableAt: { lte: now } },
    orderBy: [{ dispatchAvailableAt: "asc" }, { receivedAt: "asc" }, { id: "asc" }],
    take: 25,
    select: { id: true, dispatchAvailableAt: true },
  });
  for (const event of due) {
    const claim = await db.webhookEvent.updateMany({
      where: { id: event.id, dispatchAvailableAt: event.dispatchAvailableAt },
      data: { dispatchAvailableAt: new Date(Date.now() + dispatchLeaseMs) },
    });
    if (!claim.count) continue;

    const jobId = workflowJobId(event.id);
    const existing = await queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state !== "unknown") await recordDispatch(db, event.id);
      if (state === "failed") {
        const failed = await db.webhookEvent.updateMany({
          where: { id: event.id, dispatchAvailableAt: { not: null } },
          data: { failedAt: new Date(), failureCode: "job_exhausted", dispatchAvailableAt: null },
        });
        if (failed.count) log("workflow_dispatch_failed", { jobId });
        continue;
      }
      if (state !== "unknown") continue;
    }
    await queue.add(jobName, { eventId: event.id }, {
      jobId, attempts: policy.attempts, backoff: { type: "exponential", delay: policy.backoffMs },
      removeOnComplete: { age: 86_400, count: 1000 },
      // Retain terminal failures until operators have inspected the durable records.
      removeOnFail: false,
    });
    await recordDispatch(db, event.id);
    log("workflow_job_dispatched", { jobId });
  }
}

export async function processWorkflowEvent(db: PrismaClient, job: Pick<Job<WorkflowJob>, "data" | "id" | "name">) {
  const eventId = job.data?.eventId;
  if (job.name !== jobName || typeof eventId !== "string" || !uuid.test(eventId) || job.id !== workflowJobId(eventId)) {
    throw new UnrecoverableError("Invalid workflow job");
  }

  let failed: string | undefined;
  try {
    failed = await db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string; pending: boolean }[]>`
        SELECT id, dispatch_available_at IS NOT NULL AS pending
        FROM webhook_events WHERE id = ${eventId}::uuid FOR UPDATE
      `;
      if (!locked) return "event_not_found";
      if (!locked.pending) return;
      const event = await tx.webhookEvent.findUniqueOrThrow({ where: { id: locked.id } });
      let snapshot;
      let failureCode: string | undefined;
      try {
        snapshot = parseWorkflowSnapshot(event.payload);
        if (event.eventType !== "workflow_run" || event.action !== snapshot.action) throw new Error();
      } catch {
        failureCode = "invalid_event";
      }
      if (!failureCode && snapshot) {
        const repository = await lockRepository(tx, event.repositoryId, snapshot.repository.id, snapshot.repository.full_name);
        if (!repository || repository.organizationId !== event.organizationId) {
          failureCode = "repository_unavailable";
        } else {
          await recordWorkflowRun(tx, repository, snapshot);
        }
      }
      const now = new Date();
      await tx.webhookEvent.update({
        where: { id: event.id },
        data: {
          dispatchAvailableAt: null,
          dispatchedAt: event.dispatchedAt ?? now,
          processedAt: failureCode ? null : now,
          failedAt: failureCode ? now : null,
          failureCode,
        },
      });
      return failureCode;
    });
  } catch {
    // BullMQ stores the thrown error in Redis. Keep database diagnostics out of it.
    throw new Error("Workflow processing temporarily unavailable");
  }
  if (failed) throw new UnrecoverableError(failed);
}
