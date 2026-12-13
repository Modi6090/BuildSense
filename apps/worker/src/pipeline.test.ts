import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Redis } from "ioredis";
import { PrismaClient } from "@devopsai/database";
import { encryptGitHubToken } from "@devopsai/config";
import { pipelineKeys, schedule, startPipeline } from "./pipeline.ts";
import { connection } from "./actions.ts";

const datasourceUrl = process.env.DEVOPSAI_QUEUE_TEST_DATABASE_URL;
const redisUrl = process.env.DEVOPSAI_QUEUE_TEST_REDIS_URL;
test("monitoring is opt-in and requires independent keys",()=>{
  assert.equal(pipelineKeys({}),undefined);
  assert.throws(()=>pipelineKeys({ACTIONS_MONITORING_ENABLED:"true",ACTIONS_LOG_KEY:"a".repeat(64),
    GITHUB_TOKEN_ENCRYPTION_KEY:"a".repeat(64)}));
});
test("pipeline retries discovery, survives repeated scheduling and preserves reruns and encrypted logs",
  {skip: !datasourceUrl || !redisUrl,timeout:60000}, async () => {
  const db = new PrismaClient({datasourceUrl});
  const redis = new Redis(redisUrl!);
  const consumer = redis.duplicate({maxRetriesPerRequest:null});
  const keys = {token:randomBytes(32),storage:randomBytes(32)};
  const organizationId = randomUUID();
  const identity = {organizationId,githubUserId:42n};
  const settings = {interval:500,attempts:3,backoff:50};
  const url = "https://github.com/a/b/actions/runs/12";
  const run = {id:12,workflow_id:21,name:"CI",event:"push",head_branch:"main",head_sha:"a".repeat(40),
    repository:{id:1,full_name:"a/b"},html_url:url,status:"completed",created_at:"2026-01-01T00:00:00Z",
    updated_at:"2026-01-01T00:00:10Z"};
  let calls=0,downloads=0;
  const fetcher:typeof fetch=async input=>{
    const path=String(input);
    if(path.includes("/runs?")){
      if(++calls===1)return new Response(null,{status:503});
      return Response.json({workflow_runs:[{...run,run_attempt:1,conclusion:"failure"},{...run,run_attempt:2,conclusion:"cancelled"}]});
    }
    if(path.endsWith("/logs")){
      downloads++;
      return path.endsWith("102/logs")?new Response(null,{status:410}):new Response("test log");
    }
    const attempt=path.includes("attempts/1")?1:2;
    const conclusion=attempt===1?"failure":"cancelled";
    if(path.includes("/jobs?"))return Response.json({jobs:[{id:100+attempt,run_id:12,run_attempt:attempt,
      name:"test",status:"completed",conclusion,html_url:url+"/job/"+(100+attempt)}]});
    return Response.json({...run,run_attempt:attempt,conclusion});
  };
  const pipeline=startPipeline(db,redis,consumer,keys,settings,()=>{},fetcher);
  try{
    await pipeline.worker.pause();
    await db.organization.create({data:{id:organizationId,slug:organizationId,name:"fixture"}});
    const account=await db.gitHubAccount.create({data:{...identity,login:"test",encryptedAccessToken:encryptGitHubToken("fixture",keys.token,identity)}});
    const repo=await db.repository.create({data:{organizationId,githubAccountId:account.id,owner:"a",name:"b",githubRepositoryId:1n,isPrivate:false}});
    await assert.rejects(connection(db,{organizationId:randomUUID(),repositoryId:repo.id},keys.token),/disconnected/);
    await Promise.all([schedule(db,pipeline.queue,settings),schedule(db,pipeline.queue,settings)]);
    // Simulate a lost queue entry before the consumer claims it.
    const waiting = await pipeline.queue.getJob("discover-" + repo.id);
    assert.ok(waiting);
    await waiting.remove();
    await schedule(db,pipeline.queue,settings);
    assert.ok(await pipeline.queue.getJob("discover-" + repo.id));
    await pipeline.worker.resume();
    const until=Date.now()+30000;
    while(Date.now()<until && await db.workflowJob.count({where:{organizationId,logStatus:{in:["collected","unavailable"]}}})!==2)await delay(100);
    await schedule(db,pipeline.queue,settings);
    const jobs=await db.workflowJob.findMany({where:{organizationId},orderBy:{githubJobId:"asc"}});
    assert.equal(jobs.length,2);
    assert.equal(jobs[0].logBytes,8);
    assert.equal(jobs[0].encryptedLog?.length,36);
    assert.equal(jobs[1].logStatus,"unavailable");
    assert.equal(await db.workflowRun.count({where:{organizationId}}),2);
    assert.equal(downloads,2);
    assert.equal(calls,2);
  }finally{
    await pipeline.close();
    redis.disconnect();consumer.disconnect();
    await db.workflowJob.deleteMany({where:{organizationId}});
    await db.workflowRun.deleteMany({where:{organizationId}});
    await db.repository.deleteMany({where:{organizationId}});
    await db.gitHubAccount.deleteMany({where:{organizationId}});
    await db.organization.deleteMany({where:{id:organizationId}});
    await db.$disconnect();
  }
});
