# BUG-005 — Phase 2 QA ran against the baseline ref

| Record | Value |
| --- | --- |
| Bug ID | BUG-005 |
| Date | 2026-12-08 |
| Affected component | Acceptance testing |
| Severity | Release blocker |
| Status | Ref identified. Phase acceptance still pending. |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Synthetic webhook probes hit the generic missing-route handler.

## 2. Exact Error Message

HTTP 404 with `{"error":"Not found"}`, recorded in the QA report.

## 3. Environment

`main` at `0ba1488`, disposable QA services, local workflow fixture.

## 4. Steps to Reproduce

Inspect `0ba1488` for webhook registration, or reproduce the archived synthetic route probe in a sandbox.

## 5. Investigation Process

Compared branch history, route setup, applied schema and Redis job counts. Later Git history shows the distinct integration commit.

## 6. Root Cause

The audited revision contained the Phase 1 scaffold and baseline migration. It had no webhook route or Phase 2 runtime.

## 7. Solution Implemented

Record revision in acceptance results. Use the feature checkout for OAuth and repo verification. Retain failed webhook acceptance until code and live tests exist.

## 8. Commands Used

`git log --all`, `git worktree list`, `git show --stat 6dfe1f5`.

## 9. Files Modified

[Historical QA report](../../PHASE_2_QA_REPORT.md), [checkpoint](../../../TASK_STATE.md).

## 10. Verification

Git confirms the ref difference. Runtime observations are REPORTED in the QA report.

## 11. Prevention

Confirm route and migration presence before testing delivery semantics.

## 12. Lessons Learned

A generic 404 is not evidence of signature validation or deduplication.

## 13. Related Git Commit

`0ba1488` audit target. `6dfe1f5` later integration commit.
