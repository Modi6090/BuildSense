import { Prisma } from "@devopsai/database";
import type { ExecutionStats, FailureInsight, FailurePattern, InvestigationAttempt, RecurringFailureSelection } from "@devopsai/shared";
import type { AnalysisCoverage, AnalyticsWindow, RepositoryStats } from "./analytics-metrics.ts";

type Scope = AnalyticsWindow & { organizationId: string };
type Reader = Pick<Prisma.TransactionClient, "$queryRaw">;
type PipelineCounts = Omit<ExecutionStats, "successRate" | "otherCompleted">;
type DailyCounts = Pick<PipelineCounts, "attempts" | "succeeded" | "failed"> & { date: string };
type StoredPattern = Omit<FailurePattern, "preventiveAction">;

const occurredAt = Prisma.sql`COALESCE(r.started_at, r.github_created_at, r.created_at)`;

function attempts(scope: Scope) {
  const repository = scope.repositoryId === null ? Prisma.empty : Prisma.sql`AND r.repository_id = ${scope.repositoryId}::uuid`;
  return Prisma.sql`
    SELECT r.id, r.organization_id, r.repository_id, ${occurredAt} AS occurred_at,
      r.status = 'completed' AS completed,
      r.status = 'completed' AND r.conclusion = 'success' AS succeeded,
      r.status = 'completed' AND r.conclusion IN ('failure', 'timed_out', 'startup_failure') AS failed,
      r.status = 'completed' AND r.conclusion = 'failure' AS analyzable,
      COALESCE('id:' || r.github_workflow_id, 'name:' || NULLIF(r.workflow_name, ''), 'unidentified') AS workflow,
      CASE WHEN r.status = 'completed' AND r.github_updated_at >= r.started_at
        THEN EXTRACT(EPOCH FROM r.github_updated_at - r.started_at) END AS duration_seconds
    FROM workflow_runs r
    JOIN repositories p ON p.organization_id = r.organization_id AND p.id = r.repository_id
    WHERE r.organization_id = ${scope.organizationId}::uuid AND p.disconnected_at IS NULL
      AND ${occurredAt} >= ${scope.from}::timestamp AND ${occurredAt} < ${scope.end}::timestamp
      ${repository}
  `;
}

export async function readPipeline(db: Reader, scope: Scope) {
  const [row] = await db.$queryRaw<{
    totals: PipelineCounts;
    days: DailyCounts[];
    repositories: RepositoryStats[];
  }[]>`
    WITH attempts AS MATERIALIZED (${attempts(scope)}), workflow_rates AS (
      SELECT repository_id,
        COUNT(*) FILTER (WHERE succeeded)::double precision / COUNT(*) AS success_rate
      FROM attempts WHERE succeeded OR failed
      GROUP BY repository_id, workflow
    ), reliability AS (
      SELECT repository_id, AVG(success_rate) AS score
      FROM workflow_rates GROUP BY repository_id
    ), counts AS (
      SELECT repository_id, occurred_at::date AS day,
        COUNT(*) AS attempts,
        COUNT(*) FILTER (WHERE completed) AS completed,
        COUNT(*) FILTER (WHERE succeeded) AS succeeded,
        COUNT(*) FILTER (WHERE failed) AS failed,
        COUNT(*) FILTER (WHERE succeeded AND occurred_at >= ${scope.recentFrom}::timestamp) AS recent_succeeded,
        COUNT(*) FILTER (WHERE failed AND occurred_at >= ${scope.recentFrom}::timestamp) AS recent_failed,
        COUNT(duration_seconds) AS duration_samples,
        ROUND(AVG(duration_seconds)) AS average_duration_seconds,
        ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_seconds)::numeric) AS p95_duration_seconds
      FROM attempts
      GROUP BY GROUPING SETS ((), (repository_id), (occurred_at::date))
    )
    SELECT
      (JSONB_AGG(JSONB_BUILD_OBJECT('attempts', c.attempts, 'completed', c.completed,
        'succeeded', c.succeeded, 'failed', c.failed, 'durationSamples', c.duration_samples,
        'averageDurationSeconds', c.average_duration_seconds, 'p95DurationSeconds', c.p95_duration_seconds))
        FILTER (WHERE c.repository_id IS NULL AND c.day IS NULL))->0 AS totals,
      COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('date', TO_CHAR(c.day, 'YYYY-MM-DD'),
        'attempts', c.attempts, 'succeeded', c.succeeded, 'failed', c.failed) ORDER BY c.day)
        FILTER (WHERE c.day IS NOT NULL), '[]'::jsonb) AS days,
      COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('repositoryId', c.repository_id, 'completed', c.completed,
        'succeeded', c.succeeded, 'failed', c.failed, 'recentSucceeded', c.recent_succeeded,
        'recentFailed', c.recent_failed, 'workflowReliability', reliability.score))
        FILTER (WHERE c.repository_id IS NOT NULL), '[]'::jsonb) AS repositories
    FROM counts c LEFT JOIN reliability USING (repository_id)
  `;
  return row;
}

