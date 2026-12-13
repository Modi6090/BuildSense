# SES-017 — Phase 4 release rehearsal

2026-12-13 · Lifecycle implementation committed as b90bed7. Follow-up to [SES-016](SES-016-LOG-LIFECYCLE.md).

## Review and storage rehearsal

- VERIFIED review, whitespace checks and TypeScript. The pre-commit focused run passed 13 unit tests. One database-dependent case skipped in that particular run and previously passed in the disposable full 60-test and six-test focused suites.
- No staging backup or secret-manager connection was configured in the checkout. VERIFIED a local fallback rehearsal with two disposable PostgreSQL instances, a private custom-format backup archive and a separate GnuPG-encrypted keyring. The test retrieved that keyring again during restore. It authenticated and decrypted both legacy and versioned excerpts, rotated the restored copy, then decrypted with only the current key. The original legacy row still required the legacy key. The verified archive and secret-store directories were separate and their fixtures were cleaned up.
- This rehearsal exercises the proposed local setup. An operator must repeat it against the actual deployment backup and secret services before production. The active database, deployment keys and existing GitHub repositories were left unchanged during the local checks.

## Model quality

The designated GitHub repositories listed only the two previously tested failed fixtures. The local fallback generated failures by executing the TypeScript compiler and Node's test runner. The reference correction for each fixture passed the original tool. [BUG-019](../bugs/BUG-019-NODE-ERROR-CODE.md) records the Node evidence fix found while preparing the quality run.

The TypeScript compiler emitted TS2322 for assigning the string "3000" to a numeric port. Ollama qwen2.5-coder:1.5b cited that error and its concrete example used the numeric literal 3000, which compiled. The prose said to make the type numeric even though the variable was already annotated that way. The useful part was the example.

The Node test failed because its total function returned the subtotal without shipping. The model cited the assertion and unequal totals. The root-cause text mostly repeated the assertion, but the concrete example added shipping to the subtotal. Independently running the two literal examples from the structured model results confirmed that TypeScript compiled and the Node test passed. Both cases were real local executions of intentionally failing fixtures. No additional GitHub Actions run was created.

The local 1.5B model completed the compiler case in about 157 seconds and the Node case in about 122 seconds. Both exceeded the application's default 120-second model deadline. These checks used a 300-second limit. The sample is small and the causes were phrased less precisely than the code examples. Set and verify an explicit latency budget for the selected deployment model before enabling analysis at scale.

## Resume

If the production rollout will use a different backup store or secret manager, rehearse with those actual staging services and a permitted retained backup. Expand quality coverage with substantive GitHub failures when a repository and fixtures are authorized. Keep all model recommendations advisory.

## Final regression

VERIFIED TypeScript, the focused 12-test evidence and model suite, and the full 61-test Node suite with zero skips. The full run used disposable PostgreSQL and Redis and found no Prisma schema drift.
