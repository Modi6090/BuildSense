ALTER TABLE "repositories"
  ADD COLUMN "github_hook_id" BIGINT,
  ADD COLUMN "hook_error" TEXT,
  ADD COLUMN "hook_origin" TEXT,
  ADD COLUMN "hook_key_version" TEXT,
  ADD COLUMN "hook_lease" TIMESTAMP(3),
  ADD COLUMN "hook_verified_at" TIMESTAMP(3);
