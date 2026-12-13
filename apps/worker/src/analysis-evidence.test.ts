import assert from "node:assert/strict";
import { test } from "node:test";
import { seal } from "./collect.ts";
import { extractEvidence, openLog, redact } from "./analysis/evidence.ts";

test("Phase 3 log envelopes are authenticated and bound to tenant and job", () => {
  const key = Buffer.alloc(32, 7);
  const data = Buffer.from("example error");
  const { encryptedLog, digest, logBytes } = seal(data, key, "org", "job");
  assert.deepEqual(openLog(encryptedLog, key, "org", "job", logBytes, digest), data);
  assert.throws(() => openLog(encryptedLog, key, "other", "job", logBytes, digest));
  assert.throws(() => openLog(encryptedLog, key, "org", "job", logBytes, "bad"));
  encryptedLog[12] ^= 1;
  assert.throws(() => openLog(encryptedLog, key, "org", "job", logBytes, digest));
});

test("evidence preserves step, original line numbers and bounded context after redaction", () => {
  const evidence = extractEvidence(Buffer.from([
    "2026-12-13T00:00:00.123Z ##[group]Run pnpm test",
    "PASSWORD='secret value'",
    "\x1b[31m##[error] Test failed\x1b[0m",
    "at tests/fixture.ts:19",
    "https://example.test/path?signature=opaque",
    "Final partial error",
  ].join("\n")), true);
  assert.equal(evidence.primary, 3);
  assert.equal(evidence.lines.find(line => line.line === 3)?.step, "pnpm test");
  assert.match(JSON.stringify(evidence), /fixture\.ts:19/);
  assert.doesNotMatch(JSON.stringify(evidence), /secret value|opaque|Final partial|\x1b/);
  assert.equal(evidence.truncated, true);
});

test("redacts keys, auth headers, URLs and recognizable tokens", () => {
  const cleaned = redact("-----BEGIN PRIVATE KEY-----\nkeydata\n-----END PRIVATE KEY-----\nAuthorization: Bearer authdata\npostgresql://user:databasepw@host/db\nghp_1234567890 x@example.org");
  assert.doesNotMatch(cleaned, /authdata|databasepw|keydata|1234567890|example\.org/);
  const many = Buffer.from("error here\n".repeat(30000));
  assert(extractEvidence(many, false).lines.length <= 30);
  assert.equal(extractEvidence(Buffer.from("ordinary output"), false).primary, null);
});
