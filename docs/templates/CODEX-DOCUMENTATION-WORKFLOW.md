# Codex documentation workflow

Copy this prompt into a significant development session and add the task and acceptance criteria.

> Work on DevOpsAI using the repository [agent policy](../../AGENTS.md). Load the [context restore guide](../08-project-memory/CONTEXT-RESTORE.md), inspect current Git status and relevant code, and identify the active milestone before editing. Preserve existing work.
>
> Implement the authorized task and run the relevant tests. Record the exact revision, command, fixture scope, expected and actual result, and any skip, failure or blocker.
>
> Update the phase and milestone reports with actual changes and links to important files. Add a bug record for significant fixes and an ADR for significant architectural decisions. Update the diagram when service boundaries or data flow change.
>
> Update current status, next steps, the session checkpoint, and the timeline where relevant. Log the session and link prior records. Use VERIFIED, REPORTED and UNKNOWN for evidence, and keep credentials and sensitive output out of documentation.
>
> Review the diff, validate relative links, compare against the original task, and prepare code and documentation together for review. Commit only within the user's authorization. Record the commit hash when available. End with what was completed, how it was verified and the exact resume point.

```mermaid
flowchart TD
  Start["Read memory and inspect Git"] --> Scope["Understand active milestone"]
  Scope --> Work["Implement authorized feature"]
  Work --> Test["Run and record verification"]
  Test --> Docs["Update phase, milestone, bugs and decisions"]
  Docs --> Memory["Update status and checkpoint"]
  Memory --> Review["Review diff and links"]
  Review --> Commit["Commit when authorized"]
```

## Templates

- [Phase](PHASE-TEMPLATE.md) and [milestone](MILESTONE-TEMPLATE.md)
- [Bug](BUG-REPORT-TEMPLATE.md) and [experiment](EXPERIMENT-TEMPLATE.md)
- [ADR](ADR-TEMPLATE.md) and [session](SESSION-TEMPLATE.md)