function failureSignatures(scope: Scope) {
  return Prisma.sql`
    attempts AS (${attempts(scope)}), retained AS MATERIALIZED (
      SELECT r.repository_id, r.id AS run_id, j.id AS job_id, a.id AS analysis_id, COALESCE(a.category, 'unknown') AS category,
        NULLIF(BTRIM(REGEXP_REPLACE(LEFT(a.result->>'rootCause', 700), '[[:space:]]+', ' ', 'g')), '') AS root_cause,
        NULLIF(BTRIM(LEFT(a.result#>>'{fixes,0,recommendation}', 700)), '') AS recommendation,
        a.completed_at
      FROM attempts r
      JOIN workflow_jobs j ON (j.organization_id, j.repository_id, j.run_id) = (r.organization_id, r.repository_id, r.id)
      JOIN LATERAL (
        SELECT id, status, category, result, completed_at FROM failure_analyses a
        WHERE (a.organization_id, a.repository_id, a.run_id, a.job_id, a.input_digest) =
          (j.organization_id, j.repository_id, j.run_id, j.id, j.digest)
        ORDER BY a.version DESC LIMIT 1
      ) a ON a.status = 'completed'
      WHERE r.analyzable AND j.status = 'completed' AND j.conclusion = 'failure'
    ), signatures AS MATERIALIZED (
      SELECT r.repository_id, r.run_id, r.job_id, r.analysis_id, r.category, r.root_cause, s.kind, s.signature
      FROM retained r
      CROSS JOIN LATERAL (
        SELECT 'root_cause', LOWER(r.root_cause)
        UNION ALL
        SELECT DISTINCT 'error_code', matches.parts[1]
        FROM REGEXP_MATCHES(UPPER(r.root_cause),
          '\\m(TS[0-9]{4}|ERR_[A-Z0-9_]+|EACCES|ENOSPC|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT)\\M', 'g') matches(parts)
      ) s(kind, signature)
      WHERE s.signature IS NOT NULL
    )
  `;
}

export async function readFailureIntelligence(db: Reader, scope: Scope) {
  const [row] = await db.$queryRaw<{
    categories: { category: string; failedAttempts: number }[];
    rootCauses: StoredPattern[];
    recurring: StoredPattern[];
    insights: FailureInsight[];
    coverage: AnalysisCoverage[];
  }[]>`
    WITH ${failureSignatures(scope)}, frequency AS MATERIALIZED (
      SELECT repository_id, category, kind, signature,
        CASE WHEN kind = 'error_code' THEN signature ELSE MIN(root_cause) END AS label,
        COUNT(DISTINCT run_id) AS affected
      FROM signatures GROUP BY repository_id, category, kind, signature
    ), repeat_runs AS (
      SELECT s.repository_id, COUNT(DISTINCT s.run_id) AS affected
      FROM signatures s JOIN frequency f USING (repository_id, category, kind, signature)
      WHERE f.affected >= 2 GROUP BY s.repository_id
    ), analyzed AS (
      SELECT repository_id, COUNT(DISTINCT run_id) AS affected FROM retained GROUP BY repository_id
    ), categories AS (
      SELECT category, COUNT(DISTINCT run_id) AS affected FROM retained GROUP BY category
    ), last_per_attempt AS (
      SELECT DISTINCT ON (run_id) * FROM retained WHERE root_cause IS NOT NULL
      ORDER BY run_id, completed_at DESC NULLS LAST, job_id
    ), patterns AS (
      SELECT *, JSONB_BUILD_OBJECT('repositoryId', repository_id, 'category', category,
        'kind', kind, 'signature', label, 'failedAttempts', affected) AS result
      FROM frequency
    )
    SELECT
      COALESCE((SELECT JSONB_AGG(JSONB_BUILD_OBJECT('category', category, 'failedAttempts', affected)
        ORDER BY affected DESC, category) FROM categories), '[]'::jsonb) AS categories,
      COALESCE((SELECT JSONB_AGG(result ORDER BY affected DESC, repository_id, category, signature) FROM (
        SELECT * FROM patterns WHERE kind = 'root_cause' ORDER BY affected DESC, repository_id, category, signature LIMIT 30
      ) top), '[]'::jsonb) AS "rootCauses",
      COALESCE((SELECT JSONB_AGG(result ORDER BY affected DESC, repository_id, category, kind, signature) FROM (
        SELECT * FROM patterns WHERE affected >= 2 ORDER BY affected DESC, repository_id, category, kind, signature LIMIT 30
      ) top), '[]'::jsonb) AS recurring,
      COALESCE((SELECT JSONB_AGG(JSONB_BUILD_OBJECT('repositoryId', repository_id, 'runId', run_id,
        'category', category, 'rootCause', root_cause, 'recommendation', recommendation)
        ORDER BY completed_at DESC NULLS LAST, run_id) FROM (
        SELECT * FROM last_per_attempt ORDER BY completed_at DESC NULLS LAST, run_id LIMIT 8
      ) top), '[]'::jsonb) AS insights,
      COALESCE((SELECT JSONB_AGG(JSONB_BUILD_OBJECT('repositoryId', repository_id,
        'analyzedFailedAttempts', analyzed.affected, 'recurringFailedAttempts', COALESCE(repeat_runs.affected, 0)))
        FROM analyzed LEFT JOIN repeat_runs USING (repository_id)), '[]'::jsonb) AS coverage
  `;
  return row;
}

