import { Router } from "express";
import type { PrismaClient } from "@devopsai/database";
import type { AnalyticsFilter, AnalyticsOverview, DailyExecutionStats, RecurringFailureInvestigation } from "@devopsai/shared";
import { analyticsWindow, investigationFilters, datesInWindow, executionStats, previousAnalyticsWindow, repositoryHealth, withPreventiveAction } from "./analytics-metrics.ts";
import { readFailureIntelligence, readPipeline, readRecurringAttempts } from "./analytics-queries.ts";

export function analyticsRouter(db: PrismaClient) {
  const router = Router();

  router.get("/recurring-failures/attempts", async (request, response) => {
    const selection = investigationFilters(request.query);
    if (!selection) {
      response.status(400).json({ error: "Invalid investigation filters" });
      return;
    }
    const { window, pattern, page, perPage } = selection;
    const organizationId: string = response.locals.organizationId;
    const result = await db.$transaction(async tx => {
      const repository = await tx.repository.findFirst({
        where: { id: window.repositoryId!, organizationId, disconnectedAt: null },
        select: { id: true, owner: true, name: true },
      });
      if (!repository) return;
      const detail = await readRecurringAttempts(tx, { ...window, organizationId }, pattern, page, perPage);
      return {
        filter: { from: window.from, to: window.to, repositoryId: repository.id },
        repository: { id: repository.id, name: repository.owner + "/" + repository.name },
        pattern, page, perPage, ...detail,
        nextPage: page * perPage < detail.total ? page + 1 : null,
      } satisfies RecurringFailureInvestigation;
    }, { isolationLevel: "RepeatableRead", timeout: 15_000 });
    if (!result) {
      response.status(404).json({ error: "Analytics repository not found" });
      return;
    }
    response.json(result);
  });

  const paths = ["/overview", "/pipelines", "/failure-trends", "/repository-health", "/recurring-failures", "/insights"];
  router.get(paths, async (request, response) => {
    const path = request.path.toLowerCase().replace(/\/$/, "");
    const { compare, ...filters } = request.query;
    const window = analyticsWindow(filters);
    const preceding = compare === "previous" && window ? previousAnalyticsWindow(window) : undefined;
    if (!window || (compare !== undefined && (path !== "/overview" || !preceding))) {
      response.status(400).json({ error: "Invalid analytics filters" });
      return;
    }

    const organizationId: string = response.locals.organizationId;
    const scope = { ...window, organizationId };
    const filter: AnalyticsFilter = { from: window.from, to: window.to, repositoryId: window.repositoryId };

    const result = await db.$transaction(async tx => {
      const skipRepositoryList = !filter.repositoryId && (path === "/pipelines" || path === "/failure-trends");
      const repositories = skipRepositoryList ? [] : await tx.repository.findMany({
        where: {
          organizationId, disconnectedAt: null,
          ...(path !== "/overview" && window.repositoryId !== null ? { id: window.repositoryId } : {}),
        },
        select: { id: true, owner: true, name: true },
        orderBy: [{ owner: "asc" }, { name: "asc" }, { id: "asc" }],
      });
      const options = repositories.map(repository => ({ id: repository.id, name: repository.owner + "/" + repository.name }));
      if (filter.repositoryId && !options.some(repository => repository.id === filter.repositoryId)) return;
      if (path === "/recurring-failures" || path === "/insights") {
        const intelligence = await readFailureIntelligence(tx, scope);
        if (path === "/insights") return { filter, insights: intelligence.insights };
        return {
          filter, categories: intelligence.categories,
          rootCauses: intelligence.rootCauses.map(withPreventiveAction),
          recurring: intelligence.recurring.map(withPreventiveAction),
        };
      }

      const pipeline = await readPipeline(tx, scope);
      const totals = executionStats(pipeline.totals);
      const days = new Map(pipeline.days.map(day => [day.date, day]));
      const daily: DailyExecutionStats[] = datesInWindow(window).map(date => {
        const { attempts = 0, succeeded = 0, failed = 0 } = days.get(date) ?? {};
        const decisive = succeeded + failed;
        return { date, attempts, succeeded, failed, successRate: decisive ? succeeded / decisive : null };
      });
      if (path === "/pipelines") return { filter, totals, daily };
      const intelligence = await readFailureIntelligence(tx, scope);
      if (path === "/failure-trends") {
        const analyzedFailedAttempts = intelligence.coverage.reduce((total, repo) => total + repo.analyzedFailedAttempts, 0);
        return {
          filter,
          failedAttempts: totals.failed,
          analyzedFailedAttempts,
          daily: daily.map(({ date, failed }) => ({ date, failed })),
          categories: intelligence.categories,
        };
      }

      const stats = new Map(pipeline.repositories.map(repository => [repository.repositoryId, repository]));
      const coverage = new Map(intelligence.coverage.map(repository => [repository.repositoryId, repository]));
      const health = options
        .filter(repository => !filter.repositoryId || repository.id === filter.repositoryId)
        .map(repository => repositoryHealth(repository, stats.get(repository.id), coverage.get(repository.id)));
      if (path === "/repository-health") return { filter, health };
      const comparison = preceding && {
        filter: { from: preceding.from, to: preceding.to, repositoryId: preceding.repositoryId },
        totals: executionStats((await readPipeline(tx, { ...preceding, organizationId })).totals),
      };
      return {
        filter, repositories: options, totals, daily, health, categories: intelligence.categories,
        recurring: intelligence.recurring.map(withPreventiveAction), insights: intelligence.insights, comparison,
      } satisfies AnalyticsOverview;
    }, { isolationLevel: "RepeatableRead", timeout: 15_000 });

    if (!result) {
      response.status(404).json({ error: "Analytics repository not found" });
      return;
    }
    response.json(result);
  });
  return router;
}
