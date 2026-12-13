import { Router } from "express";
import type { PrismaClient } from "@devopsai/database";
import { uuid } from "./gateway-organization.ts";

const logFields = { id:true, logStatus:true, logError:true, collectAt:true, collectedAt:true,
  logBytes:true, truncated:true, digest:true } as const;
const serialize = (data: unknown) => JSON.parse(JSON.stringify(data, (_, value) =>
  typeof value === "bigint" ? value.toString() : value));

export function monitoringRouter(db: PrismaClient) {
  const router = Router({ mergeParams: true });
  router.get(["/status", "/runs", "/runs/:runId", "/runs/:runId/jobs", "/runs/:runId/jobs/:jobId/log"],
    async (req, res) => {
      const { id, runId, jobId } = req.params as Record<string,string>;
      const { page = "1", perPage = "30" } = req.query;
      if (![id,runId,jobId].every(x=>x===undefined || uuid.test(x)) || !id ||
          typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page) ||
          typeof perPage !== "string" || !/^[1-9]\d?$|^100$/.test(perPage) ||
          Object.keys(req.query).some(k=>!["page","perPage"].includes(k))) {
        res.status(400).json({error:"Invalid monitoring request"});
        return;
      }
      const organizationId: string = res.locals.organizationId;
      const scope = { organizationId, repositoryId: id };
      const active = { id, organizationId, disconnectedAt: null };
      const missing = () => res.status(404).json({error:"Monitoring resource not found"});
      const repo = await db.repository.findFirst({where:active,
        select:{discoverAt:true,discoveryPage:true,discoveryError:true}});
      if (!repo) return missing();
      const where = { ...scope, repository:active };
      const take = Number(perPage);
      const paging = { skip:(Number(page)-1)*take,take:take+1 };
      const list = (rows: unknown[]) => res.json(serialize({items:rows.slice(0,take),
        page:Number(page),perPage:take,nextPage:rows.length>take?Number(page)+1:null}));
      if (req.path.replace(/\/$/,"").toLowerCase()==="/status") {
        const logs = await db.workflowJob.groupBy({by:["logStatus"],where:{...scope,run:{repository:active}},_count:true});
        const monitoring = await db.workflowRun.count({where:{...where,monitorAt:{not:null}}});
        return res.json({...repo,monitoring,logs,enabled:process.env.ACTIONS_MONITORING_ENABLED === "true"});
      }
      if (!runId) return list(await db.workflowRun.findMany({where,...paging,
        orderBy:[{githubCreatedAt:"desc"},{runAttempt:"desc"},{id:"desc"}]}));
      const run = await db.workflowRun.findFirst({where:{...where,id:runId}});
      if (!run) return missing();
      if (!jobId && !/\/jobs\/?$/i.test(req.path)) return res.json(serialize(run));
      const job = {...scope,runId,run:{repository:active}};
      if (!jobId) return list(await db.workflowJob.findMany({where:job,...paging,orderBy:{githubJobId:"asc"},
        select:{...logFields,githubJobId:true,name:true,status:true,conclusion:true,startedAt:true,completedAt:true,url:true}}));
      const metadata = await db.workflowJob.findFirst({where:{...job,id:jobId},select:logFields});
      return metadata ? res.json(metadata) : missing();
    });
  return router;
}
