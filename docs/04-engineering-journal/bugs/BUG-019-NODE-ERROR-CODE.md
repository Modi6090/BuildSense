# BUG-019 — Node exception code hid the primary error

## Observation

A failing node --test process emitted a header in the form `AssertionError [ERR_ASSERTION]:`. The analyzer's evidence selector returned no primary diagnostic for that log, so analysis would skip the provider despite the visible failure.

## Cause and fix

The concrete exception pattern required a colon immediately after the error class. Accept an optional bounded bracketed error code before the colon. The same exception priority and bounded evidence selection still apply.

## Verification

The [evidence unit test](../../../apps/worker/src/analysis-evidence.test.ts) checks that the exception header becomes primary and that the differing assertion values are retained. The release rehearsal also used a newly executed Node assertion failure. See [SES-017](../sessions/SES-017-PHASE-4-RELEASE-REHEARSAL.md).
