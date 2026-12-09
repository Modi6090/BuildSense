# Project overview

DevOpsAI is a monorepo for a GitHub Actions failure investigation product. It contains a Next.js dashboard, an Express API, a Redis/BullMQ service boundary, a FastAPI service, and shared TypeScript packages. PostgreSQL stores organization and GitHub integration data through Prisma.

The current feature checkout supports OAuth account connection and API-level repository listing, connection, and disconnection. The dashboard and Python service are scaffolds. Verified webhook intake and workflow processing are implemented. Failure analysis remains planned.

| Audience | Starting point |
| --- | --- |
| Developer | [Environment and commands](../07-infrastructure-and-deployment/DEVELOPMENT-ENVIRONMENT.md) |
| Reviewer | [Phases and Git evidence](../02-development-phases/PHASE-INDEX.md) |
| New Codex session | [Context restoration](../08-project-memory/CONTEXT-RESTORE.md) |

See [technology stack](TECHNOLOGY-STACK.md), [scope](PROJECT-SCOPE.md), and [glossary](GLOSSARY.md).
