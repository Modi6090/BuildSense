export type HealthResponse = {
  status: "ok";
  service: "api" | "ai-engine";
};

export type {
  AnalyticsFilter, AnalyticsOverview, AnalyticsRepository, DailyExecutionStats, ExecutionStats,
  FailureInsight, FailurePattern, RepositoryHealth,
} from "./analytics.ts";
