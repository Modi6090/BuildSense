# BUG-011 — Host PostgreSQL unreachable in managed session

| Record | Value |
| --- | --- |
| Bug ID | BUG-011 |
| Date | UNKNOWN, recorded after Phase 1 setup |
| Affected component | Prisma connectivity |
| Severity | Environment verification blocker |
| Status | Historical managed-session check unresolved |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md).

## 1. Problem Description

Prisma validated the model but could not reach the configured host target in the restricted session.

## 2. Exact Error Message

`P1001` at `localhost:5432`. Full Prisma output UNKNOWN.

## 3. Environment

Host development URL and managed shell. Docker socket access also denied.

## 4. Steps to Reproduce

Use `prisma migrate status` with the intended local URL after checking whether the PostgreSQL service is reachable.

## 5. Investigation Process

Compared Prisma validation and generation with read-only live checks. The checkpoint separately reports a passing query in the user's terminal.

## 6. Root Cause

The target was unreachable from the managed session. Service readiness, network isolation and bind conditions could not be fully distinguished there.

## 7. Solution Implemented

No fix to the original session is established. Later verification used independently reachable disposable PostgreSQL.

## 8. Commands Used

`pnpm --filter @devopsai/database exec prisma migrate status` and a read-only `SELECT 1`.

## 9. Files Modified

None for this incident.

## 10. Verification

REPORTED original managed-host probe failed. Later disposable PostgreSQL tests passed under a different execution context.

## 11. Prevention

Check the intended network and target readiness before migration. Treat config validation separately.

## 12. Lessons Learned

A valid connection string and a reachable database are separate checks.

## 13. Related Git Commit

UNKNOWN.
