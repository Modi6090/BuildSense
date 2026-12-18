"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { AnalyticsOverview, AnalyticsRepository, DailyExecutionStats, RepositoryHealth } from "../../../packages/shared/src/analytics";

type Filters = { from: string; to: string; repositoryId: string };
const initialFilters: Filters = { from: "", to: "", repositoryId: "" };
const count = new Intl.NumberFormat("en");
const signed = new Intl.NumberFormat("en", { signDisplay: "exceptZero", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const dayLabel = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-5";
const control = "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const action = "self-end rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700";

function rate(value: number | null) {
  return value === null ? "—" : percent.format(value);
}

function duration(value: number | null) {
  if (value === null) return "—";
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor(value % 3600 / 60);
  const seconds = value % 60;
  if (hours) return `${hours}h ${minutes}m`;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function dateLabel(date: string) {
  return dayLabel.format(new Date(date + "T00:00:00Z"));
}

function durationChange(seconds: number) {
  const sign = seconds === 0 ? "" : seconds < 0 ? "−" : "+";
  return sign + duration(Math.abs(seconds));
}

function ExecutionChart({ daily, failuresOnly = false }: { daily: DailyExecutionStats[]; failuresOnly?: boolean }) {
  const max = Math.max(1, ...daily.map(day => day.failed + (failuresOnly ? 0 : day.succeeded)));
  return (
    <section className={panel}>
      <h3 className="text-base font-semibold text-slate-900">{failuresOnly ? "Failure trend" : "Pipeline outcomes"}</h3>
      <div aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {!failuresOnly && <span><span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-teal-600" />Succeeded</span>}
        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-rose-600" />Failed</span>
      </div>
      <div aria-hidden="true" className="mt-5 flex gap-2">
        <div className="flex flex-col justify-between pb-6 text-right text-xs tabular-nums text-slate-500"><span>{count.format(max)}</span><span>0</span></div>
        <div className="min-w-0 flex-1">
          <div className="flex h-32 gap-px border-y border-slate-200 bg-slate-50/80">
            {daily.map(day => (
              <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col justify-end"
                title={`${dateLabel(day.date)} · ${day.failed} failed${failuresOnly ? "" : ` · ${day.succeeded} succeeded`}`}>
                <div className="bg-rose-600" style={{ height: `${day.failed / max * 100}%` }} />
                {!failuresOnly && <div className="bg-teal-600" style={{ height: `${day.succeeded / max * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-slate-500">
            <span>{daily[0] && dateLabel(daily[0].date)}</span>
            {daily.length > 1 && <span>{dateLabel(daily[daily.length - 1].date)}</span>}
          </div>
        </div>
      </div>
      <details className="mt-3 text-xs text-slate-600">
        <summary className="cursor-pointer">Daily values</summary>
        <div className="mt-2 max-h-44 overflow-y-auto">
          <table className="w-full text-left tabular-nums">
            <thead><tr><th scope="col">UTC date</th>{!failuresOnly && <th scope="col">Succeeded</th>}<th scope="col">Failed</th></tr></thead>
            <tbody>{daily.map(day => <tr key={day.date}>
              <td>{day.date}</td>{!failuresOnly && <td>{day.succeeded}</td>}<td>{day.failed}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function HealthPanel({ health }: { health: RepositoryHealth[] }) {
  return (
    <section className={panel}>
      <h3 className="text-base font-semibold text-slate-900">Repository health</h3>
      <p className="mt-1 text-xs text-slate-600">Observed outcomes, recent failures, repeat rate and workflow reliability.</p>
      {health.length === 0 && <p className="mt-4 text-sm text-slate-600">Connect a repository to see its health score.</p>}
      <ul className="mt-2 divide-y divide-slate-100">
        {health.map(repository => (
          <li key={repository.id} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 break-words text-sm font-medium">{repository.name}</div>
              <div className="shrink-0 text-sm font-semibold tabular-nums">
                {repository.score === null ? "Insufficient data" : `${repository.score} / 100`}
              </div>
            </div>
            {repository.score !== null && <meter className="mt-2 block h-2 w-full accent-teal-600" min={0} max={100}
              value={repository.score} aria-label={repository.name + " health score"} />}
            <p className="mt-2 text-xs text-slate-600">
              Success {rate(repository.successRate)} · Recent failures {rate(repository.recentFailureRate)} · Repeat rate {rate(repository.recurrenceRate)} · Workflow reliability {rate(repository.workflowReliability)}
            </p>
            {repository.failed > 0 && <p className="mt-1 text-xs text-slate-500">
              {repository.analyzedFailedAttempts} of {repository.failed} failed attempts analyzed
            </p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function DashboardResults({ data }: { data: AnalyticsOverview }) {
  const { totals, comparison } = data;
  const previousTotals = comparison?.totals.attempts ? comparison.totals : undefined;
  const titles = new Map(data.repositories.map(repository => [repository.id, repository.name]));
  const metrics = [
    { key: "attempts", title: "Pipeline attempts", format: (value: number | null) => count.format(value ?? 0), delta: signed.format, detail: `${count.format(totals.completed)} completed` },
    { key: "successRate", title: "Success rate", format: rate, delta: (value: number) => `${signed.format(value * 100)} pp`, detail: `${count.format(totals.succeeded)} succeeded` },
    { key: "failed", title: "Failed attempts", format: (value: number | null) => count.format(value ?? 0), delta: signed.format, detail: `${count.format(totals.otherCompleted)} other completions` },
    { key: "averageDurationSeconds", title: "Average duration", format: duration, delta: durationChange, detail: `P95 ${duration(totals.p95DurationSeconds)} · ${count.format(totals.durationSamples)} samples` },
  ] as const;
  return (
    <>
      {totals.attempts === 0 && <p role="status" className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
        No workflow attempts in this date range.
      </p>}
      {comparison && <div className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
        <p>Previous period (UTC) · <time>{comparison.filter.from}</time> to <time>{comparison.filter.to}</time></p>
        {!previousTotals && <p className="mt-1">No workflow attempts in the previous period.</p>}
      </div>}
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(metric => {
          const current = totals[metric.key];
          const previous = previousTotals?.[metric.key];
          const change = totals.attempts && current !== null && previous != null ? metric.delta(current - previous) : null;
          return <div key={metric.key} className={panel}>
            <dt className="text-sm font-medium text-slate-600">{metric.title}</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{metric.format(current)}</dd>
            <dd className="mt-1 text-xs text-slate-500">{metric.detail}</dd>
            {previous !== undefined && <dd className="mt-2 text-xs text-slate-600">
              Previous {metric.format(previous)}{change !== null && <span className="font-medium text-slate-900"> · {change}</span>}
            </dd>}
          </div>;
        })}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <ExecutionChart daily={data.daily} />
        <ExecutionChart daily={data.daily} failuresOnly />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <HealthPanel health={data.health} />
        <section className={panel}>
          <h3 className="font-semibold">Failure categories</h3>
          <p className="mt-1 text-xs text-slate-600">Failed attempts with retained analysis. An attempt can appear in several categories.</p>
          {data.categories.length === 0 && <p className="mt-4 text-sm text-slate-600">No analyzed failures in this range.</p>}
          <ul className="mt-2 divide-y divide-slate-100">
            {data.categories.map(item => <li key={item.category} className="flex justify-between gap-3 py-2.5 text-sm">
              <span className="capitalize">{item.category}</span><span className="font-medium tabular-nums">{count.format(item.failedAttempts)}</span>
            </li>)}
          </ul>
        </section>
      </div>
      <section className={panel}>
        <h3 className="font-semibold">Recurring failures</h3>
        {data.recurring.length === 0 ? <p className="mt-3 text-sm text-slate-600">No matching causes or error codes across two or more analyzed attempts.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr><th scope="col" className="p-3">Repository and pattern</th><th scope="col" className="p-3">Attempts</th><th scope="col" className="p-3">Preventive action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recurring.map(pattern => <tr key={JSON.stringify([pattern.repositoryId, pattern.category, pattern.kind, pattern.signature])}>
                  <td className="w-2/5 break-words p-3 align-top [overflow-wrap:anywhere]">
                    <a className="font-medium underline focus-visible:outline focus-visible:outline-2" href={"/investigation?" + new URLSearchParams({
                      repositoryId: pattern.repositoryId, from: data.filter.from, to: data.filter.to,
                      category: pattern.category, kind: pattern.kind, signature: pattern.signature,
                      returnRepositoryId: data.filter.repositoryId ?? "", compare: data.comparison ? "previous" : "",
                    })}>{pattern.signature}</a>
                    <div className="mt-1 text-xs text-slate-600">{titles.get(pattern.repositoryId)} · {pattern.category} · {pattern.kind.replace("_", " ")}</div>
                  </td>
                  <td className="p-3 align-top tabular-nums">{count.format(pattern.failedAttempts)}</td>
                  <td className="p-3 align-top text-slate-700">{pattern.preventiveAction}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className={panel}>
        <h3 className="font-semibold">AI insights</h3>
        <p className="mt-1 text-xs text-slate-600">Recent diagnoses from retained failure analyses. Verify each recommendation against the affected workflow.</p>
        {data.insights.length === 0 && <p className="mt-4 text-sm text-slate-600">No retained diagnoses in this range.</p>}
        <ul className="mt-2 divide-y divide-slate-100">
          {data.insights.map(insight => <li key={insight.runId} className="break-words py-3 [overflow-wrap:anywhere]">
            <div className="text-xs font-medium text-slate-600">{titles.get(insight.repositoryId)} · {insight.category}</div>
            <p className="mt-1 text-sm font-medium">{insight.rootCause}</p>
            {insight.recommendation && <p className="mt-1 text-sm text-slate-700">{insight.recommendation}</p>}
          </li>)}
        </ul>
      </section>
    </>
  );
}

export function AnalyticsDashboard({ initialSearch = "" }: { initialSearch?: string }) {
  const params = new URLSearchParams(initialSearch);
  const [filters, setFilters] = useState<Filters>({
    ...initialFilters, from: params.get("from") ?? "", to: params.get("to") ?? "", repositoryId: params.get("repositoryId") ?? "",
  });
  const [compare, setCompare] = useState(params.get("compare") === "previous");
  const [query, setQuery] = useState({ search: initialSearch, revision: 0 });
  const [repositories, setRepositories] = useState<AnalyticsRepository[]>([]);
  const [data, setData] = useState<AnalyticsOverview>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/analytics/overview" + query.search, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) {
          const message = response.status === 400 ? "Choose an available UTC date range of up to 90 days." :
            response.status === 403 ? "You need organization administrator access to view analytics." :
            response.status === 404 ? "This repository is no longer available. Choose another repository." :
            "Analytics could not be loaded. Try again.";
          if (!controller.signal.aborted) setError(message);
          return;
        }
        const result: AnalyticsOverview = await response.json();
        if (controller.signal.aborted) return;
        setData(result);
        setRepositories(result.repositories);
        if (!query.search) setFilters({ from: result.filter.from, to: result.filter.to, repositoryId: "" });
      } catch {
        if (!controller.signal.aborted) setError("Analytics could not be loaded. Try again.");
      }
    }
    void load();
    return () => controller.abort();
  }, [query]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({ from: filters.from, to: filters.to });
    if (filters.repositoryId) params.set("repositoryId", filters.repositoryId);
    if (compare) params.set("compare", "previous");
    setData(undefined);
    setError("");
    setQuery({ search: "?" + params, revision: query.revision + 1 });
  }

  return (
    <section aria-labelledby="analytics-heading" className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="analytics-heading" className="text-2xl font-semibold tracking-tight">Pipeline analytics</h2>
        <form onSubmit={applyFilters} className="flex max-w-full flex-wrap gap-2">
          <label className="grid min-w-0 max-w-full gap-1 text-xs font-medium text-slate-700">
            Repository
            <select value={filters.repositoryId} onChange={event => setFilters({ ...filters, repositoryId: event.target.value })} className={control}>
              <option value="">All repositories</option>
              {repositories.map(repository => <option key={repository.id} value={repository.id}>{repository.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-700">
            From (UTC)
            <input type="date" required value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} className={control} />
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-700">
            To (UTC)
            <input type="date" required value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} className={control} />
          </label>
          <label className="flex items-center gap-2 self-end px-2 py-2.5 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={compare} onChange={event => setCompare(event.target.checked)} className="accent-slate-900" />
            Compare with previous period
          </label>
          <button className={action}>Apply filters</button>
        </form>
      </div>
      {error && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <p role="alert">{error}</p>
        <button className="font-semibold underline" onClick={() => {
          setError("");
          setQuery({ ...query, revision: query.revision + 1 });
        }}>Retry</button>
      </div>}
      {!data && !error && <p role="status" className="text-sm text-slate-600">Loading analytics…</p>}
      {data && <DashboardResults data={data} />}
    </section>
  );
}
