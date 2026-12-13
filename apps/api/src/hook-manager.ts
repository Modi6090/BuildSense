import { createHash } from "node:crypto";
import type { PrismaClient } from "@devopsai/database";
import { webhookSigningSecret } from "./github-webhook.ts";
import { GitHubRepositoryError } from "./github-repository-client.ts";

type Target = {
  id: string; owner: string; name: string; githubRepositoryId: bigint; githubHookId: bigint | null;
};
type Access = (organization: string, account: string) => Promise<{ token: string }>;
const failure = (message: string) => new GitHubRepositoryError(502, message);

function githubClient(repo: Target, token: string, fetcher: typeof fetch) {
  const base = "https://api.github.com/repos/" + encodeURIComponent(repo.owner) + "/" + encodeURIComponent(repo.name);
  const signal = AbortSignal.timeout(15000);
  async function call(path: string, method = "GET", data?: object) {
    const result = await fetcher(base + path, {
      method, signal, redirect: "error",
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: data && JSON.stringify(data),
    });
    if ([401,403,404].includes(result.status)) throw failure("Check repository admin access and reconnect GitHub with webhook permissions.");
    if (!result.ok) throw failure("GitHub webhook request failed (HTTP " + result.status + "). Retry sync.");
    if (result.status === 204 || result.status === 202) return null;
    if (!path.includes("/deliveries?")) return result.json();
    // Node 24 exposes the original JSON token before numeric rounding.
    return JSON.parse(await result.text(), (field, value, context?: { source?: string }) =>
      field === "id" && typeof value === "number" ? context?.source : value);
  }
  // A deleted or renamed repository's slug can be reused.
  async function verify() {
    if (String((await call("")).id) !== String(repo.githubRepositoryId)) throw failure("Repository identity changed.");
  }
  return { call, verify };
}

export async function recentDelivery(repo: Target, token: string, fetcher: typeof fetch, retryId?: string) {
  if (!repo.githubHookId) throw failure("Set up this webhook first.");
  const { call, verify } = githubClient(repo, token, fetcher);
  await verify();
  const path = "/hooks/" + repo.githubHookId + "/deliveries";
  const deliveries = await call(path + "?per_page=100");
  if (!Array.isArray(deliveries)) throw failure("Invalid delivery history.");
  const last = deliveries.find(d => d.event === "workflow_run");
  if (!last && !retryId) return null;
  if (typeof last?.id !== "string" || !/^[1-9]\d{0,19}$/.test(last.id)) throw failure("Workflow delivery unavailable.");
  const failed = last.status !== "OK" && last.status !== "Pending";
  if (retryId) {
    if (String(last.id) !== retryId || !failed) throw failure("Refresh delivery history before retrying.");
    await call(path + "/" + retryId + "/attempts", "POST");
  }
  return { id: String(last.id), failed, code: Number(last.status_code) || null, time: last.delivered_at };
}

export async function syncHook(repo: Target, token: string, origin: string, key: Buffer,
  remove: boolean, fetcher = fetch) {
  const { call, verify } = githubClient(repo, token, fetcher);
  await verify();
  const url = origin + "/api/webhooks/github?connectionId=" + repo.id;
  let hookId: number | undefined;
  for (let page = 1; ; page++) {
    const hooks = await call("/hooks?per_page=100&page=" + page);
    if (!Array.isArray(hooks)) throw failure("Unexpected GitHub response.");
    const found = hooks.find(h => repo.githubHookId !== null
      ? String(h.id) === String(repo.githubHookId) : h.config?.url === url);
    if (found) {
      if (!Number.isSafeInteger(found.id) || found.id <= 0) throw failure("Invalid GitHub hook ID.");
      hookId = found.id;
      break;
    }
    if (hooks.length < 100) break;
  }
  if (remove) {
    if (hookId) await call("/hooks/" + hookId, "DELETE");
    return null;
  }
  const settings = { active: true, events: ["workflow_run"], config: {
    url, content_type: "json", insecure_ssl: "0", secret: webhookSigningSecret(key, repo.id),
  }};
  const hook = hookId ? await call("/hooks/" + hookId, "PATCH", settings)
    : await call("/hooks", "POST", { name: "web", ...settings });
  if (!Number.isSafeInteger(hook.id) || hook.id <= 0 || (hookId && hook.id !== hookId)) throw failure("Invalid GitHub hook ID.");
  if (hookId) await call("/hooks/" + hookId + "/pings", "POST");
  return BigInt(hook.id);
}

