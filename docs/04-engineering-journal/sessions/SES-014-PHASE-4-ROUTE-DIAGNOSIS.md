# SES-014 — Retained run route diagnosis

2026-12-13 · Phase 4 baseline 12b882a plus working tree. Follow-up to [SES-013](SES-013-PHASE-4-ASSERTION.md).

## Changes and evidence

- Replayed [run 49112769047](https://github.com/Modi6090/aura_ecommerce/actions/runs/49112769047), job 151076123992. The log defines /healthz on line 33, uses an HTTP 404 fallback on line 34, calls /health on line 37 and asserts the HTTP status on line 44. [BUG-018](../bugs/BUG-018-ANALYSIS-COMMAND-CONTEXT.md) records why the older selector omitted the route definition.
- Implemented analyzer version 2 with a bounded command preview, runner metadata exclusion, compact model input, and a narrow [literal route diagnostic](../../../apps/worker/src/analysis/route-contract.ts). It requires the function, literal mapping, 404 fallback, request and matching assertion. An ambiguous map or unrelated call goes to the existing model pipeline.
- VERIFIED the 0.5B model restated the HTTP failure, the 3B coding model timed out on CPU, and the 1.5B coding model suggested changing the 404 fallback to 200. That suggestion would mask missing routes and was rejected in review. The downloaded models were retained locally.
- VERIFIED the final disposable staging replay using the authenticated GitHub CLI credential after the app credential returned HTTP 401 on a fresh collection. The real monitor authenticated the 2,796-byte excerpt. The analysis returned completed with category test and cited lines 33, 34, 37 and 44. It identified /health versus /healthz and advised changing the test URL if /healthz is the intended route. Verification checks that /healthz returns 200 and unknown routes still return 404. The harness asserted zero model calls for the final diagnosis.
- VERIFIED identical results through the authorized API and Next.js proxy, HTTP 404 across tenants, and five successful monitoring reads on both paths. A local Python check confirmed /health returns 404 and /healthz returns 200. Staging was disposable. GitHub and the active database schema received no changes.

## QA and next action

See [Phase 4 QA](../../phases/PHASE_4_QA_REPORT.md) for focused and full regression results. Reauthorize the app before further staging checks that require its OAuth credential. Keep the route fix advisory and review the intended endpoint contract before application.
