# BUG-004 — FastAPI unavailable in active interpreter

| Record | Value |
| --- | --- |
| Bug ID | BUG-004 |
| Date | 2026-12-08 |
| Affected component | Python tests |
| Severity | Verification blocker |
| Status | Resolved in the QA virtual environment |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Health tests could not import FastAPI in the default interpreter.

## 2. Exact Error Message

UNKNOWN. Import failure is recorded without the original traceback.

## 3. Environment

System interpreter and later isolated Python virtual environment.

## 4. Steps to Reproduce

Run health test discovery with a Python interpreter without the test requirements.

## 5. Investigation Process

Compared default interpreter with a virtual environment containing the pinned test dependencies.

## 6. Root Cause

FastAPI was missing from the active interpreter.

## 7. Solution Implemented

Install the test requirements into an isolated virtual environment and invoke its Python.

## 8. Commands Used

`python -m pip install -r requirements-dev.txt`, `python -m unittest discover -s tests`.

## 9. Files Modified

None required in the repository for the QA recovery.

## 10. Verification

REPORTED: two FastAPI cases passed in the isolated QA environment.

## 11. Prevention

Pair the installer and test command with the same interpreter.

## 12. Lessons Learned

Source compilation can pass without runtime imports resolving.

## 13. Related Git Commit

UNKNOWN.
