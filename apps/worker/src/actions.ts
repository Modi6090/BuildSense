import { decryptGitHubToken } from "@devopsai/config";
import { githubRepositoryId, parseWorkflowSnapshot, recordWorkflowRun, webhookObject } from "@devopsai/database";
import type { PrismaClient, Prisma } from "@devopsai/database";

export type Scope = { organizationId: string; repositoryId: string };
export class ActionError extends Error {
  retry: boolean;
  wait: number;
  constructor(code: string, retry = false, wait = 0) {
    super(code);
    this.retry = retry;
    this.wait = wait;
  }
}
export function valid(condition: unknown): asserts condition {
  if (!condition) throw new ActionError("invalid_response");
}
export function numberId(input: unknown) {
  const id = githubRepositoryId(input);
  valid(id);
  return id;
}
export function label(input: unknown) {
  valid(typeof input === "string" && input.trim() && input.length <= 512 && !/[\x00-\x1f]/.test(input));
  return input;
}
export function timestamp(input: unknown) {
  if (input == null) return null;
  const raw = label(input);
  valid(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(raw) && Number.isFinite(Date.parse(raw)));
  return new Date(raw);
}
export async function bounded(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) throw new ActionError("empty_response", true);
  const out = Buffer.alloc(limit);
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return { data: out.subarray(0, n), truncated: false };
      const size = Math.min(value.length, limit - n);
      out.set(value.subarray(0, size), n);
      n += size;
      if (size < value.length) return { data: out, truncated: true };
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export function actions(owner: string, name: string, token: string, fetcher = fetch) {
  valid([owner,name].every(x => /^[\w.-]{1,128}$/.test(x) && x !== "." && x !== ".."));
  const root = "https://api.github.com/repos/" + owner + "/" + name + "/actions/";
  async function request(path: string) {
    const res = await fetcher(root + path, { redirect: "manual", signal: AbortSignal.timeout(20000),
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" } });
    if (res.status === 200 || (res.status === 302 && path.endsWith("/logs"))) return res;
    await res.body?.cancel();
    const header = res.headers.get("retry-after");
    const retry = header && /^\d+$/.test(header) ? Number(header) * 1000 :
      header ? Date.parse(header) - Date.now() : 0;
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000 - Date.now();
    if (res.status === 429 || (res.status === 403 && (retry || res.headers.get("x-ratelimit-remaining") === "0")))
      throw new ActionError("rate_limited", true, Math.max(60000, retry || 0, reset || 0));
    if (res.status === 401) throw new ActionError("revoked");
    if (res.status === 403) throw new ActionError("permission");
    if (res.status === 404 || res.status === 410) throw new ActionError("unavailable");
    throw new ActionError("provider", res.status >= 500 || res.status === 408);
  }
  async function json(path: string, page?: number) {
    if (page !== undefined) valid(Number.isSafeInteger(page) && page > 0 && page < 10000000);
    const res = await request(path + (page ? "?per_page=30&page=" + page : ""));
    const { data, truncated } = await bounded(res, 4 * 1024 * 1024);
    valid(!truncated);
    // Never follow a provider-supplied URL. Rebuild the next page on the fixed origin.
    const more = !!page && /rel="next"/.test(res.headers.get("link") ?? "");
    return { body: webhookObject(JSON.parse(data.toString())), more };
  }
  return { request, json, fullName: owner + "/" + name };
}
export type Client = ReturnType<typeof actions>;
export async function connection(db: PrismaClient, scope: Scope, key: Buffer, fetcher = fetch) {
  const repo = await db.repository.findFirst({ where: { id: scope.repositoryId, organizationId: scope.organizationId,
    disconnectedAt: null }, include: { githubAccount: true } });
  if (!repo) throw new ActionError("disconnected");
  const account = repo.githubAccount;
  if (account.tokenExpiresAt && account.tokenExpiresAt <= new Date()) throw new ActionError("revoked");
  let token;
  try { token = decryptGitHubToken(account.encryptedAccessToken, key, account); }
  catch { throw new ActionError("credential"); }
  return { repo, client: actions(repo.owner, repo.name, token, fetcher) };
}
export function readRun(input: unknown, fullName: string, githubId: bigint) {
  const run = webhookObject(input);
  const repo = webhookObject(run.repository);
  valid(numberId(repo.id) === githubId && label(repo.full_name).toLowerCase() === fullName.toLowerCase());
  const snapshot = parseWorkflowSnapshot({ repository: repo, workflow_run: run,
    action: run.status === "completed" ? "completed" : run.status === "in_progress" ? "in_progress" : "requested" });
  return { snapshot, metadata: { githubWorkflowId: numberId(run.workflow_id), trigger: label(run.event),
    startedAt: timestamp(run.run_started_at) } };
}
export async function saveRun(tx: Prisma.TransactionClient, scope: Scope, item: ReturnType<typeof readRun>) {
  await recordWorkflowRun(tx, { id: scope.repositoryId, organizationId: scope.organizationId }, item.snapshot);
  const run = item.snapshot.workflow_run;
  await tx.workflowRun.updateMany({ where: { ...scope, githubRunId: BigInt(run.id), runAttempt: run.run_attempt },
    data: item.metadata });
}
export async function discover(db: PrismaClient, scope: Scope, key: Buffer, fetcher = fetch) {
  const { repo, client } = await connection(db, scope, key, fetcher);
  if (repo.discoverAt > new Date()) return;
  const { body, more } = await client.json("runs", repo.discoveryPage);
  valid(Array.isArray(body.workflow_runs) && body.workflow_runs.length <= 30);
  const items = body.workflow_runs.map(run => readRun(run, client.fullName, repo.githubRepositoryId));
  await db.$transaction(async tx => {
    const updated = await tx.repository.updateMany({ where: { id: repo.id, organizationId: scope.organizationId,
      disconnectedAt: null, discoveryPage: repo.discoveryPage, discoverAt: repo.discoverAt },
      data: { discoveryPage: more ? repo.discoveryPage + 1 : 1, discoveryError: null,
        discoverAt: new Date(Date.now() + (more ? 5000 : 300000)) } });
    if (!updated.count) return;
    for (const item of items) await saveRun(tx, scope, item);
  }, { timeout: 20000 });
}
