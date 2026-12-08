# BUG-003 — Concurrent Next.js commands shared output

| Record | Value |
| --- | --- |
| Bug ID | BUG-003 |
| Date | UNKNOWN, recorded in Phase 1 |
| Affected component | Dashboard build |
| Severity | Development blocker |
| Status | Resolved by sequencing |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

A production build failed with missing generated types while the development server was active.

## 2. Exact Error Message

UNKNOWN. The checkpoint records missing generated types without the original diagnostic.

## 3. Environment

Dashboard commands in the same checkout.

## 4. Steps to Reproduce

Run development and production build commands concurrently against the same `.next` directory.

## 5. Investigation Process

Noticed both processes wrote to the generated output. Repeated the build after stopping the dev server.

## 6. Root Cause

Shared generated output could change while the other process used it.

## 7. Solution Implemented

Run the build and dev server sequentially or use separate checkouts.

## 8. Commands Used

Historical scripts include `npm run build` in that period. Use `pnpm build` in this checkout.

## 9. Files Modified

None required for the recovery.

## 10. Verification

REPORTED: sequential build passed and the subsequent dev server became ready.

## 11. Prevention

Do not share a dashboard output tree across simultaneous build and dev processes.

## 12. Lessons Learned

Eliminate generated-file contention before editing application types.

## 13. Related Git Commit

UNKNOWN.
