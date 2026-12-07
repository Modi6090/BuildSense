# Database

PostgreSQL is the durable store and Prisma owns schema changes. Phase 1 defines the organization table with a UUID primary key, unique slug, name and creation timestamp. The Prisma client assigns UUIDs. Apply the baseline with `pnpm --filter @devopsai/database exec prisma migrate deploy` after setting `DATABASE_URL`.

Phase 2 will add users, workspaces and memberships with explicit organization ownership and authorization tests.

## Local connection

Compose initializes the `devopsai` database and user from the `postgres` service. The password comes from root `.env` via `POSTGRES_PASSWORD`. For an existing volume, the URL must use the password already set in PostgreSQL.

Use `localhost:5432` with the host override and `postgres:5432` from a container on the Compose network. Both use `postgresql://devopsai:<encoded-password>@<host>:5432/devopsai`. Put the host URL in `packages/database/.env` using the package example. Inject the container URL through the environment of the service that needs it.
