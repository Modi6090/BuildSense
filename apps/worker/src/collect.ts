import { logLimit, seal } from "./log-crypto.ts";
import type { LogKeyring } from "./log-crypto.ts";
import type { PrismaClient } from "@devopsai/database";
import { ActionError, bounded, connection } from "./actions.ts";
import type { Client, Scope } from "./actions.ts";

export { logLimit, seal } from "./log-crypto.ts";

export async function download(client: Client, job: bigint, fetcher = fetch) {
  let response = await client.request("jobs/" + job + "/logs");
  if (response.status === 302) {
    const url = URL.parse(response.headers.get("location") ?? "");
    await response.body?.cancel();
    const allowed = url && (/^productionresults[a-z0-9]+\.blob\.core\.windows\.net$/.test(url.hostname)
      || url.hostname === "pipelines.actions.githubusercontent.com");
    if (!url || !allowed || url.protocol !== "https:" || url.username || url.password || url.port || url.hash)
      throw new ActionError("unsafe_redirect");
    // Signed URL is single-use data. Never persist it or forward GitHub headers.
    response = await fetcher(url, { redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(30000) });
    if (response.status !== 200) {
      await response.body?.cancel();
      if (response.status === 403) throw new ActionError("expired_link", true);
      if ([404,410].includes(response.status)) throw new ActionError("unavailable");
      throw new ActionError("download_failed", response.status >= 500 || response.status === 429);
    }
  }
  return bounded(response, logLimit);
}

export async function collect(db: PrismaClient, scope: Scope, id: string, key: Buffer, storageKey: Buffer | LogKeyring, fetcher = fetch) {
  const where = { ...scope, id, status: "completed", logStatus: "pending", collectAt: { lte: new Date() }, run: { repository: { disconnectedAt: null } } };
  const job = await db.workflowJob.findFirst({ where, select: { githubJobId: true } });
  if (!job) return;
  const { client } = await connection(db, scope, key, fetcher);
  const { data, truncated } = await download(client, job.githubJobId, fetcher);
  try {
    await db.workflowJob.updateMany({ where, data: { ...seal(data, storageKey, scope.organizationId, id),
      truncated, collectedAt: new Date(), logStatus: "collected", logError: null, collectAt: null } });
  } finally {
    data.fill(0);
  }
}
