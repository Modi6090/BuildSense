# BUG-020 — Worker QA read stale retry metadata and raced startup

## Incident

The first complete M8 regression reported `2 !== 3` for the exhausted job's attempt count. Its SIGTERM subtest also reported `Error: Condition did not become true before timeout` while waiting for an active job. Both occurred in the disposable PostgreSQL and Redis suite.

## Cause and correction

The retry test loaded a BullMQ job before checking its state in a second read. Redis could transition the job to failed between those reads, leaving the JavaScript job object one retry behind. Read the job again after observing the failed state.

The shutdown test opened the repository lock before starting the worker. The lock window therefore included child startup and connection readiness. Hold the receipt's dispatch until the worker health endpoint is ready, acquire the lock, then release dispatch and wait for the active job. The test still signals the child while its receipt is blocked and verifies that it exits after completing the receipt.

## Verification

The full Node regression rerun passed 70 tests with zero failures and skips, including the transient retry and SIGTERM cases.

[Worker integration test](../../../apps/worker/src/workflow-queue.test.ts) · [M8 QA report](../../03-milestone-reports/P05-M08-INTEGRATION-AND-QA.md)
