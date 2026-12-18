# Context restoration for Codex

1. Read [AGENTS.md](../../AGENTS.md) and applicable higher-level instructions.
2. Read the [documentation index](../README.md), including its evidence labels.
3. Read [current status](CURRENT-STATUS.md) for implementation scope and verification.
4. Read [next steps](NEXT-STEPS.md) and the [checkpoint](SESSION-CHECKPOINT.md) for dependencies and requested boundaries.
5. Read the active phase report. For this checkpoint, use [Phase 8 investigation](../phases/PHASE_8.md) and its [QA handoff](../phases/PHASE_8_QA_REPORT.md). The [Phase 4 handoff](PHASE-4-HANDOFF.md) still records the pending production rollout.
6. Inspect current Git state with `git status --short --branch`, `git log -3 --oneline`, and a scoped `git diff`. Retain pre-existing user changes. Reconcile discrepancies with source and run evidence.
7. Read relevant entry points, tests, ADRs, and migrations before editing. Consult [TASK_STATE.md](../../TASK_STATE.md) for older checkpoints and personal memory when available.

Close out a significant session with the [Codex documentation workflow](../templates/CODEX-DOCUMENTATION-WORKFLOW.md).
