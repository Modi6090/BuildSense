-- AlterTable
ALTER TABLE "repositories" ADD COLUMN     "discover_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "discovery_error" TEXT,
ADD COLUMN     "discovery_page" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "workflow_runs" ADD COLUMN     "github_workflow_id" BIGINT,
ADD COLUMN     "jobs_page" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "monitor_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "monitor_error" TEXT,
ADD COLUMN     "started_at" TIMESTAMP(3),
ADD COLUMN     "trigger" TEXT;

-- CreateTable
CREATE TABLE "workflow_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "repository_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "github_job_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "conclusion" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "url" TEXT NOT NULL,
    "log_status" TEXT NOT NULL DEFAULT 'waiting',
    "collect_at" TIMESTAMP(3),
    "log_error" TEXT,
    "collected_at" TIMESTAMP(3),
    "log_bytes" INTEGER,
    "truncated" BOOLEAN,
    "digest" TEXT,
    "encrypted_log" BYTEA,

    CONSTRAINT "workflow_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workflow_jobs_collect_at_idx" ON "workflow_jobs"("collect_at");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_job_identity" ON "workflow_jobs"("organization_id", "repository_id", "run_id", "github_job_id");

-- CreateIndex
CREATE INDEX "repositories_discover_at_idx" ON "repositories"("discover_at");

-- CreateIndex
CREATE INDEX "workflow_runs_monitor_at_idx" ON "workflow_runs"("monitor_at");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_runs_organization_id_repository_id_id_key" ON "workflow_runs"("organization_id", "repository_id", "id");

-- AddForeignKey
ALTER TABLE "workflow_jobs" ADD CONSTRAINT "workflow_jobs_organization_id_repository_id_run_id_fkey" FOREIGN KEY ("organization_id", "repository_id", "run_id") REFERENCES "workflow_runs"("organization_id", "repository_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

