# Database setup

Start PostgreSQL using the [Docker guide](DOCKER-GUIDE.md). Use the [package environment example](../../packages/database/.env.example) and [database reference](../DATABASE.md#local-connection) to configure the migration target. Host development uses loopback with the override. Compose containers use the service hostname. Encode the password component of the URL and keep local config out of Git.

```sh
pnpm db:validate
pnpm db:generate
pnpm --filter @devopsai/database exec prisma migrate status
pnpm --filter @devopsai/database exec prisma migrate deploy
```

Confirm the intended target before applying changes. For isolated lifecycle verification, apply migrations to a disposable database and use that database for both fixture variables in [test strategy](../06-testing-and-quality/TEST-STRATEGY.md). `pnpm db:push` is available for a disposable database matching its [local guard](../../packages/database/push-local.mjs). Normal schema development should preserve migration history.

If an authenticated read fails, distinguish configuration errors from transport failures. See [Prisma environment](../04-engineering-journal/bugs/BUG-002-PRISMA-ENV.md) and [PostgreSQL readiness](../04-engineering-journal/bugs/BUG-007-POSTGRES-READINESS.md).
