# BUG-001 — Docker daemon access denied

| Record | Value |
| --- | --- |
| Bug ID | BUG-001 |
| Date | 2026-12-08 |
| Affected component | Docker socket |
| Severity | Verification blocker |
| Status | Resolved for approved QA and milestone runs |

Evidence is reconstructed from the [repository checkpoint](../../../TASK_STATE.md) and, where applicable, the [baseline QA report](../../PHASE_2_QA_REPORT.md).

## 1. Problem Description

Compose could parse configuration, but daemon operations were denied.

## 2. Exact Error Message

`permission denied while trying to connect to the docker API at unix:///var/run/docker.sock` was observed in the Milestone 3 transcript.

## 3. Environment

Managed Linux session with restricted Docker access.

## 4. Steps to Reproduce

Run `docker info` or `docker compose ps` from the restricted session.

## 5. Investigation Process

Compared daemon-free Compose validation with the socket operation, then retried within an approved scope.

## 6. Root Cause

The restricted process lacked access to the Docker daemon socket.

## 7. Solution Implemented

Use the approved daemon execution context for the isolated fixture run.

## 8. Commands Used

`docker info`, `docker compose ps`, `bash /tmp/devopsai-m3-cached.sh` (historical script).

## 9. Files Modified

None required to grant access.

## 10. Verification

Prior Milestone 3 verification applied migrations and ran the complete suite.

## 11. Prevention

Check daemon access separately from Compose configuration.

## 12. Lessons Learned

A valid Compose file can coexist with a denied Docker connection.

## 13. Related Git Commit

UNKNOWN. Environment recovery required no source fix.
