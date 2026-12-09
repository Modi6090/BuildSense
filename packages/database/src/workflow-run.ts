import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";

export type WorkflowSnapshot = {
  action: string;
  repository: { id: string; full_name: string };
  workflow_run: {
    id: string; run_attempt: number; name: string; head_branch: string | null;
    head_sha: string; status: string; conclusion: string | null; html_url: string;
    created_at: string; updated_at: string;
  };
};

export function githubRepositoryId(value: unknown): bigint | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== "string" || !/^[1-9][0-9]{0,18}$/.test(value)) return;
  const id = BigInt(value);
  if (id <= 9223372036854775807n) return id;
}

export function webhookObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}

function field(value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) throw new Error();
  return value;
}

function date(value: unknown) {
  const timestamp = field(value, 24);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(timestamp)) throw new Error();
  const parsed = new Date(timestamp).toISOString();
  if (parsed !== (timestamp.length === 20 ? timestamp.replace("Z", ".000Z") : timestamp)) throw new Error();
  return parsed;
}

export function parseWorkflowSnapshot(payload: unknown): WorkflowSnapshot {
  const body = webhookObject(payload);
  const repository = webhookObject(body.repository);
  const run = webhookObject(body.workflow_run);
  const repoId = githubRepositoryId(repository.id);
  const runId = githubRepositoryId(run.id);
  const fullName = field(repository.full_name, 256);
  const action = field(body.action, 32);
  const status = field(run.status, 32);
  const conclusion = run.conclusion === null ? null : field(run.conclusion, 32);
  const sha = field(run.head_sha, 40);
  const url = new URL(field(run.html_url, 2048));
  const createdAt = date(run.created_at);
  const updatedAt = date(run.updated_at);
  if (!repoId || !runId || typeof run.run_attempt !== "number" || !Number.isInteger(run.run_attempt) ||
      run.run_attempt < 1 || run.run_attempt > 2147483647 || !/^[\w.-]+\/[\w.-]+$/.test(fullName) ||
      !/^[a-f0-9]{40}$/i.test(sha) || url.origin !== "https://github.com" || url.username || url.password ||
      url.search || url.hash || url.pathname.toLowerCase() !== `/${fullName.toLowerCase()}/actions/runs/${runId}` ||
      !["requested", "in_progress", "completed"].includes(action) ||
      !["queued", "requested", "waiting", "pending", "in_progress", "completed"].includes(status) ||
      (action === "completed") !== (status === "completed") ||
      (status === "completed") !== (conclusion !== null) ||
      (conclusion !== null && !/^[a-z_]+$/.test(conclusion)) || updatedAt < createdAt) throw new Error();
  return {
    action, repository: { id: repoId.toString(), full_name: fullName },
    workflow_run: {
      id: runId.toString(), run_attempt: run.run_attempt, name: field(run.name, 512),
      head_branch: run.head_branch === null ? null : field(run.head_branch, 512),
      head_sha: sha.toLowerCase(), status, conclusion, html_url: url.href,
      created_at: createdAt, updated_at: updatedAt,
    },
  };
}

export type RepositoryIdentity = { id: string; organizationId: string };

export async function lockRepository(tx: Prisma.TransactionClient, id: string, githubId: string, fullName: string) {
  const [repository] = await tx.$queryRaw<RepositoryIdentity[]>`
    SELECT id, organization_id AS "organizationId" FROM repositories
    WHERE id = ${id}::uuid AND github_repository_id = ${BigInt(githubId)}
      AND lower(owner || '/' || name) = lower(${fullName}) AND disconnected_at IS NULL
    FOR SHARE
  `;
  return repository;
}

export async function recordWorkflowRun(tx: Prisma.TransactionClient, repository: RepositoryIdentity, snapshot: WorkflowSnapshot) {
  const run = snapshot.workflow_run;
  await tx.$executeRaw`
    INSERT INTO workflow_runs (
      id, organization_id, repository_id, github_run_id, run_attempt, status, conclusion,
      head_sha, workflow_name, branch, url, github_created_at, github_updated_at, updated_at
    ) VALUES (
      ${randomUUID()}::uuid, ${repository.organizationId}::uuid, ${repository.id}::uuid,
      ${BigInt(run.id)}, ${run.run_attempt}, ${run.status}, ${run.conclusion},
      ${run.head_sha}, ${run.name}, ${run.head_branch}, ${run.html_url},
      ${new Date(run.created_at)}, ${new Date(run.updated_at)}, CURRENT_TIMESTAMP
    )
    ON CONFLICT (organization_id, repository_id, github_run_id, run_attempt) DO UPDATE SET
      status = EXCLUDED.status, conclusion = EXCLUDED.conclusion, head_sha = EXCLUDED.head_sha,
      workflow_name = EXCLUDED.workflow_name, branch = EXCLUDED.branch, url = EXCLUDED.url,
      github_created_at = LEAST(workflow_runs.github_created_at, EXCLUDED.github_created_at),
      github_updated_at = EXCLUDED.github_updated_at, updated_at = CURRENT_TIMESTAMP
    WHERE (workflow_runs.status <> 'completed' OR EXCLUDED.status = 'completed')
      AND (workflow_runs.github_updated_at IS NULL
        OR EXCLUDED.github_updated_at > workflow_runs.github_updated_at
        OR (EXCLUDED.github_updated_at = workflow_runs.github_updated_at
          AND (CASE EXCLUDED.status WHEN 'completed' THEN 2 WHEN 'in_progress' THEN 1 ELSE 0 END) >
              (CASE workflow_runs.status WHEN 'completed' THEN 2 WHEN 'in_progress' THEN 1 ELSE 0 END)))
  `;
}
