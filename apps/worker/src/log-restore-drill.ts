import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PrismaClient } from "@devopsai/database";
import { LogKeyUnavailable, openLog, seal } from "./log-crypto.ts";
import { rotateLogBatch } from "./log-lifecycle.ts";

function fixtureDatabase(url: string | undefined) {
  assert(url && /^postgresql:\/\/postgres:[a-f\d]+@127\.0\.0\.1:\d+\/postgres$/.test(url), "Expected disposable loopback database");
  return url;
}

function docker(container: string, args: string[], input: number | "ignore", output: number | "ignore") {
  assert.match(container, /^[a-f\d]{12,64}$/);
  return new Promise<void>((resolve, reject) => {
    const child = spawn("docker", ["exec", ...(input === "ignore" ? [] : ["-i"]), container, ...args],
      { stdio: [input, output, "inherit"] });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolve() : reject(new Error("Backup or restore failed")));
  });
}

test("PostgreSQL backup restores legacy and current excerpts, then permits key retirement", { timeout: 120000 }, async () => {
  const source = fixtureDatabase(process.env.DEVOPSAI_DRILL_SOURCE_URL);
  const destination = fixtureDatabase(process.env.DEVOPSAI_DRILL_TARGET_URL);
  const sourceContainer = process.env.DEVOPSAI_DRILL_SOURCE_CONTAINER ?? "";
  const targetContainer = process.env.DEVOPSAI_DRILL_TARGET_CONTAINER ?? "";
  assert.notEqual(new URL(source).port, new URL(destination).port);
  assert.notEqual(sourceContainer, targetContainer);
  const from = new PrismaClient({ datasourceUrl: source });
  const to = new PrismaClient({ datasourceUrl: destination });
  const directory = await mkdtemp(join(tmpdir(), "devopsai-restore-"));
  const archive = join(directory, "staging.dump");
  const legacy = randomBytes(32);
  const currentOnly = { writeId: "current", keys: new Map([["current", randomBytes(32)]]) };
  const ring = { ...currentOnly, keys: new Map([...currentOnly.keys, ["legacy", legacy]]) };
  try {
    const empty = await to.$queryRaw<{ empty: boolean }[]>`SELECT to_regclass('public.workflow_jobs') IS NULL AS empty`;
    assert(empty[0].empty);
    assert.equal(await from.workflowJob.count(), 0);
    const org = await from.organization.create({ data: { slug: "restore-drill", name: "restore fixture" } });
    const account = await from.gitHubAccount.create({ data: { organizationId: org.id, githubUserId: 1n,
      login: "fixture", encryptedAccessToken: "fixture" } });
    const repo = await from.repository.create({ data: { organizationId: org.id, githubAccountId: account.id,
      owner: "fixture", name: "repo", githubRepositoryId: 2n, isPrivate: true } });
    const scope = { organizationId: org.id, repositoryId: repo.id };
    const run = await from.workflowRun.create({ data: { ...scope, githubRunId: 3n, runAttempt: 1,
      status: "completed", conclusion: "failure", headSha: "c".repeat(40) } });
    const fixtures = [Buffer.from("legacy synthetic excerpt"), Buffer.from("versioned synthetic excerpt")];
    const jobs = await Promise.all(fixtures.map(async (plain, index) => {
      const job = await from.workflowJob.create({ data: { ...scope, runId: run.id, githubJobId: BigInt(index + 4),
        name: "fixture", url: "fixture", status: "completed", conclusion: "failure" } });
      const envelope = seal(plain, index === 0 ? legacy : ring, org.id, job.id);
      return from.workflowJob.update({ where: { id: job.id }, data: {
        ...envelope, logKeyId: index === 0 ? null : envelope.logKeyId, logStatus: "collected", collectedAt: new Date(),
      } });
    }));

    const dumpFd = openSync(archive, "wx", 0o600);
    try {
      await docker(sourceContainer, ["pg_dump", "-U", "postgres", "-d", "postgres", "-Fc", "--no-owner", "--no-acl"], "ignore", dumpFd);
    } finally { closeSync(dumpFd); }
    const info = await stat(archive);
    assert.equal(info.mode & 0o777, 0o600);
    assert(info.size > 0);

    const restoreFd = openSync(archive, "r");
    try {
      await docker(targetContainer, ["pg_restore", "-U", "postgres", "-d", "postgres", "--exit-on-error",
        "--single-transaction", "--no-owner", "--no-acl"], restoreFd, "ignore");
    } finally { closeSync(restoreFd); }

    async function verify(index: number, key: typeof ring) {
      const original = jobs[index];
      const row = await to.workflowJob.findUniqueOrThrow({ where: { id: original.id } });
      assert.equal(row.organizationId, org.id);
      assert.equal(row.digest, original.digest);
      assert.equal(row.logBytes, original.logBytes);
      assert.deepEqual(openLog(row.encryptedLog!, key, org.id, row.id, row.logBytes!, row.digest!, row.logKeyId), fixtures[index]);
      return row;
    }
    const restoredLegacy = await verify(0, ring);
    await verify(1, ring);
    assert.throws(() => openLog(restoredLegacy.encryptedLog!, currentOnly, org.id, restoredLegacy.id,
      restoredLegacy.logBytes!, restoredLegacy.digest!, restoredLegacy.logKeyId), LogKeyUnavailable);
    assert.equal((await rotateLogBatch(to, ring)).rotated, 1);
    assert.equal((await verify(0, currentOnly)).logKeyId, "current");
    await verify(1, currentOnly);
    assert.equal((await from.workflowJob.findUniqueOrThrow({ where: { id: restoredLegacy.id } })).logKeyId, null);
  } finally {
    await from.$disconnect();
    await to.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
