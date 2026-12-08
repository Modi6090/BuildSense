# BUG-002 — Missing Prisma database URL

| Record | Value |
| --- | --- |
| Bug ID | BUG-002 |
| Date | UNKNOWN, recorded in Phase 1 |
| Affected component | Prisma CLI |
| Severity | Development blocker |
| Status | Fixed |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Prisma commands from the database workspace could not locate a database URL.

## 2. Exact Error Message

`P1012` is retained in the checkpoint. Full message UNKNOWN.

## 3. Environment

Host pnpm workspace, root Compose environment present.

## 4. Steps to Reproduce

Run `pnpm db:validate` from the workspace without an exported URL or package environment file.

## 5. Investigation Process

Identified the package as Prisma's command context and distinguished root Compose variables from package-local Prisma configuration.

## 6. Root Cause

The root file supplied Compose's password. Prisma required its own URL in the process or workspace file.

## 7. Solution Implemented

Document and provide the package `.env.example`, synchronize URL settings with the existing database and percent-encode the password component.

## 8. Commands Used

`env -u DATABASE_URL pnpm db:validate`, `env -u DATABASE_URL pnpm db:generate`.

## 9. Files Modified

[Package template](../../../packages/database/.env.example), [database docs](../../DATABASE.md), [root README](../../../README.md).

## 10. Verification

REPORTED: validation and generation passed. A separate runtime connectivity check had an unrelated P1001.

## 11. Prevention

Test URL resolution before diagnosing PostgreSQL availability.

## 12. Lessons Learned

Schema validation and live TCP reachability answer different questions.

## 13. Related Git Commit

`0ba1488`.
