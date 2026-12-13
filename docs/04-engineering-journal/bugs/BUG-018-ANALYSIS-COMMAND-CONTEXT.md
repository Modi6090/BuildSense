# BUG-018 — Evidence omitted the command that explained an assertion

## Observation

The [first live assertion replay](../sessions/SES-013-PHASE-4-ASSERTION.md) cited the HTTP 404 assertion but gave no cause for the wrong status and no fix. The retained job log defines /healthz at line 33, requests /health at line 37 and reports the assertion at line 44. The original selector kept windows of two lines before and three after errors. The route definition was outside those windows.

## Change

Keep a preview of up to twelve lines from the primary diagnostic's GitHub Actions Run group. Track each group instance separately. Keep the primary diagnostic and its immediate context, prefer concrete exception types over traceback headers, skip the runner's shell and environment postamble, and enforce the existing 30-line cap. On exact literal route evidence, diagnose the mismatch before invoking a model and preserve the 404 fallback. Do not infer a route solely from a status code or when multiple configured routes return that status. Bump the analyzer version so retained excerpts can produce a new result without overwriting earlier results.

## Verification

The [evidence unit test](../../../apps/worker/src/analysis-evidence.test.ts) verifies that a traceback after the group retains the route definition and request from the correct command and excludes runner metadata. The live replay verified model input included lines 33, 37 and 44. See the [Phase 4 QA report](../../phases/PHASE_4_QA_REPORT.md) for model and regression results.
