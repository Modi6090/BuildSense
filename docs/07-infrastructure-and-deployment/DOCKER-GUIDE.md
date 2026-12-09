# Docker guide

Copy the [root environment example](../../.env.example) to an ignored local `.env` if absent, set the required values, and use the [Compose file](../../compose.yaml) from the repository root.

```sh
docker compose --profile app config --quiet
docker compose --profile app up --build --wait
docker compose --profile app ps
curl --fail http://127.0.0.1:4000/health
docker compose exec -T redis redis-cli PING
```

Open the dashboard at `http://127.0.0.1:3000`. The worker and AI engine have container-local probes. For host development of Node or Python services, publish DB and Redis ports using the [host override](../../infrastructure/docker/host.compose.yaml):

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml up -d --wait postgres redis
```

Use `docker compose --profile app down` for ordinary shutdown with named volumes retained. The CI workflow removes only its disposable volumes. See [database setup](DATABASE-SETUP.md) for migrations and [Docker socket diagnosis](../04-engineering-journal/bugs/BUG-001-DOCKER-SOCKET.md) for permission failures.

## Prisma engine download fails during build

An `ECONNRESET` or `ETIMEDOUT` from `@prisma/engines` means the build container lost its connection while fetching a Prisma engine. The dashboard stage installs the workspace without running dependency lifecycle scripts. The services stage generates Prisma Client explicitly and caches downloaded engines across builds. A cold API or worker build still needs access to the Prisma engine CDN.

Retry with the existing build cache after connectivity recovers.

```sh
docker compose -f compose.yaml -f infrastructure/docker/host.compose.yaml \
  --profile app up -d --build --wait
curl --fail http://127.0.0.1:4000/health
```
