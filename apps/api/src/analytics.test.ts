import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import { Prisma, PrismaClient } from "@devopsai/database";
import type { AnalyticsOverview, RepositoryHealth, RecurringFailureInvestigation } from "@devopsai/shared";
import { analyticsWindow, datesInWindow, executionStats, previousAnalyticsWindow, repositoryHealth } from "./analytics-metrics.ts";
import { recurringAttemptsQuery } from "./analytics-queries.ts";
import { createApp } from "./app.ts";
import { createRepositoryRouter } from "./repositories.ts";
import { createRepositoryStore } from "./repository-store.ts";

test("analytics validates UTC dates, bounded windows and single repository UUIDs", () => {
  const now = new Date("2026-05-15T12:00:00Z");
  const defaultWindow = analyticsWindow({}, now);
  assert.ok(defaultWindow);
  assert.deepEqual(defaultWindow, { from: "2026-04-16", to: "2026-05-15", end: "2026-05-16", recentFrom: "2026-05-09", repositoryId: null });
  assert.equal(datesInWindow(defaultWindow).length, 30);
  const repositoryId = randomUUID();
  const leap = analyticsWindow({ from: "2024-02-28", to: "2024-03-01", repositoryId: repositoryId.toUpperCase() }, now);
  assert.ok(leap);
  assert.equal(leap.repositoryId, repositoryId);
  assert.deepEqual(datesInWindow(leap), ["2024-02-28", "2024-02-29", "2024-03-01"]);
  assert.ok(analyticsWindow({ from: "2026-01-01", to: "2026-03-31" }, now));
  for (const query of [
    { from: "2026-01-01", to: "2026-04-01" }, { from: "2026-02-29", to: "2026-03-05" },
    { from: "2026-05-16", to: "2026-05-16" }, { from: "2026-05-12", to: "2026-05-11" },
    { from: "2026-05-02" }, { to: "2026-05-10" }, { from: ["2026-05-02"], to: "2026-05-10" },
    { repositoryId: [repositoryId, repositoryId] }, { repositoryId: "invalid" }, { organizationId: repositoryId },
  ]) assert.equal(analyticsWindow(query, now), undefined);
});

test("health uses measured rates, normalizes missing factors and leaves empty samples unscored", () => {
  const id = randomUUID();
  const repo = { id, name: "owner/repo" };
  assert.equal(repositoryHealth(repo).score, null);
  const stats = {
    repositoryId: id, completed: 6, succeeded: 3, failed: 2,
    recentSucceeded: 1, recentFailed: 1, workflowReliability: 0.75,
  };
  const coverage = { repositoryId: id, analyzedFailedAttempts: 2, recurringFailedAttempts: 1 };
  const health = repositoryHealth(repo, stats, coverage);
  assert.equal(health.score, 57);
  assert.equal(health.successRate, 0.6);
  assert.equal(health.recentFailureRate, 0.5);
  assert.equal(health.recurrenceRate, 0.5);
  assert.equal(repositoryHealth(repo, stats).score, 59);
  assert.equal(repositoryHealth(repo, { ...stats, failed: 0, recentFailed: 0, workflowReliability: 1 }).score, 100);
  const empty = executionStats({
    attempts: 2, completed: 1, succeeded: 0, failed: 0, durationSamples: 0,
    averageDurationSeconds: null, p95DurationSeconds: null,
  });
  assert.equal(empty.otherCompleted, 1);
  assert.equal(empty.successRate, null);
});

test("the previous analytics window is adjacent, equal in UTC days and keeps the repository", () => {
  const now = new Date("2026-05-15T12:00:00Z");
  const repositoryId = randomUUID();
  for (const [from, to, priorFrom, priorTo] of [
    ["2026-01-01", "2026-01-02", "2025-12-30", "2025-12-31"],
    ["2024-02-28", "2024-03-01", "2024-02-25", "2024-02-27"],
    ["2026-03-01", "2026-03-01", "2026-02-28", "2026-02-28"],
    ["2026-01-01", "2026-03-31", "2025-10-03", "2025-12-31"],
  ]) {
    const current = analyticsWindow({ from, to, repositoryId }, now);
    assert.ok(current);
    const previous = previousAnalyticsWindow(current);
    assert.ok(previous);
    assert.deepEqual([previous.from, previous.to, previous.end, previous.repositoryId], [priorFrom, priorTo, from, repositoryId]);
    assert.equal(datesInWindow(previous).length, datesInWindow(current).length);
  }
  const oldest = analyticsWindow({ from: "0001-01-01", to: "0001-01-01" }, now);
  assert.ok(oldest);
  assert.equal(previousAnalyticsWindow(oldest), undefined);
});

