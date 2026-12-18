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

export type RecurringFailureSelection = Pick<FailurePattern, "category" | "kind" | "signature">;

export type InvestigationEvidence = { line: number; text: string; step: string | null };
export type InvestigationFix = {
  recommendation: string;
  rationale?: string | null;
  location?: string | null;
  example?: string | null;
  risk?: string | null;
  verification?: string | null;
};

export type InvestigationJob = {
  id: string;
  name: string;
  logStatus: string;
  truncated: boolean | null;
  analysis: {
    id: string;
    version: number;
    completedAt: string | null;
    confidence: number | null;
    rootCause: string | null;
    explanation: string | null;
    fixes: InvestigationFix[] | null;
    evidence: InvestigationEvidence[] | null;
    relatedErrors: InvestigationEvidence[] | null;
  };
};

export type InvestigationAttempt = {
  id: string;
  githubRunId: string;
  runAttempt: number;
  workflowName: string | null;
  branch: string | null;
  status: string;
  conclusion: string | null;
  occurredAt: string;
  jobs: InvestigationJob[];
};

export type RecurringFailureInvestigation = {
  filter: AnalyticsFilter;
  repository: AnalyticsRepository;
  pattern: RecurringFailureSelection;
  total: number;
  firstOccurredAt: string | null;
  lastOccurredAt: string | null;
  page: number;
  perPage: number;
  nextPage: number | null;
  items: InvestigationAttempt[];
};
