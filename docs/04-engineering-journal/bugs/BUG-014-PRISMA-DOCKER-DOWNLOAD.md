# BUG-014 — Prisma engine download interrupted during Docker build

| Record | Value |
| --- | --- |
| Bug ID | BUG-014 |
| Date | 2026-12-09 |
| Affected component | Shared Node Docker build |
| Severity | Local startup blocker |
| Status | Resolved in local Compose verification. |

## 1. Problem Description

The API image build stopped before Compose could start the API. The following health request could not connect.

## 2. Exact Error Message

The reported `@prisma/engines` postinstall trace contained `ECONNRESET` with cause `read ETIMEDOUT`. pnpm exited with `ELIFECYCLE`.

## 3. Environment

Linux Mint host, Docker Compose, Node.js 24 container, Prisma 6.19.0 and pnpm 10.34.9.

## 4. Steps to Reproduce

On an affected connection, run the app-profile Compose build with an empty dependency layer cache.

## 5. Investigation Process

Traced the failing Docker instruction to the shared frozen install. The build already had a separate Prisma Client generation command in the API and worker stage.

## 6. Root Cause

The build container's TLS connection was interrupted while the Prisma engine postinstall hook fetched an engine. The exact upstream network cause is unknown.

## 7. Solution Implemented

Skip dependency lifecycle scripts in the Docker dependency layer. Generate Prisma Client explicitly for API and worker with cached engines and bounded retries.

## 8. Commands Used

`docker compose --env-file .env.example --progress plain --profile app build api worker dashboard ai-engine`, Compose configuration validation and `git diff --check`.

## 9. Files Modified

[Node Dockerfile](../../../infrastructure/docker/node.Dockerfile) and [Docker guide](../../07-infrastructure-and-deployment/DOCKER-GUIDE.md).

## 10. Verification

See the latest entry in [TASK_STATE.md](../../../TASK_STATE.md).

## 11. Prevention

Reuse the build cache and keep platform-specific engine acquisition scoped to images that use Prisma.

## 12. Lessons Learned

A host-generated Prisma Client and the engine cache inside a Docker build are independent.

## 13. Related Git Commit

Working tree over `7051930`.
