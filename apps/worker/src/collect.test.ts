import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, randomBytes } from "node:crypto";
import { actions } from "./actions.ts";
import { download, logLimit, seal } from "./collect.ts";

const location = "https://productionresultssa1.blob.core.windows.net/log?sig=fixture";
const redirect = (target = location) => actions("a","b","secret",async () => Response.redirect(target,302));
test("bounded stream cancels overflow and strips authorization on download",async () => {
  let cancelled = false;
  const result = await download(redirect(),1n,async (_, init) => {
    assert.equal(init?.headers,undefined);
    assert.equal(init?.redirect,"manual");
    return new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(8192));},cancel(){cancelled=true;}}));
  });
  assert.equal(result.data.length,logLimit);
  assert.ok(result.truncated && cancelled);
});
test("blocks unsafe hosts, credentials, ports and additional redirects",async () => {
  for (const target of ["https://127.0.0.1",location.replace("https","http"),location.replace("net/","net.evil/"),
    location.replace("net/","net:81/"),location.replace("//","//user@")])
    await assert.rejects(download(redirect(target),1n,async()=>assert.fail()),/unsafe_redirect/);
  await assert.rejects(download(redirect(),1n,async()=>Response.redirect(location,302)),/download_failed/);
});
test("classifies expired signed URLs and missing logs",async () => {
  for(const status of [403,404,410])
    await assert.rejects(download(redirect(),1n,async()=>new Response(null,{status})),
      {message: status===403?"expired_link":"unavailable",retry: status===403});
});
test("encrypted logs authenticate tenant and job and retain exact bytes",()=>{
  const key=randomBytes(32), data=Buffer.from("untrusted\0$(exit 1)");
  const {encryptedLog:b}=seal(data,key,"org","job");
  assert.ok(!Buffer.from(b).includes(data));
  function open(org:string,id:string){
    const cipher=createDecipheriv("aes-256-gcm",key,b.slice(0,12));
    cipher.setAAD(Buffer.from(JSON.stringify(["job-log-v1",org,id])));
    cipher.setAuthTag(b.slice(-16));
    return Buffer.concat([cipher.update(b.slice(12,-16)),cipher.final()]);
  }
  assert.deepEqual(open("org","job"),data);
  assert.throws(()=>open("other","job"));
  assert.throws(()=>open("org","other"));
});
test("direct text logs at the exact byte cap are complete",async()=>{
  const source=Buffer.alloc(logLimit,42);
  const log=await download(actions("a","b","fixture",async()=>new Response(source)),5n);
  assert.equal(log.truncated,false);
  assert.deepEqual(log.data,source);
});
