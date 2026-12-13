import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { PrismaClient } from "@devopsai/database";
import { createApp } from "./app.ts";
import { createRepositoryRouter } from "./repositories.ts";
import { createRepositoryStore } from "./repository-store.ts";

const datasourceUrl = process.env.DEVOPSAI_REPOSITORY_TEST_DATABASE_URL;
test("monitoring API scopes all resources and omits encrypted bytes", { skip: !datasourceUrl }, async () => {
  const db = new PrismaClient({datasourceUrl});
  const organizationId = randomUUID();
  const key = "ab".repeat(32);
  const config = { GITHUB_OAUTH_GATEWAY_KEY:key,GITHUB_TOKEN_ENCRYPTION_KEY:key };
  const router = createRepositoryRouter(config,createRepositoryStore(db),undefined,undefined,{db,key:Buffer.alloc(32)});
  const server = createApp(undefined,router).listen(0,"127.0.0.1");
  await once(server,"listening");
  const addr = server.address();
  assert.ok(addr && typeof addr!=="string");
  try {
    await db.organization.create({data:{id:organizationId,slug:organizationId,name:"test"}});
    const account=await db.gitHubAccount.create({data:{organizationId,login:"user",githubUserId:1n,encryptedAccessToken:"secret"}});
    const repo=await db.repository.create({data:{organizationId,owner:"a",name:"b",githubAccountId:account.id,githubRepositoryId:2n,isPrivate:false}});
    const scope={organizationId,repositoryId:repo.id};
    const run=await db.workflowRun.create({data:{...scope,githubRunId:3n,runAttempt:1,status:"completed",headSha:"a".repeat(40)}});
    const job=await db.workflowJob.create({data:{...scope,runId:run.id,githubJobId:4n,name:"CI",url:"fixture",
      status:"completed",logStatus:"collected",encryptedLog:Buffer.from("private")}});
    const base="http://127.0.0.1:"+addr.port+"/api/repositories/"+repo.id+"/monitoring/";
    const get=(path:string,tenant=organizationId)=>fetch(base+path,{headers:{
      "X-DevOpsAI-Gateway-Key":key,"X-DevOpsAI-Organization":tenant}});
    const path="runs/"+run.id;
    assert.equal((await fetch(base+"runs")).status,403);
    assert.equal((await get("runs?page=-1")).status,400);
    for(const suffix of ["status","runs?perPage=1",path,path+"/jobs",path+"/jobs/"+job.id+"/log"]){
      assert.equal((await get(suffix,randomUUID())).status,404);
      const response=await get(suffix);
      assert.equal(response.status,200);
      assert.doesNotMatch(await response.text(),/encrypted|secret|private/i);
    }
    assert.equal((await (await get(path+"/jobs")).json()).items[0].githubJobId,"4");
    await db.repository.update({where:{id:repo.id},data:{disconnectedAt:new Date()}});
    assert.equal((await get(path)).status,404);
  } finally {
    server.close();
    await db.workflowJob.deleteMany({where:{organizationId}});
    await db.workflowRun.deleteMany({where:{organizationId}});
    await db.repository.deleteMany({where:{organizationId}});
    await db.gitHubAccount.deleteMany({where:{organizationId}});
    await db.organization.deleteMany({where:{id:organizationId}});
    await db.$disconnect();
  }
});
