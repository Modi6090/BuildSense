# Database

PostgreSQL is the durable store and Prisma owns schema changes. Phase 1 defines the organization table with a UUID primary key, unique slug, name and creation timestamp. The Prisma client assigns UUIDs. Apply the baseline with `npm exec -w @devopsai/database -- prisma migrate deploy` after setting `DATABASE_URL`.

Phase 2 will add users, workspaces and memberships with explicit organization ownership and authorization tests.
