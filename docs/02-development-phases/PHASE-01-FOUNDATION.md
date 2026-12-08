# Phase 1 — Foundation

## Objective and outcome

Create a reproducible foundation for GitHub Actions investigations. **VERIFIED** at `bf599b4`: four service entry points, shared configuration/types, Compose, baseline organization migration, tests, CI and initial product docs entered history together. The earliest commit is dated 2026-12-07. The migration directory date predates that commit and identifies migration order.

## Evolution

| Evidence | Recovered work |
| --- | --- |
| `bf599b4` · 2026-12-07 | npm lockfile, Express and FastAPI health endpoints, Next.js landing page, BullMQ queue/Redis health, local service network, PostgreSQL and Redis volumes, and CI smoke checks. |
| `0ba1488` · 2026-12-07 | Pinned pnpm workspace, frozen-lockfile installation in CI and Docker, local dependency links, explicit Prisma workspace environment and guarded database push. This remains the observed local `main` tip. |
| [Checkpoint](../../TASK_STATE.md) · **REPORTED** | Restricted Git metadata, registry/cache failures, Docker socket and loopback barriers, a Next.js build/dev output collision and missing Python dependencies affected early checks. |
| [QA report](../PHASE_2_QA_REPORT.md) · **REPORTED** | Later disposable startup on `0ba1488` reached six healthy services. Authenticated PostgreSQL query and baseline SQL succeeded, Redis returned `PONG`, and four Node and two Python cases passed. |

Run `git show --stat bf599b4` and `git show --stat 0ba1488` to inspect the commits. The API service at `0ba1488` was a liveness scaffold. Database verification used a separate Prisma/SQL path. The exact scaffold steps before the first commit and original terminal output for several failures are **UNKNOWN**.

- [x] Foundation code and local run instructions
- [x] Workspace migration and Prisma configuration
- [x] Integrated baseline verification recorded in QA history
- [ ] Remote GitHub Actions run outcome established

See [P01-M01](../03-milestone-reports/P01-M01-FOUNDATION.md), [debugging records](../04-engineering-journal/BUGS-AND-FIXES.md), and [test results](../06-testing-and-quality/TEST-RESULTS.md).
