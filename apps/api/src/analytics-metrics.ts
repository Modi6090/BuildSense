import type { AnalyticsFilter, AnalyticsRepository, ExecutionStats, FailurePattern, RepositoryHealth } from "@devopsai/shared";
import { uuid } from "./gateway-organization.ts";

const dayMs = 86_400_000;

export type AnalyticsWindow = AnalyticsFilter & { end: string; recentFrom: string };

function dateText(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function calendarDay(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return;
  const valueMs = Date.parse(value);
  if (Number.isFinite(valueMs) && dateText(valueMs) === value) return valueMs;
}

export function analyticsWindow(query: Record<string, unknown>, now = new Date()): AnalyticsWindow | undefined {
  if (Object.keys(query).some(key => !["from", "to", "repositoryId"].includes(key))) return;
  const repositoryId = query.repositoryId;
  if (repositoryId !== undefined && (typeof repositoryId !== "string" || !uuid.test(repositoryId))) return;
  const today = Date.parse(dateText(now.getTime()));
  const useDefault = query.from === undefined && query.to === undefined;
  const from = useDefault ? today - 29 * dayMs : calendarDay(query.from);
  const to = useDefault ? today : calendarDay(query.to);
  if (from === undefined || to === undefined || to < from || to - from >= 90 * dayMs || to > today) return;
  return {
    from: dateText(from), to: dateText(to), end: dateText(to + dayMs),
    recentFrom: dateText(Math.max(from, to - 6 * dayMs)), repositoryId: repositoryId?.toLowerCase() ?? null,
  };
}

export function datesInWindow(window: AnalyticsWindow) {
  return Array.from({ length: (Date.parse(window.end) - Date.parse(window.from)) / dayMs },
    (_, index) => dateText(Date.parse(window.from) + index * dayMs));
}

export function previousAnalyticsWindow(window: AnalyticsWindow): AnalyticsWindow | undefined {
  const end = Date.parse(window.from);
  const from = end - (Date.parse(window.end) - end);
  if (from < Date.parse("0001-01-01")) return;
  return {
    from: dateText(from), to: dateText(end - dayMs), end: window.from,
    recentFrom: dateText(Math.max(from, end - 7 * dayMs)), repositoryId: window.repositoryId,
  };
}

export type RepositoryStats = {
  repositoryId: string;
  completed: number;
  succeeded: number;
  failed: number;
  recentSucceeded: number;
  recentFailed: number;
  workflowReliability: number | null;
};

export type AnalysisCoverage = {
  repositoryId: string;
  analyzedFailedAttempts: number;
  recurringFailedAttempts: number;
};

function ratio(numerator: number, denominator: number) {
  return denominator === 0 ? null : numerator / denominator;
}

type ExecutionCounts = Omit<ExecutionStats, "successRate" | "otherCompleted">;

export function executionStats(counts: ExecutionCounts): ExecutionStats {
  return {
    ...counts,
    otherCompleted: counts.completed - counts.succeeded - counts.failed,
    successRate: ratio(counts.succeeded, counts.succeeded + counts.failed),
  };
}

export function repositoryHealth(repository: AnalyticsRepository, stats?: RepositoryStats, coverage?: AnalysisCoverage): RepositoryHealth {
  const { completed = 0, succeeded = 0, failed = 0, recentSucceeded = 0, recentFailed = 0, workflowReliability = null } = stats ?? {};
  const { analyzedFailedAttempts = 0, recurringFailedAttempts = 0 } = coverage ?? {};
  const successRate = ratio(succeeded, succeeded + failed);
  const recentFailureRate = ratio(recentFailed, recentSucceeded + recentFailed);
  const recurrenceRate = failed === 0 && succeeded > 0 ? 0 : ratio(recurringFailedAttempts, analyzedFailedAttempts);
  const components = [
    { weight: 45, value: successRate },
    { weight: 25, value: recentFailureRate === null ? null : 1 - recentFailureRate },
    { weight: 20, value: recurrenceRate === null ? null : 1 - recurrenceRate },
    { weight: 10, value: workflowReliability },
  ];
  const weight = components.reduce((sum, item) => sum + (item.value === null ? 0 : item.weight), 0);
  const points = components.reduce((sum, item) => sum + item.weight * (item.value ?? 0), 0);
  return {
    ...repository,
    score: successRate === null ? null : Math.round(100 * points / weight),
    completed, failed, analyzedFailedAttempts, recurringFailedAttempts,
    successRate, recentFailureRate, recurrenceRate, workflowReliability,
  };
}

const actions: Record<string, string> = {
  dependency: "Verify the lockfile in clean CI installs and validate dependency updates before merging.",
  build: "Run the failing build command in a pre-merge check with the same toolchain as CI.",
  compilation: "Run the compiler as a required pre-merge check and pin its version.",
  test: "Add a regression test for the confirmed cause and check the same case before merging.",
  configuration: "Validate the workflow and application configuration before running expensive jobs.",
  environment: "Add a startup check for required environment settings and pin the runner toolchain.",
  network: "Review dependency availability and add bounded retries for transient network operations.",
  container: "Check image pinning and validate the container build before deployment.",
  deployment: "Run a deployment rehearsal and verify readiness checks and rollback behavior.",
  permission: "Verify required permissions with a least-privilege preflight check.",
  resources: "Measure peak usage in CI and set resource limits or split the affected job.",
};

export function withPreventiveAction(pattern: Omit<FailurePattern, "preventiveAction">): FailurePattern {
  return {
    ...pattern,
    preventiveAction: Object.hasOwn(actions, pattern.category) ? actions[pattern.category] :
      "Review the affected attempts together and add a targeted check once the common cause is confirmed.",
  };
}

export function investigationFilters(query: Record<string, unknown>) {
  const { category, kind, signature, page = "1", perPage = "10", ...dates } = query;
  const window = analyticsWindow(dates);
  if (!window?.repositoryId || typeof category !== "string" ||
      (category !== "unknown" && !Object.hasOwn(actions, category)) ||
      (kind !== "root_cause" && kind !== "error_code") ||
      typeof signature !== "string" || !signature.trim() || [...signature].length > 700 ||
      signature.includes("\0") ||
      typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page) ||
      typeof perPage !== "string" || !/^(?:[1-9]\d?|100)$/.test(perPage)) return;
  const pattern = { category, kind, signature: signature.trim() } satisfies import("@devopsai/shared").RecurringFailureSelection;
  return { window, pattern, page: Number(page), perPage: Number(perPage) };
}
