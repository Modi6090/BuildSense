"use client";

import { useEffect, useState } from "react";
import { WorkflowHistory } from "./workflow-history";

type Hook = {
  id: string; name: string; managed: boolean; error: string | null;
  verifiedAt: string | null; lastDelivery: string | null;
};
type Catalog = {
  repositories: { id: string; owner: string; name: string }[];
  githubAccountId: string; nextPage: number | null;
};
const button = "rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100 disabled:opacity-50";

async function request(path: string, method = "GET", body?: object) {
  const response = await fetch("/api/" + path, {
    method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (response.status === 204) return;
  const fallback = "The repository API is unavailable. Refresh to try again.";
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error(fallback);
  const data = await response.json().catch(() => { throw new Error(fallback); });
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : fallback);
  return data;
}

export function WebhookControls() {
  const [state, setState] = useState<{ enabled: boolean; repositories: Hook[] }>();
  type Delivery = { id: string; failed: boolean; code: number | null; time: string };
  const [history, setHistory] = useState<Record<string, Delivery | null | "queued">>({});
  const [catalog, setCatalog] = useState<Catalog>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action?: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      try { await action?.(); }
      finally { setState(await request("repositories")); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to reach the API");
    } finally { setBusy(false); }
  }
  useEffect(() => { void run(); }, []);
  const browse = (page: number) => run(async () => setCatalog(await request("github/repositories?page=" + page)));
  return (
    <section className="mt-6 w-full space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-xl font-semibold">Repository webhooks</h2>
        <button className={button} disabled={busy} onClick={() => { setHistory({}); void run(); }}>Refresh</button>
        <button className={button} disabled={busy} onClick={() => browse(1)}>Browse repositories</button>
      </div>
      {state && !state.enabled && <p>Manual mode. Set GITHUB_WEBHOOK_ORIGIN on the API to enable automatic setup.</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {catalog && <div className="max-h-64 overflow-auto rounded border bg-white p-3">
        {catalog.repositories.map(repo => <div key={repo.id} className="flex items-center justify-between py-1">
          {repo.owner}/{repo.name}
          <button className={button} disabled={busy || state?.repositories.some(r => r.name === repo.owner + "/" + repo.name)}
            onClick={() => run(() => request("repositories", "POST", {
              githubRepositoryId: repo.id, githubAccountId: catalog.githubAccountId,
            }))}>Connect</button>
        </div>)}
        {catalog.nextPage && <button className={button} disabled={busy} onClick={() => browse(catalog.nextPage!)}>Next page</button>}
        <button className={button} onClick={() => setCatalog(undefined)}>Close</button>
      </div>}
      {state?.repositories.length === 0 && <p>No repositories connected yet.</p>}
      {state?.repositories.map(repo => {
        const path = "repositories/" + repo.id;
        const last = history[repo.id];
        return <article key={repo.id} className="space-y-2 rounded-lg border bg-white p-4">
          <h3 className="font-semibold">{repo.name}</h3>
          <p>{repo.error ? "Needs attention" : !repo.managed ? "Connected · unmanaged" :
            repo.verifiedAt ? "Signed ping received " + new Date(repo.verifiedAt).toLocaleString() : "Awaiting signed ping"}</p>
          <p className="text-sm text-slate-600">Last workflow delivery · {repo.lastDelivery ? new Date(repo.lastDelivery).toLocaleString() : "None received"}</p>
          {repo.error && <p className="text-red-700">{repo.error}</p>}
          {last === "queued" ? <p>Redelivery requested. Check GitHub again shortly.</p> :
            last === null ? <p>No workflow in the most recent 100 attempts.</p> :
            last && <p>GitHub attempt · {new Date(last.time).toLocaleString()} · {last.code ? "HTTP " + last.code : "No response"}</p>}
          <div className="flex flex-wrap gap-2">
            {repo.managed && <button className={button} disabled={busy} onClick={() => run(async () => {
              setHistory(previous => {
                const next = { ...previous };
                delete next[repo.id];
                return next;
              });
              const delivery = await request(path + "/delivery");
              setHistory({ ...history, [repo.id]: delivery });
            })}>Check GitHub delivery</button>}
            {last && last !== "queued" && last.failed && <button className={button} disabled={busy} onClick={() => run(async () => {
              await request(path + "/delivery", "POST", { deliveryId: last.id });
              setHistory({ ...history, [repo.id]: "queued" });
            })}>Retry delivery</button>}
            {state.enabled && <button className={button} disabled={busy}
              onClick={() => run(() => request(path + "/webhook", "POST", {}))}>
              {repo.error ? "Retry sync" : repo.managed ? "Sync and ping" : "Set up webhook"}
            </button>}
            <button className={button} disabled={busy} onClick={() => {
              if (confirm("Disconnect " + repo.name + " and remove its managed webhook?"))
                void run(() => request(path, "DELETE"));
            }}>Disconnect</button>
          </div>
          <WorkflowHistory repositoryId={repo.id} />
        </article>;
      })}
    </section>
  );
}
