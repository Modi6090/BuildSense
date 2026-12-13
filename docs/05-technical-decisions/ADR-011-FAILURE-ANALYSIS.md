# ADR-011 — Local failure analysis

Accepted for Phase 4. Scope is staging and local development.

## Decision

Run analysis in the existing TypeScript worker. Use the Phase 3 storage key only inside the worker, authenticate the encrypted excerpt against tenant and job IDs, and verify its digest before processing. Keep the FastAPI health service available. The Ollama and llama.cpp adapters receive redacted evidence and have no tools or repository credentials.

One result belongs to a job, run attempt, repository and organization. The composite foreign key binds them. Pipeline version and excerpt digest identify the input for deduplication. Reprocessing after a material pipeline change uses a new version. A provider change alone does not recreate previous results. PostgreSQL stores claims, retry deadlines and outcomes. BullMQ carries scoped IDs and can be rebuilt from the database. A lease prevents an earlier attempt from overwriting a later attempt. The API reads the highest version for the current digest.

## Alternatives and trade-offs

Extending FastAPI would provide a separate service boundary but require another authenticated hop and a second runtime contract. A hosted provider would increase model choice and send potentially sensitive evidence outside the development host. The local worker limits data movement and adds model CPU and memory requirements to the deployment. One concurrent analysis per worker limits load. A local provider must use local weights and keep its request logging and retention under operator control.

## Reversibility

Disable analysis before rolling back the worker and API binaries. The additive migration can stay in place while older binaries run. The schema inverse drops the analysis table and removes the two indexes added to workflow_jobs. Export needed results and track any destructive rollback as a new migration in an environment with existing data. Phase 3 tables and encrypted excerpts survive this inverse.

## Evidence and lifecycle

Record redacted evidence with original line IDs, indicate truncation, and allow an insufficient outcome. Analyzer version 2 keeps a bounded preview of the failing GitHub Actions command with the diagnostic window. It excludes the runner shell and environment postamble and preserves the 30-line evidence limit. Eligible logs with version 1 results can receive a new version 2 result without replacing the earlier row. A narrow literal route check can resolve an HTTP assertion locally when the selected log proves the matching function, route map, 404 fallback, request and single matching route. The result uses the same response and citation validation. Ambiguous evidence continues to the model. Confidence is a model self-assessment. Redaction handles recognized formats and cannot identify all arbitrary secrets. Keep access to analysis outputs under the same tenant controls as job metadata. The [production retention and rotation decision](ADR-012-ANALYSIS-RETENTION-AND-KEY-ROTATION.md) defines defaults and the work required before activation. Keep the current log key until historical data has expired or been re-encrypted.

[Phase 4 plan and verification](../phases/PHASE_4.md)