export function recurringAttemptsQuery(scope: Scope, pattern: RecurringFailureSelection, page: number, perPage: number) {
  const signature = pattern.kind === "root_cause"
    ? Prisma.sql`LOWER(BTRIM(REGEXP_REPLACE(${pattern.signature}, '[[:space:]]+', ' ', 'g')))`
    : Prisma.sql`UPPER(${pattern.signature})`;
  return Prisma.sql`
    WITH ${failureSignatures(scope)}, matching AS MATERIALIZED (
      SELECT run_id, job_id, analysis_id FROM signatures
      WHERE category = ${pattern.category} AND kind = ${pattern.kind} AND signature = ${signature}
    ), affected AS MATERIALIZED (
      SELECT DISTINCT a.id, a.occurred_at
      FROM attempts a JOIN matching m ON m.run_id = a.id
    ), summary AS (
      SELECT COUNT(*)::int AS total, MIN(occurred_at) AS first, MAX(occurred_at) AS last
      FROM affected HAVING COUNT(*) >= 2
    ), page AS (
      SELECT a.* FROM affected a CROSS JOIN summary
      ORDER BY a.occurred_at DESC, a.id DESC OFFSET ${(page - 1) * perPage} LIMIT ${perPage}
    ), details AS (
      SELECT p.id, p.occurred_at, JSONB_BUILD_OBJECT(
        'id', r.id, 'githubRunId', r.github_run_id::text, 'runAttempt', r.run_attempt,
        'workflowName', r.workflow_name, 'branch', r.branch, 'status', r.status,
        'conclusion', r.conclusion, 'occurredAt', TO_CHAR(p.occurred_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'jobs', (
          SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
            'id', j.id, 'name', j.name, 'logStatus', j.log_status, 'truncated', j.truncated,
            'analysis', JSONB_BUILD_OBJECT('id', a.id, 'version', a.version, 'confidence', a.confidence,
              'completedAt', TO_CHAR(a.completed_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              'rootCause', a.result->>'rootCause', 'explanation', a.result->>'explanation',
              'fixes', a.result->'fixes', 'evidence', a.result->'evidence', 'relatedErrors', a.result->'relatedErrors')
          ) ORDER BY j.github_job_id, j.id)
          FROM matching m
          JOIN workflow_jobs j ON j.id = m.job_id
          JOIN failure_analyses a ON a.id = m.analysis_id
          WHERE m.run_id = p.id
        )
      ) AS item FROM page p JOIN workflow_runs r ON r.id = p.id
    )
    SELECT COALESCE((SELECT total FROM summary), 0) AS total,
      (SELECT TO_CHAR(first, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') FROM summary) AS "firstOccurredAt",
      (SELECT TO_CHAR(last, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') FROM summary) AS "lastOccurredAt",
      COALESCE((SELECT JSONB_AGG(item ORDER BY occurred_at DESC, id DESC) FROM details), '[]'::jsonb) AS items
  `;
}

export async function readRecurringAttempts(db: Reader, scope: Scope, pattern: RecurringFailureSelection, page: number, perPage: number) {
  const [row] = await db.$queryRaw<{
    total: number;
    firstOccurredAt: string | null;
    lastOccurredAt: string | null;
    items: InvestigationAttempt[];
  }[]>(recurringAttemptsQuery(scope, pattern, page, perPage));
  return row;
}