const datasourceUrl = process.env.DEVOPSAI_REPOSITORY_TEST_DATABASE_URL;

test("analytics HTTP reads aggregate observed attempts, deduplicate analyses and isolate tenants", { skip: !datasourceUrl }, async t => {
  const db = new PrismaClient({ datasourceUrl });
  const tenant = randomUUID();
  const otherTenant = randomUUID();
  const key = "9d".repeat(32);
  const router = createRepositoryRouter({
    GITHUB_OAUTH_GATEWAY_KEY: key, GITHUB_TOKEN_ENCRYPTION_KEY: key,
  }, createRepositoryStore(db), undefined, undefined, { db, key: Buffer.alloc(32) });
  const server = createApp(undefined, router).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/analytics/`;
  const dateQuery = "from=2026-05-09&to=2026-05-15";
  const scope = { organizationId: { in: [tenant, otherTenant] } };
  const get = (suffix: string, organization = tenant) => fetch(base + suffix, { headers: {
    "X-DevOpsAI-Gateway-Key": key, "X-DevOpsAI-Organization": organization,
  } });
  async function overview(query: string, organization = tenant): Promise<AnalyticsOverview> {
    const response = await get("overview?" + query, organization);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return response.json();
  }
  try {
    for (const id of [tenant, otherTenant]) {
      await db.organization.create({ data: { id, slug: id, name: "analytics fixture" } });
    }
    async function createRepo(organizationId: string, name: string, providerId: bigint, disconnected = false) {
      const account = await db.gitHubAccount.upsert({
        where: { organizationId_githubUserId: { organizationId, githubUserId: 1n } }, update: {},
        create: { organizationId, githubUserId: 1n, login: "fixture", encryptedAccessToken: "hidden-oauth-fixture" },
      });
      return db.repository.create({ data: { organizationId, githubAccountId: account.id, githubRepositoryId: providerId,
        owner: "test", name, isPrivate: true, disconnectedAt: disconnected ? new Date() : null } });
    }
    const primary = await createRepo(tenant, "primary", 1n);
    const quiet = await createRepo(tenant, "quiet", 2n);
    const disconnected = await createRepo(tenant, "disconnected", 3n, true);
    const crossTenant = await createRepo(otherTenant, "other-tenant", 1n);
    async function run(repository: typeof primary, day: number, providerId: bigint, conclusion: string | null,
      attempt = 1, workflow = 20n, started = true, duration = 60) {
      const date = new Date(Date.UTC(2026, 4, day, 10));
      return db.workflowRun.create({ data: {
        repositoryId: repository.id, organizationId: repository.organizationId,
        githubRunId: providerId, githubWorkflowId: workflow, runAttempt: attempt,
        status: conclusion ? "completed" : "in_progress", conclusion, headSha: "fixture",
        githubCreatedAt: attempt === 2 ? new Date("2026-05-01T00:00:00Z") : date,
        startedAt: started ? date : null, githubUpdatedAt: new Date(date.getTime() + duration * 1000),
      } });
    }
    const success = await run(primary, 9, 1n, "success");
    const first = await run(primary, 10, 2n, "failure", 1, 20n, true, 120);
    const retry = await run(primary, 11, 2n, "failure", 2, 21n, true, 180);
    await run(primary, 12, 3n, "cancelled", 1, 20n, false);
    await run(primary, 15, 4n, null);
    await run(primary, 16, 5n, "failure");
    await run(disconnected, 11, 6n, "success");
    const foreign = await run(crossTenant, 11, 2n, "failure");

    async function analyze(attempt: typeof success, providerId: bigint, options: { old?: boolean; category?: string; rootCause?: string } = {}) {
      const { organizationId, repositoryId, id: runId } = attempt;
      const job = await db.workflowJob.create({ data: {
        organizationId, repositoryId, runId, githubJobId: providerId,
        name: "unit tests", url: "fixture", status: "completed", conclusion: "failure",
        logStatus: "collected", encryptedLog: Buffer.from("hidden-encrypted-fixture"), digest: "current",
      } });
      const input = { organizationId, repositoryId, runId, jobId: job.id, category: options.category ?? "compilation",
        status: "completed", confidence: 0.9, completedAt: new Date("2026-05-15T13:00:00Z") };
      await db.failureAnalysis.create({ data: {
        ...input, inputDigest: "current", version: 2,
        result: { rootCause: options.rootCause ?? "Compiler found TS1234", fixes: [{ recommendation: "Run the type check", example: "hidden-fix-example" }],
          evidenceLines: [42], explanation: "hidden-evidence-field" },
      } });
      if (options.old) {
        await db.failureAnalysis.createMany({ data: [
          { ...input, inputDigest: "current", version: 1, category: "unknown", result: { rootCause: "Stale analysis version" } },
          { ...input, inputDigest: "old", version: 3, category: "unknown", result: { rootCause: "Stale analysis digest" } },
        ] });
      }
      return job;
    }
    await analyze(first, 1n, { old: true });
    await analyze(first, 2n, { rootCause: "COMPILER   FOUND TS1234" });
    await analyze(retry, 1n);
    await analyze(retry, 2n, { category: "test", rootCause: "Assertion failed" });
    await analyze(success, 1n, { rootCause: "Nonfailed-run analysis" });
    await analyze(foreign, 1n, { rootCause: "Other tenant diagnosis" });

    const paths = ["overview", "pipelines", "failure-trends", "repository-health", "recurring-failures", "insights"];
    for (const path of paths) {
      assert.equal((await fetch(base + path)).status, 403);
      assert.equal((await get(path + "?repositoryId=bad")).status, 400);
      assert.equal((await get(path + "?" + dateQuery + "&repositoryId=" + crossTenant.id)).status, 404);
      assert.equal((await get(path + "?" + dateQuery + "&repositoryId=" + disconnected.id)).status, 404);
      assert.equal((await get(path + "?" + dateQuery + "&repositoryId=" + primary.id)).status, 200);
    }
    assert.equal((await get("overview?" + dateQuery + "&repositoryId=" + primary.id + "&repositoryId=" + quiet.id)).status, 400);
    assert.equal((await get("overview?" + dateQuery + "&organizationId=" + otherTenant)).status, 400);
    const crossSite = await fetch(base + "overview", { headers: {
      "X-DevOpsAI-Gateway-Key": key, "X-DevOpsAI-Organization": tenant, "Sec-Fetch-Site": "cross-site",
    } });
    assert.equal(crossSite.status, 403);

    const data = await overview(dateQuery);
    assert.deepEqual(data.repositories.map(repo => repo.name), ["test/primary", "test/quiet"]);
    assert.deepEqual(data.totals, {
      attempts: 5, completed: 4, succeeded: 1, failed: 2, otherCompleted: 1, successRate: 1 / 3,
      durationSamples: 3, averageDurationSeconds: 120, p95DurationSeconds: 174,
    });
    assert.deepEqual(data.daily.map(day => day.failed), [0, 1, 1, 0, 0, 0, 0]);
    assert.deepEqual(data.categories, [{ category: "compilation", failedAttempts: 2 }, { category: "test", failedAttempts: 1 }]);
    assert.deepEqual(data.recurring.map(item => [item.kind, item.failedAttempts]), [["error_code", 2], ["root_cause", 2]]);
    assert.equal(data.recurring[0].signature, "TS1234");
    assert.equal(data.health[0].analyzedFailedAttempts, 2);
    assert.equal(data.health[0].recurringFailedAttempts, 2);
    assert.equal(data.health[0].workflowReliability, 0.25);
    assert.equal(data.health[1].score, null);
    assert.equal(data.insights.length, 2);
    const serialized = JSON.stringify(data);
    assert.doesNotMatch(serialized, /Other tenant|Stale analysis|Nonfailed-run|hidden-/);
    const recurrence = await (await get("recurring-failures?" + dateQuery)).json();
    assert.equal(recurrence.rootCauses.length, 2);
    assert.equal(recurrence.rootCauses[1].failedAttempts, 1);
    const empty = await overview(dateQuery + "&repositoryId=" + quiet.id);
    assert.equal(empty.totals.attempts, 0);
    assert.equal(empty.totals.successRate, null);
    assert.ok(empty.daily.every(day => day.attempts === 0));
    assert.deepEqual(empty.insights, []);
    assert.equal((await overview(dateQuery, otherTenant)).totals.failed, 1);

    await t.test("pipeline statistics expose UTC attempts, decisive outcomes and duration coverage", async () => {
      async function pipelines(query: string, organization = tenant) {
        const response = await get("pipelines?" + query, organization);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        return response.json();
      }
      const { filter, totals, daily } = data;
      assert.deepEqual(await pipelines(dateQuery), { filter, totals, daily });
      assert.deepEqual(daily.slice(0, 4), [
        { date: "2026-05-09", attempts: 1, succeeded: 1, failed: 0, successRate: 1 },
        { date: "2026-05-10", attempts: 1, succeeded: 0, failed: 1, successRate: 0 },
        { date: "2026-05-11", attempts: 1, succeeded: 0, failed: 1, successRate: 0 },
        { date: "2026-05-12", attempts: 1, succeeded: 0, failed: 0, successRate: null },
      ]);
      assert.equal((await pipelines(dateQuery, otherTenant)).totals.attempts, 1);
      assert.deepEqual(await pipelines(dateQuery + "&repositoryId=" + quiet.id), {
        filter: empty.filter, totals: empty.totals, daily: empty.daily,
      });
      assert.deepEqual(empty.totals, {
        attempts: 0, completed: 0, succeeded: 0, failed: 0, otherCompleted: 0, successRate: null,
        durationSamples: 0, averageDurationSeconds: null, p95DurationSeconds: null,
      });

      await run(primary, 20, 7n, "timed_out", 1, 20n, true, -1);
      await run(primary, 20, 8n, "startup_failure");
      await run(primary, 20, 9n, "cancelled", 1, 20n, true, 20);
      await run(primary, 20, 10n, "success", 1, 20n, true, 120);
      const pending = await run(primary, 21, 11n, null, 1, 20n, false);
      await db.workflowRun.update({ where: { id: pending.id }, data: {
        githubCreatedAt: null, createdAt: new Date("2026-05-21T00:00:00Z"),
      } });
      const outcomes = await pipelines("from=2026-05-20&to=2026-05-21&repositoryId=" + primary.id);
      assert.deepEqual(outcomes.totals, {
        attempts: 5, completed: 4, succeeded: 1, failed: 2, otherCompleted: 1, successRate: 1 / 3,
        durationSamples: 3, averageDurationSeconds: 67, p95DurationSeconds: 114,
      });
      assert.deepEqual(outcomes.daily, [
        { date: "2026-05-20", attempts: 4, succeeded: 1, failed: 2, successRate: 1 / 3 },
        { date: "2026-05-21", attempts: 1, succeeded: 0, failed: 0, successRate: null },
      ]);
      assert.equal((await get("pipelines?from=2026-05-21&to=2026-05-20")).status, 400);
    });

    await t.test("failure trends reconcile daily failures with distinct attempts covered by retained analysis", async () => {
      async function trends(query: string, organization = tenant) {
        const response = await get("failure-trends?" + query, organization);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        return response.json();
      }

      const baseline = await trends(dateQuery);
      assert.deepEqual(baseline, {
        filter: data.filter, failedAttempts: 2, analyzedFailedAttempts: 2,
        daily: data.daily.map(({ date, failed }) => ({ date, failed })),
        categories: [{ category: "compilation", failedAttempts: 2 }, { category: "test", failedAttempts: 1 }],
      });

      await run(primary, 12, 12n, "failure");
      const pending = await run(primary, 13, 13n, "failure");
      const pendingJob = await analyze(pending, 1n, { category: "environment" });
      await db.failureAnalysis.create({ data: {
        organizationId: tenant, repositoryId: primary.id, runId: pending.id, jobId: pendingJob.id,
        inputDigest: "current", version: 3, status: "pending",
      } });
      const filteredQuery = dateQuery + "&repositoryId=" + primary.id;
      const pipelinesResponse = await get("pipelines?" + filteredQuery);
      assert.equal(pipelinesResponse.status, 200);
      const pipelines: Pick<AnalyticsOverview, "filter" | "totals" | "daily"> = await pipelinesResponse.json();
      const result = await trends(filteredQuery);
      assert.deepEqual(result, {
        filter: pipelines.filter, failedAttempts: 4, analyzedFailedAttempts: 2,
        daily: pipelines.daily.map(({ date, failed }) => ({ date, failed })), categories: baseline.categories,
      });
      assert.deepEqual(result.daily.map((day: { failed: number }) => day.failed), [0, 1, 1, 1, 1, 0, 0]);
      assert.equal(result.failedAttempts, pipelines.totals.failed);

      await db.failureAnalysis.deleteMany({ where: { organizationId: tenant, runId: first.id } });
      assert.deepEqual(await trends(filteredQuery), {
        ...result, analyzedFailedAttempts: 1,
        categories: [{ category: "compilation", failedAttempts: 1 }, { category: "test", failedAttempts: 1 }],
      });
      assert.deepEqual(await trends(dateQuery + "&repositoryId=" + quiet.id), {
        filter: empty.filter, failedAttempts: 0, analyzedFailedAttempts: 0,
        daily: empty.daily.map(({ date, failed }) => ({ date, failed })), categories: [],
      });
      const limited = await trends(dateQuery, otherTenant);
      assert.equal(limited.failedAttempts, 1);
      assert.equal(limited.analyzedFailedAttempts, 1);
      assert.deepEqual(limited.categories, [{ category: "compilation", failedAttempts: 1 }]);
    });

    await t.test("recurring failures deduplicate attempts, detect secondary codes and respect retained scope", async recurringTest => {
      const range = "from=2026-05-24&to=2026-05-28";
      const query = range + "&repositoryId=" + primary.id;
      async function patterns(params: string, organization = tenant) {
        const response = await get("recurring-failures?" + params, organization);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        return response.json();
      }

      const earlier = await run(primary, 24, 14n, "failure");
      const later = await run(primary, 25, 14n, "failure", 2);
      const root = "Compiler found TS4321";
      const retainedWithExpiredLog = await analyze(earlier, 1n, { rootCause: root, old: true });
      await analyze(earlier, 2n, { rootCause: "\tCompiler\tFOUND  TS4321\n" });
      await analyze(earlier, 3n, { rootCause: "ERR_PNPM_FETCH_500 followed by ECONNRESET and ECONNRESET" });
      const laterRoot = await analyze(later, 1n, { rootCause: root });
      const laterCodes = await analyze(later, 2n, { rootCause: "ENOTFOUND followed by ECONNRESET" });
      const nullRoot = await analyze(earlier, 4n);
      await db.failureAnalysis.updateMany({ where: { jobId: nullRoot.id }, data: { result: { rootCause: null } } });
      await analyze(earlier, 5n, { rootCause: "  \t  " });
      await db.failureAnalysis.updateMany({ where: { jobId: retainedWithExpiredLog.id, inputDigest: "current", version: 2 },
        data: { result: { rootCause: root, explanation: "Retained diagnosis", evidence: [{ line: 42, text: "fixture evidence", step: "Compile" }],
          fixes: [{ recommendation: "Run the typecheck", verification: "Run CI" }] } } });


      await analyze(await run(quiet, 25, 20n, "failure"), 1n, { rootCause: root });
      await analyze(await run(crossTenant, 25, 20n, "failure"), 1n, { rootCause: root });
      await analyze(await run(disconnected, 25, 20n, "failure"), 1n, { rootCause: root });

      const scoped = await patterns(query);
      const { recurring } = scoped;
      assert.deepEqual(recurring.map(({ kind, signature, failedAttempts }: { kind: string; signature: string; failedAttempts: number }) =>
        [kind, signature.toUpperCase(), failedAttempts]), [
        ["error_code", "ECONNRESET", 2],
        ["error_code", "TS4321", 2],
        ["root_cause", root.toUpperCase(), 2],
      ]);
      assert.equal(scoped.rootCauses.length, 3);
      assert.deepEqual(scoped.categories, [{ category: "compilation", failedAttempts: 2 }]);
      assert.doesNotMatch(JSON.stringify(scoped), /Stale analysis|hidden-/);
      assert.deepEqual((await patterns(range)).recurring, recurring);
      assert.deepEqual((await patterns(range + "&repositoryId=" + quiet.id)).recurring, []);
      assert.deepEqual((await patterns(range, otherTenant)).recurring, []);
      assert.equal((await get("recurring-failures?" + range + "&repositoryId=" + disconnected.id)).status, 404);

      await recurringTest.test("investigation matches summary signatures, pages attempts and returns current retained jobs", async () => {
        const params = new URLSearchParams({ from: "2026-05-24", to: "2026-05-28",
          repositoryId: primary.id, category: "compilation", kind: "root_cause", signature: root });
        const endpoint = "recurring-failures/attempts?";
        async function detail(overrides: Record<string, string> = {}): Promise<RecurringFailureInvestigation> {
          const query = new URLSearchParams(params);
          for (const [key, value] of Object.entries(overrides)) query.set(key, value);
          const response = await get(endpoint + query);
          assert.equal(response.status, 200);
          assert.equal(response.headers.get("Cache-Control"), "no-store");
          return response.json();
        }
        assert.equal((await fetch(base + endpoint + params)).status, 403);
        for (const field of ["repositoryId", "category", "kind", "signature"]) {
          const missing = new URLSearchParams(params);
          missing.delete(field);
          assert.equal((await get(endpoint + missing)).status, 400);
        }
        for (const [key, value] of Object.entries({
          repositoryId: "bad", category: "invalid", kind: "other", signature: "x".repeat(701),
          page: "0", perPage: "101", from: "2026-02-30", to: "9999-01-01", organizationId: tenant,
        })) {
          const invalid = new URLSearchParams(params);
          invalid.set(key, value);
          assert.equal((await get(endpoint + invalid)).status, 400);
        }
        for (const id of [crossTenant.id, disconnected.id, randomUUID()]) {
          const unavailable = new URLSearchParams(params);
          unavailable.set("repositoryId", id);
          assert.equal((await get(endpoint + unavailable)).status, 404);
        }
        assert.equal((await get(endpoint + params + "&signature=other")).status, 400);
        const result = await detail({ perPage: "1" });
        assert.equal(result.total, 2);
        assert.equal(result.firstOccurredAt, "2026-05-24T10:00:00.000Z");
        assert.equal(result.lastOccurredAt, "2026-05-25T10:00:00.000Z");
        assert.equal(result.nextPage, 2);
        assert.deepEqual(result.items.map(item => item.id), [later.id]);
        assert.deepEqual(result.items[0].jobs.map(job => job.id), [laterRoot.id]);
        const second = await detail({ perPage: "1", page: "2", signature: "compiler   FOUND TS4321" });
        assert.equal(second.nextPage, null);
        assert.equal(second.items[0].id, earlier.id);
        assert.equal(second.items[0].jobs.length, 2);
        assert.ok(second.items[0].jobs.every(job => job.analysis.version === 2));
        assert.doesNotMatch(JSON.stringify(second), /hidden-encrypted|hidden-oauth|Stale analysis|inputDigest/);
        const beyond = await detail({ page: "3", perPage: "1" });
        assert.equal(beyond.total, 2);
        assert.deepEqual(beyond.items, []);
        assert.equal((await detail({ kind: "error_code", signature: "econnreset" })).items[0].jobs[0].id, laterCodes.id);
        const nonrecurring: Record<string, string>[] = [{ signature: "Compiler" }, { signature: "x' OR 1=1 --" }, { signature: "ENOTFOUND", kind: "error_code" },
          { repositoryId: quiet.id }, { from: "2026-05-25" }];
        for (const overrides of nonrecurring) {
          assert.equal((await detail(overrides)).total, 0);
        }
        await db.workflowJob.update({ where: { id: retainedWithExpiredLog.id }, data: { logStatus: "expired", encryptedLog: null } });
        const expired = (await detail()).items[1].jobs[0];
        assert.equal(expired.logStatus, "expired");
        assert.deepEqual(expired.analysis.evidence, [{ line: 42, text: "fixture evidence", step: "Compile" }]);
        assert.equal(expired.analysis.fixes?.[0].recommendation, "Run the typecheck");
        await db.failureAnalysis.create({ data: {
          organizationId: tenant, repositoryId: primary.id, runId: later.id, jobId: laterRoot.id,
          inputDigest: "current", version: 3, status: "pending",
        } });
        assert.equal((await detail()).total, 0);
        await db.failureAnalysis.deleteMany({ where: { jobId: laterRoot.id, version: 3 } });
      });

      await db.workflowJob.update({ where: { id: retainedWithExpiredLog.id }, data: { logStatus: "expired", encryptedLog: null } });
      assert.deepEqual(await patterns(query), scoped);
      await db.failureAnalysis.deleteMany({ where: { organizationId: tenant, jobId: laterRoot.id } });
      assert.deepEqual((await patterns(query)).recurring, [recurring[0]]);
      await db.workflowJob.update({ where: { id: laterCodes.id }, data: { digest: "changed" } });
      assert.deepEqual((await patterns(query)).recurring, []);
    });

    await t.test("repository health reconciles score components with outcomes, recency and retained coverage", async () => {
      const range = "from=2026-05-16&to=2026-05-31";
      const healthy = await createRepo(tenant, "healthy", 4n);
      const failing = await createRepo(tenant, "failing", 5n);
      const partial = await createRepo(tenant, "partial", 6n);
      const idle = await createRepo(tenant, "idle", 7n);
      const cancelled = await createRepo(tenant, "cancelled", 8n);

      await run(healthy, 18, 1n, "success");
      await run(healthy, 29, 2n, "cancelled");
      await run(cancelled, 29, 1n, "cancelled");
      await analyze(await run(failing, 27, 1n, "failure"), 1n);
      await analyze(await run(failing, 28, 2n, "failure"), 1n);

      await run(partial, 18, 1n, "success");
      await run(partial, 19, 2n, "success");
      const oldFailure = await run(partial, 20, 3n, "failure");
      await analyze(oldFailure, 1n);
      await run(partial, 24, 4n, "failure", 1, 21n);
      await run(partial, 25, 5n, "success");
      await analyze(await run(partial, 30, 6n, "failure", 1, 21n), 1n);

      async function health(query: string): Promise<{ filter: AnalyticsOverview["filter"]; health: RepositoryHealth[] }> {
        const response = await get("repository-health?" + query);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        return response.json();
      }

      const organization = await health(range);
      const forRepo = (id: string) => organization.health.find(repo => repo.id === id);
      assert.deepEqual(forRepo(healthy.id), {
        id: healthy.id, name: "test/healthy", score: 100, completed: 2, failed: 0,
        analyzedFailedAttempts: 0, recurringFailedAttempts: 0,
        successRate: 1, recentFailureRate: null, recurrenceRate: 0, workflowReliability: 1,
      });
      assert.deepEqual(forRepo(failing.id), {
        id: failing.id, name: "test/failing", score: 0, completed: 2, failed: 2,
        analyzedFailedAttempts: 2, recurringFailedAttempts: 2,
        successRate: 0, recentFailureRate: 1, recurrenceRate: 1, workflowReliability: 0,
      });
      const partialHealth = {
        id: partial.id, name: "test/partial", score: 39, completed: 6, failed: 3,
        analyzedFailedAttempts: 2, recurringFailedAttempts: 2,
        successRate: 0.5, recentFailureRate: 0.5, recurrenceRate: 1, workflowReliability: 0.375,
      };
      assert.deepEqual(forRepo(partial.id), partialHealth);
      const noDecisiveAttempts = {
        score: null, completed: 0, failed: 0, analyzedFailedAttempts: 0, recurringFailedAttempts: 0,
        successRate: null, recentFailureRate: null, recurrenceRate: null, workflowReliability: null,
      };
      assert.deepEqual(forRepo(idle.id), { ...noDecisiveAttempts, id: idle.id, name: "test/idle" });
      assert.deepEqual(forRepo(cancelled.id), { ...noDecisiveAttempts, id: cancelled.id, name: "test/cancelled", completed: 1 });
      assert.equal(forRepo(disconnected.id), undefined);
      assert.equal(forRepo(crossTenant.id), undefined);

      const query = range + "&repositoryId=" + partial.id;
      assert.deepEqual(await health(query), {
        filter: { from: "2026-05-16", to: "2026-05-31", repositoryId: partial.id }, health: [partialHealth],
      });
      assert.deepEqual((await overview(query)).health, [partialHealth]);
      await db.failureAnalysis.deleteMany({ where: { organizationId: tenant, runId: oldFailure.id } });
      assert.deepEqual((await health(query)).health, [{
        ...partialHealth, score: 59, analyzedFailedAttempts: 1, recurringFailedAttempts: 0, recurrenceRate: 0,
      }]);
      await db.failureAnalysis.deleteMany({ where: { organizationId: tenant, repositoryId: partial.id } });
      assert.deepEqual((await health(query)).health, [{
        ...partialHealth, score: 48, analyzedFailedAttempts: 0, recurringFailedAttempts: 0, recurrenceRate: null,
      }]);
    });

    await t.test("overview comparison uses adjacent UTC windows and the same repository and tenant", async () => {
      await run(primary, 1, 90n, "failure");
      await run(primary, 2, 91n, "success");
      await run(primary, 8, 92n, "failure", 1, 20n, true, 120);
      await run(quiet, 6, 93n, null);
      await run(crossTenant, 7, 94n, "failure");

      const selected = dateQuery + "&repositoryId=" + primary.id;
      const current = await overview(selected);
      assert.equal(Object.hasOwn(current, "comparison"), false);
      const compared = await overview(selected + "&compare=previous");
      assert.deepEqual(compared.totals, current.totals);
      assert.deepEqual(compared.comparison, {
        filter: { from: "2026-05-02", to: "2026-05-08", repositoryId: primary.id },
        totals: { attempts: 2, completed: 2, succeeded: 1, failed: 1, otherCompleted: 0,
          successRate: 0.5, durationSamples: 2, averageDurationSeconds: 90, p95DurationSeconds: 117 },
      });
      assert.equal((await overview(dateQuery + "&compare=previous")).comparison?.totals.attempts, 3);
      const pendingPrior = await overview(dateQuery + "&repositoryId=" + quiet.id + "&compare=previous");
      assert.equal(pendingPrior.totals.attempts, 0);
      assert.equal(pendingPrior.comparison?.totals.attempts, 1);
      assert.equal(pendingPrior.comparison?.totals.successRate, null);
      assert.equal(pendingPrior.comparison?.totals.averageDurationSeconds, null);
      const emptyPrior = await overview("from=2026-05-30&to=2026-05-31&repositoryId=" + quiet.id + "&compare=previous");
      assert.equal(emptyPrior.comparison?.totals.attempts, 0);
      assert.equal(emptyPrior.comparison?.totals.successRate, null);

      for (const suffix of ["overview?compare=other", "overview?compare=previous&compare=previous", "pipelines?compare=previous"]) {
        assert.equal((await get(suffix)).status, 400);
      }
      assert.equal((await get("overview?" + dateQuery + "&repositoryId=" + crossTenant.id + "&compare=previous")).status, 404);
    });

    await db.$executeRaw`
      INSERT INTO workflow_runs (id, organization_id, repository_id, github_run_id, run_attempt,
        status, conclusion, head_sha, github_created_at, updated_at)
      SELECT gen_random_uuid(), ${tenant}::uuid, ${primary.id}::uuid, n + 100, 1,
        'completed', 'success', 'fixture', timestamp '2026-05-10' - (n % 180) * interval '1 day', CURRENT_TIMESTAMP
      FROM generate_series(1, 12000) n
    `;
    await db.$executeRaw`ANALYZE workflow_runs`;
    const plan = await db.$queryRaw<{ "QUERY PLAN": string }[]>`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT COUNT(*) FROM workflow_runs
      WHERE organization_id = ${tenant}::uuid
        AND COALESCE(started_at, github_created_at, created_at) >= timestamp '2026-05-09'
        AND COALESCE(started_at, github_created_at, created_at) < timestamp '2026-05-16'
    `;
    assert.match(plan.map(row => row["QUERY PLAN"]).join("\n"), /Index (?:Only )?Scan.*workflow_runs_analytics_window/);
    const started = performance.now();
    const scale = await overview(dateQuery);
    t.diagnostic(`Overview for 12,000 added historical attempts returned in ${Math.round(performance.now() - started)} ms on the test host`);
    assert.ok(scale.totals.attempts > 100);
    await db.$executeRaw`
      INSERT INTO workflow_jobs (id, organization_id, repository_id, run_id, github_job_id, name,
        status, conclusion, url, log_status, digest)
      SELECT gen_random_uuid(), organization_id, repository_id, id, 1, 'fixture tests',
        'completed', 'failure', 'fixture', 'expired', 'scale-digest'
      FROM workflow_runs WHERE organization_id = ${tenant}::uuid AND repository_id = ${primary.id}::uuid
        AND github_run_id >= 101 AND github_run_id <= 1100
    `;
    await db.$executeRaw`
      UPDATE workflow_runs SET conclusion = 'failure'
      WHERE organization_id = ${tenant}::uuid AND repository_id = ${primary.id}::uuid
        AND github_run_id BETWEEN 101 AND 1100
    `;
    await db.$executeRaw`
      INSERT INTO failure_analyses (id, organization_id, repository_id, run_id, job_id, input_digest,
        version, status, category, confidence, result, completed_at)
      SELECT gen_random_uuid(), organization_id, repository_id, run_id, id, digest, 1,
        'completed', 'test', 0.8, '{"rootCause":"Scale fixture assertion"}'::jsonb, CURRENT_TIMESTAMP
      FROM workflow_jobs WHERE organization_id = ${tenant}::uuid AND digest = 'scale-digest'
    `;
    await db.$executeRaw`ANALYZE workflow_runs`;
    await db.$executeRaw`ANALYZE workflow_jobs`;
    await db.$executeRaw`ANALYZE failure_analyses`;
    const window = analyticsWindow({ from: "2026-02-11", to: "2026-05-10", repositoryId: primary.id })!;
    const investigationPlan = await db.$queryRaw<{ "QUERY PLAN": string }[]>(Prisma.sql`
      EXPLAIN (ANALYZE, BUFFERS) ${recurringAttemptsQuery({ ...window, organizationId: tenant },
        { category: "test", kind: "root_cause", signature: "Scale fixture assertion" }, 1, 10)}
    `);
    t.diagnostic(investigationPlan.map(row => row["QUERY PLAN"]).join("\n"));
    const investigationStart = performance.now();
    const response = await get("recurring-failures/attempts?from=2026-02-11&to=2026-05-10&repositoryId=" +
      primary.id + "&category=test&kind=root_cause&signature=Scale+fixture+assertion&perPage=10");
    assert.equal(response.status, 200);
    const investigation: RecurringFailureInvestigation = await response.json();
    t.diagnostic(`Investigation returned ${investigation.items.length} of ${investigation.total} matching attempts in ${Math.round(performance.now() - investigationStart)} ms with 12,000 historical attempts and 1,000 retained analyses`);
    assert.ok(investigation.total > 400);
    assert.equal(investigation.items.length, 10);
    assert.equal(investigation.nextPage, 2);

  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.failureAnalysis.deleteMany({ where: scope });
    await db.workflowJob.deleteMany({ where: scope });
    await db.workflowRun.deleteMany({ where: scope });
    await db.repository.deleteMany({ where: scope });
    await db.gitHubAccount.deleteMany({ where: scope });
    await db.organization.deleteMany({ where: { id: { in: [tenant, otherTenant] } } });
    await db.$disconnect();
  }
});
