import assert from "node:assert/strict";
import { test } from "node:test";
import { actions, readRun } from "./actions.ts";

const run = { id: 11, workflow_id: 12, event: "push", name: "CI", head_branch: "main", head_sha: "a".repeat(40),
  status: "queued", conclusion: null, run_attempt: 1, html_url: "https://github.com/a/b/actions/runs/11",
  created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", repository: { id: 3, full_name: "a/b" } };
test("discovery validates repository identity and fixed origin pagination", async () => {
  const client = actions("a","b","fixture",async (url, init) => {
    assert.equal(String(url),"https://api.github.com/repos/a/b/actions/runs?per_page=30&page=2");
    assert.equal(init?.redirect,"manual");
    return Response.json({workflow_runs:[run]}, {headers:{link:'<https://bad.test>; rel="next"'}});
  });
  assert.equal((await client.json("runs", 2)).more,true);
  assert.equal(readRun(run,"a/b",3n).metadata.githubWorkflowId,12n);
  assert.throws(() => readRun(run,"a/b",4n));
  await assert.rejects(client.json("runs",0));
});
test("GitHub errors classify revoked, denied, unavailable and retryable responses", async () => {
  for(const [status,code] of [[401,"revoked"],[403,"permission"],[404,"unavailable"],[429,"rate_limited"],[503,"provider"]] as const)
    await assert.rejects(actions("a","b","fixture",async()=>new Response(null,{status})).json("runs"),new RegExp(code));
});

import { readJob } from "./monitor.ts";
test("ties failed and cancelled jobs to the requested attempt and rejects cross-run data", () => {
  for (const conclusion of ["failure","cancelled"]) {
    const job = { id: 7, run_id: 11, run_attempt: 2, name: "build", status: "completed", conclusion,
      html_url: run.html_url + "/job/7" };
    assert.equal(readJob(job,11n,2,"a/b").conclusion,conclusion);
    assert.throws(()=>readJob(job,11n,1,"a/b"));
    assert.throws(()=>readJob(job,12n,2,"a/b"));
    assert.throws(()=>readJob(job,11n,2,"a/c"));
  }
});
test("preserves active status, completion, cancellation and rerun identity", () => {
  for (const [status,conclusion] of [["queued",null],["in_progress",null],["completed","cancelled"],["completed","failure"]]) {
    const item = readRun({...run,status,conclusion,run_attempt:2},"a/b",3n);
    assert.equal(item.snapshot.workflow_run.run_attempt,2);
    assert.equal(item.snapshot.workflow_run.conclusion,conclusion);
  }
});
test("honours rate reset and retry-after without exposing upstream diagnostics",async()=>{
  const client=actions("a","b","fixture",async()=>new Response("private",{status:403,
    headers:{"retry-after":"180","x-ratelimit-remaining":"0"}}));
  await assert.rejects(client.json("runs"),{message:"rate_limited",retry:true,wait:180000});
});
