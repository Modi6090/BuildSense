ALTER TABLE "workflow_runs"
  ADD COLUMN "workflow_name" TEXT,
  ADD COLUMN "branch" TEXT,
  ADD COLUMN "url" TEXT,
  ADD COLUMN "github_created_at" TIMESTAMP(3),
  ADD COLUMN "github_updated_at" TIMESTAMP(3);
