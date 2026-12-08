# BUG-007 — PostgreSQL probe raced initialization

| Record | Value |
| --- | --- |
| Bug ID | BUG-007 |
| Date | 2026-12-08 |
| Affected component | PostgreSQL TCP readiness |
| Severity | Verification blocker |
| Status | Resolved in QA |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

The initial TCP probe reached PostgreSQL before initialization completed.

## 2. Exact Error Message

The QA report records connection refused. Full client output UNKNOWN.

## 3. Environment

Disposable Compose QA stack and newly initialized PostgreSQL volume.

## 4. Steps to Reproduce

Probe the published TCP port before the database is ready.

## 5. Investigation Process

Compared early probe failure to a later authenticated query after readiness.

## 6. Root Cause

PostgreSQL had not completed initialization when the connection was attempted.

## 7. Solution Implemented

Wait for readiness, then retry a read-only authenticated query.

## 8. Commands Used

`pg_isready` and `psql` with `SELECT 1` are the documented probe sequence.

## 9. Files Modified

None required.

## 10. Verification

REPORTED: the authenticated query returned `1` after readiness.

## 11. Prevention

Gate migration and probes on DB readiness, and record which check succeeded.

## 12. Lessons Learned

Container startup and authenticated query readiness are different states.

## 13. Related Git Commit

UNKNOWN.
