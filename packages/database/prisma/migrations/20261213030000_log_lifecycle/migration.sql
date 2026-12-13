ALTER TABLE "workflow_jobs"
  ADD COLUMN "log_key_id" TEXT,
  ADD COLUMN "analysis_purged_at" TIMESTAMP(3);

CREATE INDEX "workflow_jobs_log_expiry" ON "workflow_jobs" ("log_status", "collected_at");
CREATE INDEX "workflow_jobs_log_rotation" ON "workflow_jobs" ("log_status", "log_key_id", "id");
CREATE INDEX "failure_analysis_expiry" ON "failure_analyses" ("completed_at");
