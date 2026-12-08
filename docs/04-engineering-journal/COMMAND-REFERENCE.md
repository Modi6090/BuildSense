# Command reference

| Intent | Command | Evidence or expected output |
| --- | --- | --- |
| Identify actual checkout | `git status --short --branch`, `git log --all --oneline --decorate` | Branch, local changes and visible refs |
| Examine foundation | `git show --stat bf599b4`, `git show --stat 0ba1488` | Scaffold and workspace migration |
| Inspect integration revision | `git show --stat 6dfe1f5` | Committed OAuth and database work |
| Resolve workspace | `pnpm install --frozen-lockfile`, `pnpm list -r --depth -1` | Lockfile-consistent install and package list |
| Check JS and TS | `pnpm test`, `pnpm typecheck`, `pnpm build` | Test results, strict types and Next.js build |
| Validate Compose shape | `docker compose --env-file .env.example --profile app config --quiet` | Parse and interpolation check |
| Probe local stack | `curl --fail http://127.0.0.1:4000/health`, `docker compose exec -T redis redis-cli PING` | API health and Redis reply |
| Validate database model | `pnpm db:validate`, `pnpm db:generate` | Valid Prisma schema and generated client |
| Apply migrations | `pnpm --filter @devopsai/database exec prisma migrate deploy` | Migrations applied to the configured target |
| Run visible Node cases | `node --test --test-isolation=none packages/config/src/env.test.ts apps/api/src/*.test.ts` | Individual case results and skip reasons |

Use [database setup](../07-infrastructure-and-deployment/DATABASE-SETUP.md) before state-changing database commands. See [test strategy](../06-testing-and-quality/TEST-STRATEGY.md) for Python tests and fixture configuration.
