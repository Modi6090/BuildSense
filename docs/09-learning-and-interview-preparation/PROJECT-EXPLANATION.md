# Project explanation

DevOpsAI is a project for investigating failed GitHub Actions runs. Engineers often need to move between run metadata, logs, and repository context to explain a failure. The product aims to collect that evidence and present a human-reviewed diagnosis and recommendations.

The current implementation is the secure integration foundation. It uses a Next.js dashboard scaffold, Express and Prisma/PostgreSQL for tenant-owned OAuth and repository state, a Redis/BullMQ worker boundary, and a separately deployable FastAPI service. The hard engineering problems already exercised include single-use OAuth state, concurrent connection requests, cross-tenant access, and retaining historical relationships after disconnect.

The planned value is traceable failure triage from actual workflow delivery through a sanitized analysis result. Runtime webhook handling, queue dispatch, and log analysis remain planned.

## Describing individual contribution

The request and project records establish that the project owner directs milestone scope and acceptance and uses Codex during development. The current conversation establishes owner direction for the repository milestone audit and documentation system. The Git history and saved notes do not establish who personally authored each line or ran every historical command. Describe only contributions you can substantiate.

A grounded interview opening is: “DevOpsAI is my CI/CD investigation project. I scoped the work around a secure GitHub integration first. The current implementation handles tenant-scoped OAuth and repository management, and I can explain the authorization, database constraints and test evidence behind it. Live provider verification and the analysis pipeline are later work.”
