# P05-M01 — Analytics database upgrade verification

**PASS on disposable PostgreSQL 17.** Keep the existing concurrent index migration as the Phase 5 candidate. The database started at the 11-migration Phase 4 baseline and was populated before applying only the 12th migration. The index was ready and valid, Prisma reported no drift, and the application table contents and pipeline query results matched before and after the upgrade.

| Data checked | Rows before and after |
| --- | ---: |
| `organizations` | 8 |
| `github_accounts` | 8 |
| `repositories` | 48 |
| `workflow_runs` | 192,000 |
| `workflow_jobs` | 1,200 |
| `failure_analyses` | 1,200 |

Compared deterministic, ordered full-row fingerprints for all six tables. The fixture includes multiple tenants, active and disconnected repositories, reruns, and attempts that use all three timestamp fallbacks. The before and after result sets matched for all five scopes, and the disconnected repository had zero visible attempts.

## Actual pipeline query plans

The measurements use the production `readPipeline` SQL and its bound parameters with PostgreSQL's regular planner. Each scope was warmed once and measured with five `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` samples per stage. Times are median database execution time. Block totals include shared hits and reads for the whole query.

| Scope | Attempts returned | Before ms | After ms | Shared blocks before → after |
| --- | ---: | ---: | ---: | ---: |
| Organization, 7 days | 191 | 228.781 | 11.446 | 20,234 → 212 |
| Repository, 7 days | 39 | 65.332 | 5.945 | 4,046 → 44 |
| Organization, 90 days | 2,469 | 312.628 | 113.447 | 20,234 → 2,590 |
| Repository, 90 days | 495 | 67.894 | 31.280 | 4,046 → 520 |
| Disconnected repository, 7 days | 0 | 0.805 | 0.966 | 1 → 1 |

| Scope | Before attempt scan | After attempt scan |
| --- | --- | --- |
| Organization, 7 days | Bitmap Heap Scan + Bitmap Index Scan on workflow_runs_organization_id_repository_id_id_key | Index Scan on workflow_runs_analytics_window |
| Repository, 7 days | Bitmap Heap Scan + Bitmap Index Scan on workflow_runs_organization_id_repository_id_id_key | Index Scan on workflow_runs_analytics_window |
| Organization, 90 days | Bitmap Heap Scan + Bitmap Index Scan on workflow_runs_organization_id_repository_id_id_key | Index Scan on workflow_runs_analytics_window |
| Repository, 90 days | Bitmap Heap Scan + Bitmap Index Scan on workflow_runs_organization_id_repository_id_id_key | Index Scan on workflow_runs_analytics_window |
| Disconnected repository, 7 days | Bitmap Heap Scan + Bitmap Index Scan on workflow_runs_organization_id_repository_id_created_at_idx | Index Scan on workflow_runs_analytics_window |

## Verification and follow-up

Used `prisma migrate deploy` on a scratch copy of the 11 committed migrations, added the candidate to that copy and deployed again. Checked PostgreSQL's index catalog, ran `prisma migrate diff --exit-code`, compared fingerprints, and measured the exact statistics query. The container was disposable. These are synthetic local query timings. Live staging and production-scale latency remain separate checks.

Next start M2 by reviewing the existing pipeline statistics endpoint against the agreed attempt and duration definitions. Run its disposable-database HTTP regression before changing the contract.

[Analytics migration](../../packages/database/prisma/migrations/20261215000000_analytics_attempt_window/migration.sql) · [Pipeline query](../../apps/api/src/analytics-queries.ts) · [Phase 5 QA](../phases/PHASE_5_QA_REPORT.md)
