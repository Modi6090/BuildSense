"use client";

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";

type Page<T> = { items: T[]; nextPage: number | null };
type WorkflowRun = {
  id: string;
  githubRunId: string;
  workflowName: string | null;
  runAttempt: number;
  branch: string | null;
  status: string;
  conclusion: string | null;
  githubCreatedAt: string | null;
};
type WorkflowJob = {
  id: string;
  name: string;
  status: string;
  conclusion: string | null;
  logStatus: string;
  truncated: boolean;
};

const button = "rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100";

function label(value: string) {
  return value.replaceAll("_", " ");
}

function PageResults<T>({ path, page, onPage, itemName, children }: {
  path: string;
  page: number;
  onPage: (page: number) => void;
  itemName: string;
  children: (items: T[]) => ReactNode;
}) {
  const [result, setResult] = useState<Page<T>>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${path}?page=${page}`, {
          cache: "no-store",
          signal: request.signal,
        });
        if (request.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          setError("Select an organization where you are an administrator, then retry.");
          return;
        }
        if (response.status === 404) {
          setError("This repository or workflow attempt is no longer available.");
          return;
        }
        if (!response.ok) throw new Error("Monitoring request failed");
        const data: Page<T> = await response.json();
        if (!request.signal.aborted) setResult(data);
      } catch {
        if (!request.signal.aborted) setError(`Could not load ${itemName}. Try again.`);
      }
    }
    void load();
    return () => request.abort();
  }, [path, page, itemName, revision]);

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!result && !error && <p role="status" className="text-sm text-slate-600">Loading {itemName}…</p>}
      {result && (result.items.length ? children(result.items) :
        <p role="status" className="text-sm text-slate-600">
          {page === 1 ? `No ${itemName} have been collected yet.` : `No ${itemName} on this page.`}
        </p>)}
      <div className="flex flex-wrap items-center gap-2">
        {page > 1 && <button className={button} onClick={() => onPage(page - 1)}>Previous {itemName}</button>}
        {result?.nextPage && <button className={button} onClick={() => onPage(result.nextPage!)}>Next {itemName}</button>}
        {(result || error) && <button className={button} onClick={() => {
          setError("");
          setResult(undefined);
          setRevision(previous => previous + 1);
        }}>{error ? `Retry ${itemName}` : `Refresh ${itemName}`}</button>}
      </div>
    </div>
  );
}

function Attempt({ run, path }: { run: WorkflowRun; path: string }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const jobsId = useId();
  return (
    <li className="space-y-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 break-words">
          <h5 className="font-medium">{run.workflowName || `Run ${run.githubRunId}`}</h5>
          <p className="text-sm text-slate-600">
            Attempt {run.runAttempt} · {label(run.conclusion || run.status)}
            {run.branch && ` · ${run.branch}`}
            {run.githubCreatedAt && <> · <time dateTime={run.githubCreatedAt}>{new Date(run.githubCreatedAt).toLocaleString()}</time></>}
          </p>
        </div>
        <button className={button} aria-expanded={open} aria-controls={jobsId} onClick={() => {
          setOpen(!open);
          setPage(1);
        }}>{open ? "Hide jobs" : "Show jobs"}</button>
      </div>
      <div id={jobsId} hidden={!open}>
        {open && (
          <PageResults<WorkflowJob> key={page} path={path} page={page} onPage={setPage} itemName="jobs">
            {jobs => (
              <ul className="space-y-2 border-l border-slate-200 pl-4 text-sm">
                {jobs.map(job => (
                  <li key={job.id} className="break-words">
                    <span className="font-medium">{job.name}</span>
                    {` · ${label(job.conclusion || job.status)} · Logs: ${label(job.logStatus)}`}
                    {job.truncated && " (excerpt truncated)"}
                  </li>
                ))}
              </ul>
            )}
          </PageResults>
        )}
      </div>
    </li>
  );
}

export function WorkflowHistory({ repositoryId }: { repositoryId: string }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const historyId = useId();
  const path = `/api/repositories/${encodeURIComponent(repositoryId)}/monitoring/runs`;
  return (
    <div className="space-y-3">
      <button className={button} aria-expanded={open} aria-controls={historyId} onClick={() => {
        setOpen(!open);
        setPage(1);
      }}>{open ? "Hide workflow history" : "View workflow history"}</button>
      <section id={historyId} hidden={!open} className="space-y-2">
        {open && <>
          <h4 className="font-semibold">Workflow attempts</h4>
          <PageResults<WorkflowRun> key={page} path={path} page={page} onPage={setPage} itemName="workflow attempts">
            {runs => (
              <ul className="divide-y rounded border border-slate-200 bg-slate-50">
                {runs.map(run => <Attempt key={run.id} run={run} path={`${path}/${encodeURIComponent(run.id)}/jobs`} />)}
              </ul>
            )}
          </PageResults>
        </>}
      </section>
    </div>
  );
}
