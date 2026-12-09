# BUG-012 — Reusing a Redis queue delayed the crash-recovery check

| Record | Value |
| --- | --- |
| Bug ID | BUG-012 |
| Date | 2026-12-09 |
| Affected component | Phase 2 QA fixtures |
| Severity | Verification blocker |
| Status | Resolved in isolated verification |

## 1. Problem Description

A fresh workspace run passed the forced worker-crash test. An immediate repeat on the same Redis queue timed out.

## 2. Exact Error Message

`Error: Condition did not become true before timeout`.

## 3. Environment

Disposable PostgreSQL and Redis with two consecutive Node suite invocations.

## 4. Steps to Reproduce

Run the fixture suite twice in quick succession against one Redis database that uses the same queue name.

## 5. Investigation Process

Compared the passing first run with the repeated failure. Read BullMQ's stalled-check timer implementation and reran the suites with separate Redis logical databases.

## 6. Root Cause

BullMQ coordinates stalled checks through a queue-wide Redis timer. The second fixture run shared the previous production-worker timer and its recovery deadline could expire first.

## 7. Solution Implemented

Use independent Redis databases for consecutive fixture runs. Use a fresh replacement consumer after killing the original worker.

## 8. Commands Used

`pnpm test` and the independent Node test runner with a different `DEVOPSAI_QUEUE_TEST_REDIS_URL`.

## 9. Files Modified

[Worker tests](../../../apps/worker/src/workflow-queue.test.ts) and [test strategy](../../06-testing-and-quality/TEST-STRATEGY.md).

## 10. Verification

Both isolated Node suites passed all 25 cases.

## 11. Prevention

Use dedicated fixtures and isolate independent runs by queue namespace or Redis database.

## 12. Lessons Learned

Process exit and a clean database do not reset Redis queue timers.

## 13. Related Git Commit

Working tree over `7051930`.
