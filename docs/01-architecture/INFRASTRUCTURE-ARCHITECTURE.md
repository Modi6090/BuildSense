# Infrastructure architecture

[Compose](../../compose.yaml) configures PostgreSQL and Redis with named volumes. The `app` profile adds dashboard, API, worker, and AI engine. The full stack publishes dashboard and API on loopback, while the [host override](../../infrastructure/docker/host.compose.yaml) adds loopback ports for PostgreSQL and Redis.

The [Node Dockerfile](../../infrastructure/docker/node.Dockerfile) shares frozen dependency installation between dashboard and Node services, builds the dashboard, and generates Prisma Client in the service image. The [Python Dockerfile](../../infrastructure/docker/ai.Dockerfile) uses pinned runtime requirements. Both app images run as non-root users.

GitHub Actions defines checkout verification, service startup and migration smoke checks. A GitHub workflow definition establishes what CI is configured to run. Actual remote run results are **UNKNOWN**. See the [deployment guide](../07-infrastructure-and-deployment/DEPLOYMENT-GUIDE.md).
