# Experiments

| ID | Question and setup | Observed outcome and limit |
| --- | --- | --- |
| EXP-001 | Does a clean workspace install reproduce package resolution? Create a fresh copy and install with the frozen pnpm lockfile. | **REPORTED** clean install and type/test checks passed. Rules out a stale local package tree for that run. See the [Phase 1 checkpoint](../../TASK_STATE.md). |
| EXP-002 | Does the worker reflect Redis loss? Interrupt only Redis in the disposable Compose project, then restore it. | **REPORTED** HTTP 200 → 503 → 200. Establishes worker health behavior in the baseline. See [QA report](../PHASE_2_QA_REPORT.md). |
| EXP-003 | Can BullMQ retry independently of the application path? Run a control job on a separate queue, fail once, then complete. | **REPORTED** success after two attempts. No application retry behavior was exercised. See [QA report](../PHASE_2_QA_REPORT.md). |
| EXP-004 | Do later migrations match Prisma while preserving relationships? Apply migrations to isolated PostgreSQL and run drift and lifecycle checks. | Prior Milestone 3 verification recorded four migrations, zero drift, and passing history assertions. See [test results](../06-testing-and-quality/TEST-RESULTS.md). |

Use the [experiment template](../templates/EXPERIMENT-TEMPLATE.md) to state controls and limits before interpreting results.
