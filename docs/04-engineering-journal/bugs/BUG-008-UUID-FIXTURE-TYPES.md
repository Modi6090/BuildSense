# BUG-008 — OAuth fixture UUIDs were inferred too narrowly

| Record | Value |
| --- | --- |
| Bug ID | BUG-008 |
| Date | UNKNOWN, recorded in Phase 2 Milestone 2 |
| Affected component | OAuth TypeScript tests |
| Severity | Verification blocker |
| Status | Fixed |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Strict TypeScript checking exposed a mismatch in UUID fixture types.

## 2. Exact Error Message

UNKNOWN. The checkpoint describes inferred template literal types without the compiler diagnostic.

## 3. Environment

Node TypeScript test fixtures during Milestone 2.

## 4. Steps to Reproduce

Inspect `randomUUID()` fixture inference and run `pnpm typecheck`.

## 5. Investigation Process

Compared inferred UUID-shaped types with fixture parameters and assertions that accept general strings.

## 6. Root Cause

Fixture values were inferred with a narrower template literal type than test usage required.

## 7. Solution Implemented

Annotate affected fixture identifiers with `string`.

## 8. Commands Used

`pnpm typecheck`.

## 9. Files Modified

[OAuth tests](../../../apps/api/src/github-oauth.test.ts).

## 10. Verification

REPORTED strict checking passed after widening. The string annotations are VERIFIED in the committed suite.

## 11. Prevention

Match test fixture declarations to the relevant interface type.

## 12. Lessons Learned

Runtime validity and TypeScript inference are separate properties.

## 13. Related Git Commit

`6dfe1f5` contains the resulting suite.
