# BUG-006 — Local package resolution and manifest repair

| Record | Value |
| --- | --- |
| Bug ID | BUG-006 |
| Date | UNKNOWN, recorded in Phase 1 |
| Affected component | Dependency install |
| Severity | Development blocker |
| Status | Resolved in reported clean install |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Early workspace installation had an invalid root manifest and local package resolution risk.

## 2. Exact Error Message

UNKNOWN. Historical notes do not preserve registry or parser output.

## 3. Environment

Linux checkout with restricted registry access and an earlier npm workspace.

## 4. Steps to Reproduce

Inspect parents' manifest syntax and check an unpublished local package's workspace specifier.

## 5. Investigation Process

Used local manifests, lockfile links, and a clean frozen install to isolate resolution from cached modules.

## 6. Root Cause

Historical notes identify invalid root JSON and local packages requiring workspace links. A separate network restriction affected registry access.

## 7. Solution Implemented

Pin pnpm and declare internal dependencies using `workspace:*`, then validate a frozen install.

## 8. Commands Used

`pnpm install --frozen-lockfile`, `pnpm list -r --depth -1`.

## 9. Files Modified

[Root manifest](../../../package.json), [workspace configuration](../../../pnpm-workspace.yaml), [lockfile](../../../pnpm-lock.yaml).

## 10. Verification

VERIFIED committed pnpm setup. REPORTED passing clean install and tests.

## 11. Prevention

Check frozen install from a clean copy for workspace changes.

## 12. Lessons Learned

Existing module trees can mask dependency resolution errors.

## 13. Related Git Commit

`0ba1488`.
