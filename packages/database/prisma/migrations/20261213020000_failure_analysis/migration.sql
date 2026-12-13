BEGIN;

CREATE UNIQUE INDEX "workflow_job_analysis_scope"
  ON "workflow_jobs" ("organization_id", "repository_id", "run_id", "id");
CREATE INDEX "workflow_jobs_analysis_candidates"
  ON "workflow_jobs" ("conclusion", "log_status", "collected_at");

CREATE TABLE "failure_analyses" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "repository_id" UUID NOT NULL,
  "run_id" UUID NOT NULL,
  "job_id" UUID NOT NULL,
  "input_digest" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "lease" UUID,
  "category" TEXT,
  "confidence" DOUBLE PRECISION,
  "error_code" TEXT,
  "result" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "failure_analyses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "failure_analysis_job_fk" FOREIGN KEY ("organization_id", "repository_id", "run_id", "job_id")
    REFERENCES "workflow_jobs" ("organization_id", "repository_id", "run_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "failure_analysis_identity" ON "failure_analyses"
  ("organization_id", "repository_id", "run_id", "job_id", "version", "input_digest");
CREATE INDEX "failure_analysis_due" ON "failure_analyses" ("status", "available_at");

COMMIT;
