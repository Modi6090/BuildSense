# Issue log

- The workspace's read-only `.git` directory contains no Git metadata.
- Docker daemon socket access was denied. Compose configuration can be validated without the daemon.
- Registry DNS and missing cache entries prevent a complete dependency install and lockfile generation.
- The sandbox denies local socket binds. The API route test uses in-memory HTTP streams, while Compose and CI cover actual service startup.
- Python compilation passed, but FastAPI tests require unavailable Python dependencies.

## Startup follow-up

- The npm lockfile is now present and passes an offline install dry run. Workspace type checking, Prisma validation, and Prisma client generation also pass.
- Run the dashboard production build with the dashboard development server stopped. Both commands write to `apps/dashboard/.next`, and a concurrent run caused missing generated types and a failed build.
