BEGIN;

ALTER TABLE "github_accounts"
    ADD COLUMN "token_type" TEXT,
    ADD COLUMN "token_scope" TEXT,
    ADD COLUMN "token_expires_at" TIMESTAMP(3);

CREATE TABLE "github_oauth_states" (
    "state_digest" CHAR(64) NOT NULL,
    "browser_digest" CHAR(64) NOT NULL,
    "organization_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "github_oauth_states_pkey" PRIMARY KEY ("state_digest"),
    CONSTRAINT "github_oauth_states_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "github_oauth_states_expires_at_idx" ON "github_oauth_states"("expires_at");
CREATE INDEX "github_oauth_states_organization_id_idx" ON "github_oauth_states"("organization_id");

COMMIT;
