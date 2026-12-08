# BUG-010 — Loopback and Unix sockets restricted

| Record | Value |
| --- | --- |
| Bug ID | BUG-010 |
| Date | UNKNOWN, recorded in Phase 1 and Phase 2 audit |
| Affected component | Local integration test runtime |
| Severity | Verification blocker |
| Status | Environment-specific. Approved and in-process alternatives verified. |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md).

## 1. Problem Description

Some local startup, HTTP, Redis and in-process Python probes were blocked in the managed environment.

## 2. Exact Error Message

`EPERM` is recorded for the Redis TCP probe. Full listener and Python errors are UNKNOWN.

## 3. Environment

Managed Linux session with restricted socket access.

## 4. Steps to Reproduce

Start a loopback listener or run the historical Redis TCP check inside the restricted session.

## 5. Investigation Process

Compared process and socket tests with in-memory Express streams and later approved Compose verification.

## 6. Root Cause

The environment denied socket operations. A specific cause for every failed probe is UNKNOWN.

## 7. Solution Implemented

Use in-memory Express streams for route tests and approved runtime access for dependency integration.

## 8. Commands Used

`pnpm test`, `python -m unittest discover -s tests`, Compose smoke commands.

## 9. Files Modified

[API route test](../../../apps/api/src/app.test.ts), [API server](../../../apps/api/src/server.ts) for startup error context.

## 10. Verification

Current in-process Node cases passed. Prior QA records approved Compose and Python successes.

## 11. Prevention

Record sandbox restrictions separately from application failures.

## 12. Lessons Learned

A runtime can pass source checks and still fail to open a socket in a managed environment.

## 13. Related Git Commit

`bf599b4` contains the initial health test. No commit is attributed to restoring sandbox access.
