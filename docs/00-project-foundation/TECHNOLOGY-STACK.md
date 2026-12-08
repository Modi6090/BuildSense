# Technology stack

| Layer | Checkout evidence |
| --- | --- |
| Workspace | Node.js 24, pnpm 10.34.9 and TypeScript 5.9.3. [Root manifest](../../package.json) |
| Dashboard | Next.js 15, React 19, Tailwind CSS 3. [Manifest](../../apps/dashboard/package.json) |
| API | Express 5 and native Node TypeScript execution. [API manifest](../../apps/api/package.json) |
| Queue boundary | BullMQ with ioredis and Redis 7, using the named `pipeline-analysis` queue. [Worker](../../apps/worker/src/index.ts) |
| Persistence | PostgreSQL 17 and Prisma 6.19.0. [Database package](../../packages/database/package.json) |
| AI service boundary | Python 3.12, FastAPI, Pydantic Settings and Uvicorn. [Runtime requirements](../../apps/ai-engine/requirements.txt) |
| Operations | Docker Compose and GitHub Actions. [Compose](../../compose.yaml) · [CI](../../.github/workflows/ci.yml) |

Linux Mint is the project owner's development environment. Use checked-in manifests and lockfiles for exact dependency versions.
