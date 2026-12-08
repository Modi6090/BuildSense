BEGIN;

-- CreateTable
CREATE TABLE "github_accounts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "github_user_id" BIGINT NOT NULL,
    "login" TEXT NOT NULL,
    "encrypted_access_token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "github_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repositories" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "github_account_id" UUID NOT NULL,
    "github_repository_id" BIGINT NOT NULL,
    "owner" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_private" BOOLEAN NOT NULL,
    "disconnected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "repositories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "repository_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "action" TEXT,
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispatched_at" TIMESTAMP(3),

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_runs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "repository_id" UUID NOT NULL,
    "github_run_id" BIGINT NOT NULL,
    "run_attempt" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "conclusion" TEXT,
    "head_sha" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "github_accounts_organization_id_id_key" ON "github_accounts"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "github_accounts_organization_id_github_user_id_key" ON "github_accounts"("organization_id", "github_user_id");

-- CreateIndex
CREATE INDEX "repositories_organization_id_github_account_id_idx" ON "repositories"("organization_id", "github_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "repositories_organization_id_id_key" ON "repositories"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "repositories_organization_id_github_repository_id_key" ON "repositories"("organization_id", "github_repository_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_delivery_id_key" ON "webhook_events"("delivery_id");

-- CreateIndex
CREATE INDEX "webhook_events_organization_id_repository_id_received_at_idx" ON "webhook_events"("organization_id", "repository_id", "received_at");

-- CreateIndex
CREATE INDEX "webhook_events_dispatched_at_received_at_idx" ON "webhook_events"("dispatched_at", "received_at");

-- CreateIndex
CREATE INDEX "workflow_runs_organization_id_repository_id_created_at_idx" ON "workflow_runs"("organization_id", "repository_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_runs_organization_id_repository_id_github_run_id_r_key" ON "workflow_runs"("organization_id", "repository_id", "github_run_id", "run_attempt");

-- AddForeignKey
ALTER TABLE "github_accounts" ADD CONSTRAINT "github_accounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repositories" ADD CONSTRAINT "repositories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repositories" ADD CONSTRAINT "repositories_organization_id_github_account_id_fkey" FOREIGN KEY ("organization_id", "github_account_id") REFERENCES "github_accounts"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_organization_id_repository_id_fkey" FOREIGN KEY ("organization_id", "repository_id") REFERENCES "repositories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_organization_id_repository_id_fkey" FOREIGN KEY ("organization_id", "repository_id") REFERENCES "repositories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;

