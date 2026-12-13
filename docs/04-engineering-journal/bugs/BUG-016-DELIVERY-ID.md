# BUG-016 — Workflow delivery unavailable

2026-12-13 · Phase 2 · Repository webhook dashboard

## Investigation

REPORTED “Workflow delivery unavailable.” beside an earlier empty result after workflow receipt. VERIFIED GitHub returned four workflow deliveries with HTTP 202 and numeric 19-digit delivery IDs. PostgreSQL recorded dispatch and processing times for all four. The API parsed the IDs as JavaScript numbers and rejected them as unsafe integers. The retry route allowed only 16 digits. The dashboard retained the previous result on lookup failure.

## Fix

The [GitHub client](../../../apps/api/src/hook-manager.ts) extracts original JSON number tokens using the Node 24 reviver context. The [retry route](../../../apps/api/src/repositories.ts) accepts decimal strings up to 20 digits and compares against the latest failed delivery. The [dashboard](../../../apps/dashboard/app/webhook-controls.tsx) clears old lookup results on refresh and before another check.

## Verification

VERIFIED [regression test](../../../apps/api/src/hook-manager.test.ts) preserves the exact ID, rejects rounded retry input and checks the mock redelivery URL. Four targeted tests passed and the disposable database case skipped. Type checking passed. No live redelivery requested.

VERIFIED pnpm test and pnpm typecheck passed. Docker Compose rebuilt the API and dashboard, both healthy. The deployed recentDelivery function read a 19-digit ID and HTTP 202 with failed=false from GitHub. Browser refresh remains unverified.