export function hookManager(db: PrismaClient, origin: string | undefined, key: Buffer, access: Access, fetcher = fetch) {
  const version = createHash("sha256").update(key).digest("hex");
  async function sync(organizationId: string, id: string, remove = false) {
    const where = { organizationId, id, disconnectedAt: null };
    const hookLease = new Date(Date.now() + 60000);
    const [repo] = await db.repository.updateManyAndReturn({
      where: { ...where, OR: [{ hookLease: null }, { hookLease: { lt: new Date() } }] },
      data: { hookLease, hookVerifiedAt: null },
    });
    if (!repo) {
      const existing = await db.repository.findFirst({ where: { organizationId, id }, select: { disconnectedAt: true } });
      if (existing?.disconnectedAt && remove) return;
      if (!existing || existing.disconnectedAt) throw new GitHubRepositoryError(404, "Repository connection not found");
      throw new GitHubRepositoryError(409, "Sync in progress.");
    }
    const locked = { ...where, hookLease };
    try {
      let githubHookId = null;
      if ((!remove && origin) || repo.githubHookId) {
        if (!origin && !remove) throw failure("Configure GITHUB_WEBHOOK_ORIGIN.");
        const { token } = await access(organizationId, repo.githubAccountId);
        githubHookId = await syncHook(repo, token, (remove ? repo.hookOrigin : origin)!, key, remove, fetcher);
      } else if (!remove) throw failure("Configure GITHUB_WEBHOOK_ORIGIN.");
      await db.repository.update({ where: locked, data: {
        githubHookId, hookLease: null, hookError: null,
        hookOrigin: remove ? null : origin, hookKeyVersion: remove ? null : version,
        ...(remove && { disconnectedAt: new Date() }),
      }});
    } catch (error) {
      const message = error instanceof GitHubRepositoryError ? error.message : "Webhook sync failed. Retry sync.";
      await db.repository.updateMany({ where: locked, data: { hookLease: null, hookError: message } });
      throw failure(message);
    }
  }
  async function list(organizationId: string) {
    const rows = await db.repository.findMany({
      where: { organizationId, disconnectedAt: null }, orderBy: { name: "asc" },
      include: { webhookEvents: { orderBy: { receivedAt: "desc" }, take: 1, select: { receivedAt: true } } },
    });
    return { enabled: Boolean(origin), repositories: rows.map(r => ({
      id: r.id, name: r.owner + "/" + r.name, error: r.hookError,
      managed: Boolean(r.githubHookId), lastDelivery: r.webhookEvents[0]?.receivedAt ?? null,
      verifiedAt: r.hookVerifiedAt,
    })) };
  }
  async function reconcile() {
    if (!origin) return;
    const rows = await db.repository.findMany({ where: { disconnectedAt: null, githubHookId: { not: null } },
      select: { organizationId: true, id: true, hookOrigin: true, hookKeyVersion: true } });
    for (const row of rows) {
      if (row.hookOrigin !== origin || row.hookKeyVersion !== version)
        await sync(row.organizationId, row.id).catch(() => undefined);
    }
  }
  async function delivery(organizationId: string, id: string, retryId?: string) {
    const repo = await db.repository.findFirst({ where: { organizationId, id, disconnectedAt: null } });
    if (!repo) throw new GitHubRepositoryError(404, "Repository connection not found");
    const { token } = await access(organizationId, repo.githubAccountId);
    try {
      return await recentDelivery(repo, token, fetcher, retryId);
    } catch (error) {
      if (error instanceof GitHubRepositoryError) throw error;
      throw failure("Cannot reach GitHub delivery history.");
    }
  }
  return { sync, list, reconcile, delivery };
}
