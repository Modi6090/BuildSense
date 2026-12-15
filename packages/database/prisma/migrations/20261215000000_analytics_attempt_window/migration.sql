-- PostgreSQL expression index used by the Phase 5 attempt window.
CREATE INDEX CONCURRENTLY "workflow_runs_analytics_window"
  ON "workflow_runs" ("organization_id", (COALESCE("started_at", "github_created_at", "created_at")), "repository_id");
