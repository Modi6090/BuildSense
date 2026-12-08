# DevOpsAI engineering handbook

Start with [current status](08-project-memory/CURRENT-STATUS.md) and [next steps](08-project-memory/NEXT-STEPS.md). For a fresh development session, follow [context restoration](08-project-memory/CONTEXT-RESTORE.md). For local setup, use the [development environment guide](07-infrastructure-and-deployment/DEVELOPMENT-ENVIRONMENT.md).

| Area | Start here |
| --- | --- |
| Product and scope | [Vision](00-project-foundation/PROJECT-VISION.md), [overview](00-project-foundation/PROJECT-OVERVIEW.md) |
| System design | [System architecture](01-architecture/SYSTEM-ARCHITECTURE.md), [diagrams](01-architecture/ARCHITECTURE-DIAGRAMS.md) |
| Implementation history | [Phase index](02-development-phases/PHASE-INDEX.md), [milestones](03-milestone-reports/MILESTONE-INDEX.md) |
| Engineering journal | [Development log](04-engineering-journal/DEVELOPMENT-LOG.md), [debugging log](04-engineering-journal/DEBUGGING-LOG.md), [bug index](04-engineering-journal/BUGS-AND-FIXES.md), [engineering learnings](04-engineering-journal/ENGINEERING-LEARNINGS.md) |
| Decisions | [ADR index](05-technical-decisions/ADR-INDEX.md) |
| Testing | [Strategy](06-testing-and-quality/TEST-STRATEGY.md), [results](06-testing-and-quality/TEST-RESULTS.md), [quality checklist](06-testing-and-quality/QUALITY-CHECKLIST.md) |
| Operations | [Docker](07-infrastructure-and-deployment/DOCKER-GUIDE.md), [database](07-infrastructure-and-deployment/DATABASE-SETUP.md), [environment](07-infrastructure-and-deployment/ENVIRONMENT-CONFIGURATION.md), [deployment](07-infrastructure-and-deployment/DEPLOYMENT-GUIDE.md) |
| Project memory | [Timeline](08-project-memory/PROJECT-TIMELINE.md), [active tasks](08-project-memory/ACTIVE-TASKS.md), [checkpoint](08-project-memory/SESSION-CHECKPOINT.md) |
| Learning | [Concepts](09-learning-and-interview-preparation/CONCEPTS-LEARNED.md), [project explanation](09-learning-and-interview-preparation/PROJECT-EXPLANATION.md) |
| Maintaining the handbook | [Repository policy](../AGENTS.md), [Codex workflow](templates/CODEX-DOCUMENTATION-WORKFLOW.md) |

## How to read the evidence

- **VERIFIED** means source, a specific Git revision, or a directly observed test supports the stated claim. A working-tree finding is evidence only for that checkout.
- **REPORTED** means an earlier checkpoint, QA report, or personal memory records the outcome. Historical test runs retain their original scope.
- **UNKNOWN** means available evidence cannot establish the claim. Use this for missing transcripts, dates, authorship, or outcomes.
- Use **implemented**, **planned**, **proposed**, and **deprecated** for lifecycle status. Use **PASS**, **FAIL**, **BLOCKED**, and **SKIPPED** for test outcomes.

The [API reference](API.md), [database reference](DATABASE.md), and [GitHub OAuth guide](GITHUB_OAUTH.md) remain the operational references. The [original PRD](PRD.md), [roadmap](ROADMAP.md), [architecture summary](ARCHITECTURE.md), [security notes](SECURITY.md), [decision notes](DECISIONS.md), [issue log](ISSUES.md), and [Phase 2 QA report](PHASE_2_QA_REPORT.md) preserve earlier context. Use the newer phase and status pages to identify which statements apply to this checkout.
