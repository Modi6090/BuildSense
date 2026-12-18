"use client";

import { useEffect, useState } from "react";
import type { InvestigationJob, RecurringFailureInvestigation } from "../../../packages/shared/src/analytics";

const panel = "min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const button = "rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100";
const date = (value: string | null) => value ? new Date(value).toISOString().slice(0, 19).replace("T", " ") + " UTC" : "Unavailable";

function Job({ job }: { job: InvestigationJob }) {
  const { analysis } = job;
  const evidence = [...(analysis.evidence ?? []), ...(analysis.relatedErrors ?? [])];
  return (
    <section className="space-y-2 rounded-lg border border-slate-200 p-3 [overflow-wrap:anywhere]">
      <h4 className="font-semibold">{job.name}</h4>
      <p className="text-xs text-slate-600">Logs: {job.logStatus.replaceAll("_", " ")}{job.truncated && " · excerpt truncated"} · Analysis v{analysis.version}
        {analysis.confidence !== null && ` · AI confidence ${Math.round(analysis.confidence * 100)}%`}</p>
      <p className="font-medium">{analysis.rootCause ?? "Diagnosis unavailable"}</p>
      {analysis.explanation && <p className="whitespace-pre-wrap text-sm">{analysis.explanation}</p>}
      {analysis.fixes?.length ? <div className="space-y-2">
        <h5 className="text-sm font-semibold">AI-suggested remediation</h5>
        <ul className="space-y-3 text-sm">{analysis.fixes.map((fix, index) => (
          <li key={index} className="rounded bg-slate-50 p-3">
            <p className="font-medium">{fix.recommendation}</p>
            {fix.rationale && <p>{fix.rationale}</p>}
            {fix.location && <p>Location: {fix.location}</p>}
            {fix.example && <pre className="mt-2 whitespace-pre-wrap break-words rounded bg-white p-2">{fix.example}</pre>}
            {fix.risk && <p>Risk: {fix.risk}</p>}
            {fix.verification && <p>Verification: {fix.verification}</p>}
          </li>
        ))}</ul>
      </div> : <p className="text-sm text-slate-600">No retained remediation.</p>}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">Retained evidence ({evidence.length} lines)</summary>
        {evidence.length ? <ul className="mt-2 space-y-2">{evidence.map((line, index) => (
          <li key={index}><span className="text-xs text-slate-600">Line {line.line}{line.step && ` · ${line.step}`}</span>
            <pre className="whitespace-pre-wrap break-words rounded bg-slate-100 p-2">{line.text}</pre></li>
        ))}</ul> : <p className="mt-2 text-slate-600">No retained evidence lines.</p>}
      </details>
    </section>
  );
}

export function FailureInvestigation({ search, back }: { search: string; back: string }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<RecurringFailureInvestigation>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(search);
    params.set("page", String(page));
    fetch("/api/analytics/recurring-failures/attempts?" + params, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 404 ? "This repository is no longer available." :
          response.status === 403 || response.status === 401 ? "Organization administrator access is required." :
          response.status === 400 ? "The investigation filters are invalid." : "Investigation could not be loaded.");
        const data: RecurringFailureInvestigation = await response.json().catch(() => { throw new Error("Investigation could not be loaded."); });
        if (!controller.signal.aborted) setResult(data);
      }).catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Investigation could not be loaded.");
      });
    return () => controller.abort();
  }, [search, page, revision]);

  function load(next: number) {
    setResult(undefined);
    setError("");
    setPage(next);
    setRevision(value => value + 1);
  }

  return (
    <section aria-labelledby="investigation-title" className="space-y-4">
      <a href={back} className="text-sm font-semibold underline">← Back to analytics</a>
      <h2 id="investigation-title" className="text-2xl font-semibold">Recurring failure investigation</h2>
      {error && <div role="alert" className="rounded bg-rose-50 p-3 text-rose-800">{error} <button className={button} onClick={() => load(page)}>Retry</button></div>}
      {!error && !result && <p role="status">Loading investigation…</p>}
      {result && <>
        <section className={panel}>
          <h3 className="break-words text-lg font-semibold [overflow-wrap:anywhere]">{result.pattern.signature}</h3>
          <p className="break-words text-sm text-slate-600">{result.repository.name} · {result.pattern.category} · {result.pattern.kind.replace("_", " ")}</p>
          <p className="text-sm text-slate-600">{result.filter.from} to {result.filter.to} (UTC)</p>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div><dt className="text-sm text-slate-600">Affected attempts</dt><dd className="text-xl font-semibold">{result.total}</dd></div>
            <div><dt className="text-sm text-slate-600">First occurrence</dt><dd>{date(result.firstOccurredAt)}</dd></div>
            <div><dt className="text-sm text-slate-600">Latest occurrence</dt><dd>{date(result.lastOccurredAt)}</dd></div>
          </dl>
        </section>
        {result.total === 0 && <p role="status">This signature no longer occurs across two retained failed attempts in the selected range.</p>}
        {result.total > 0 && !result.items.length && <p role="status">No attempts on this page.</p>}
        {result.items.length > 0 && <>
          <h3 className="text-lg font-semibold">Compare affected attempts</h3>
          <p className="text-sm text-slate-600">Review the retained diagnoses, recommendations, and evidence for each matching job. AI explanations and remediation are advisory.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            {result.items.map(attempt => (
              <article key={attempt.id} className={panel}>
                <h4 className="break-words font-semibold">{attempt.workflowName || `Run ${attempt.githubRunId}`} · Attempt {attempt.runAttempt}</h4>
                <p className="break-words text-sm text-slate-600">{attempt.status} · {attempt.conclusion} · {attempt.branch || "Branch unavailable"} · {date(attempt.occurredAt)}</p>
                <a className="text-sm font-medium underline" href={`https://github.com/${result.repository.name.split("/").map(encodeURIComponent).join("/")}/actions/runs/${encodeURIComponent(attempt.githubRunId)}/attempts/${attempt.runAttempt}`} rel="noreferrer">View GitHub workflow attempt</a>
                {attempt.jobs.map(job => <Job key={job.id} job={job} />)}
              </article>
            ))}
          </div>
        </>}
        <div className="flex flex-wrap items-center gap-2">
          {page > 1 && <button className={button} onClick={() => load(page - 1)}>Previous page</button>}
          {result.nextPage && <button className={button} onClick={() => load(result.nextPage!)}>Next page</button>}
          <button className={button} onClick={() => load(page)}>Refresh investigation</button>
        </div>
      </>}
    </section>
  );
}
