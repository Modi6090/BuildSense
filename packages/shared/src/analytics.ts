export type AnalyticsFilter = {
  from: string;
  to: string;
  repositoryId: string | null;
};

export type ExecutionStats = {
  attempts: number;
  completed: number;
  succeeded: number;
  failed: number;
  otherCompleted: number;
  successRate: number | null;
  durationSamples: number;
  averageDurationSeconds: number | null;
  p95DurationSeconds: number | null;
};

export type DailyExecutionStats = Pick<ExecutionStats, "attempts" | "succeeded" | "failed" | "successRate"> & {
  date: string;
};

export type AnalyticsRepository = { id: string; name: string };

export type RepositoryHealth = AnalyticsRepository & {
  score: number | null;
  completed: number;
  failed: number;
  analyzedFailedAttempts: number;
  recurringFailedAttempts: number;
  successRate: number | null;
  recentFailureRate: number | null;
  recurrenceRate: number | null;
  workflowReliability: number | null;
};

export type FailurePattern = {
  repositoryId: string;
  category: string;
  kind: "root_cause" | "error_code";
  signature: string;
  failedAttempts: number;
  preventiveAction: string;
};

export type FailureInsight = {
  repositoryId: string;
  runId: string;
  category: string;
  rootCause: string;
  recommendation: string | null;
};

export type AnalyticsOverview = {
  filter: AnalyticsFilter;
  repositories: AnalyticsRepository[];
  totals: ExecutionStats;
  comparison?: { filter: AnalyticsFilter; totals: ExecutionStats };
  daily: DailyExecutionStats[];
  health: RepositoryHealth[];
  categories: { category: string; failedAttempts: number }[];
  recurring: FailurePattern[];
  insights: FailureInsight[];
};
