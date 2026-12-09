# BUG-013 — Critical dashboard dependency advisory

| Record | Value |
| --- | --- |
| Bug ID | BUG-013 |
| Date | 2026-12-09 |
| Affected component | Next.js and Zod dependency pins |
| Severity | Critical and high |
| Status | Direct dependency advisories remediated. Transitive findings remain. |

## 1. Problem Description

The production npm audit flagged the pinned Next.js release as critical and the pinned Zod release as high.

## 2. Exact Error Message

Audit metadata recorded one critical finding before remediation. Registry advisory IDs include GHSA-2464-fhr4-w9xw and GHSA-mrhx-c7xc-m3w5.

## 3. Environment

Feature checkout over `7051930`, pnpm production audit.

## 4. Steps to Reproduce

Run `pnpm audit --prod --audit-level high` against the original lockfile with registry access.

## 5. Investigation Process

Compared advisory fixed versions with pinned dependencies and selected compatible releases within the existing major versions.

## 6. Root Cause

The lockfile pinned Next.js to 15.5.27 and Zod to 4.5.4, in the advisory ranges.

## 7. Solution Implemented

Updated Next.js to 15.5.28 and Zod to 4.6.6.

## 8. Commands Used

`pnpm --filter @devopsai/dashboard add --save-exact next@15.5.28`, `pnpm --filter @devopsai/config add --save-exact zod@4.6.6`, and `pnpm audit --prod --audit-level high --json`.

## 9. Files Modified

[Dashboard manifest](../../../apps/dashboard/package.json), [config manifest](../../../packages/config/package.json), and [lockfile](../../../pnpm-lock.yaml).

## 10. Verification

The re-audit found zero critical, five high and five moderate findings. See the [QA report](../../PHASE_2_QA_REPORT.md#current-phase-2-verification) for the regression scope.

## 11. Prevention

Include a fresh production dependency audit when reviewing a release.

## 12. Lessons Learned

An integration test suite can pass even when a locked dependency has a security advisory.

## 13. Related Git Commit

Working tree over `7051930`.
