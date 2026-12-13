import { webhookObject } from "@devopsai/database";
import type { PrismaClient } from "@devopsai/database";
import { connection, label, numberId, readRun, saveRun, timestamp, valid } from "./actions.ts";
import type { Scope } from "./actions.ts";

export function readJob(value: unknown, runId: bigint, attempt: number, fullName: string) {
  const job = webhookObject(value);
  const githubJobId = numberId(job.id);
  valid(numberId(job.run_id) === runId && job.run_attempt === attempt);
  const url = label(job.html_url);
  valid(url.toLowerCase() === "https://github.com/" + fullName.toLowerCase() + "/actions/runs/" + runId + "/job/" + githubJobId);
  const status = label(job.status);
  const conclusion = job.conclusion === null ? null : label(job.conclusion);
  valid(["queued","pending","waiting","in_progress","completed","requested"].includes(status));
  valid((status === "completed") === !!conclusion);
  return { githubJobId, name: label(job.name), status, conclusion, url,
    startedAt: timestamp(job.started_at), completedAt: timestamp(job.completed_at) };
}

export async function monitor(db: PrismaClient, scope: Scope, id: string, key: Buffer, fetcher = fetch) {
  const run = await db.workflowRun.findFirst({ where: { ...scope, id } });
  if (!run?.monitorAt || run.monitorAt > new Date()) return;
  const { repo, client } = await connection(db, scope, key, fetcher);
  const path = "runs/" + run.githubRunId + "/attempts/" + run.runAttempt;
  const current = readRun((await client.json(path)).body, client.fullName, repo.githubRepositoryId);
  const snapshot = current.snapshot.workflow_run;
  valid(BigInt(snapshot.id) === run.githubRunId && snapshot.run_attempt === run.runAttempt);
  const { body, more } = await client.json(path + "/jobs", run.jobsPage);
  valid(Array.isArray(body.jobs) && body.jobs.length <= 30);
  const jobs = body.jobs.map(job => readJob(job, run.githubRunId, run.runAttempt, client.fullName));
  const done = snapshot.status === "completed";
  await db.$transaction(async tx => {
    const changed = await tx.workflowRun.updateMany({
      where: { ...scope, id, monitorAt: run.monitorAt, repository: { disconnectedAt: null } },
      data: { jobsPage: more ? run.jobsPage + 1 : 1, monitorError: null,
        monitorAt: new Date(Date.now() + (more ? 2000 : 60000)) },
    });
    if (!changed.count) return;
    await saveRun(tx, scope, current);
    for (const job of jobs) {
      const identity = { ...scope, runId: id, githubJobId: job.githubJobId };
      const stored = await tx.workflowJob.upsert({
        where: { organizationId_repositoryId_runId_githubJobId: identity },
        create: { ...scope, runId: id, ...job }, update: {},
        select: { id: true, status: true, logStatus: true },
      });
      if (stored.status === "completed" && job.status !== "completed") continue;
      const ready = job.status === "completed" && stored.logStatus === "waiting";
      await tx.workflowJob.updateMany({ where: { ...identity, id: stored.id }, data: { ...job,
        ...(ready && { collectAt: new Date(), logStatus: "pending" }) } });
    }
    if (done && !more && !await tx.workflowJob.count({ where: { ...scope, runId: id, status: { not: "completed" } } }))
      await tx.workflowRun.updateMany({ where: { ...scope, id }, data: { monitorAt: null } });
  }, { timeout: 20000 });
}
