import { createCipheriv, createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@devopsai/database";
import { ActionError, bounded, connection } from "./actions.ts";
import type { Client, Scope } from "./actions.ts";

export const logLimit = 256 * 1024;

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

export function seal(data: Buffer, key: Buffer, organizationId: string, id: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(JSON.stringify(["job-log-v1", organizationId, id])));
  const bytes = Buffer.concat([nonce, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  return { encryptedLog: new Uint8Array(bytes), digest: createHash("sha256").update(data).digest("hex"), logBytes: data.length };
}

export async function collect(db: PrismaClient, scope: Scope, id: string, key: Buffer, storageKey: Buffer, fetcher = fetch) {
  const where = { ...scope, id, status: "completed", logStatus: "pending", collectAt: { lte: new Date() }, run: { repository: { disconnectedAt: null } } };
  const job = await db.workflowJob.findFirst({ where, select: { githubJobId: true } });
  if (!job) return;
  const { client } = await connection(db, scope, key, fetcher);
  const { data, truncated } = await download(client, job.githubJobId, fetcher);
  await db.workflowJob.updateMany({ where, data: { ...seal(data, storageKey, scope.organizationId, id),
    truncated, collectedAt: new Date(), logStatus: "collected", logError: null, collectAt: null } });
}
