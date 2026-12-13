ALTER TABLE "organizations" ADD COLUMN "clerk_organization_id" TEXT;
CREATE UNIQUE INDEX "organizations_clerk_organization_id_key" ON "organizations"("clerk_organization_id");
