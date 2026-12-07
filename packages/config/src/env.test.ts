import assert from "node:assert/strict";
import { test } from "node:test";
import { apiEnv, workerEnv } from "./env.ts";

test("API defaults to loopback and accepts a valid port override", () => {
  assert.deepEqual(apiEnv({}), { API_HOST: "127.0.0.1", API_PORT: 4000 });
  assert.equal(apiEnv({ API_PORT: "65535" }).API_PORT, 65535);
});

test("invalid configuration identifies the variable without disclosing its value", () => {
  assert.throws(() => apiEnv({ API_PORT: "65536" }), /^Error: Invalid environment variables: API_PORT$/);
  assert.throws(() => workerEnv({ REDIS_URL: "https://secret@example.org" }),
    /^Error: Invalid environment variables: REDIS_URL$/);
  assert.throws(() => workerEnv({}), /REDIS_URL/);
});

test("worker accepts Redis and Redis TLS URLs", () => {
  for (const protocol of ["redis", "rediss"]) {
    const url = `${protocol}://localhost:6379/1`;
    assert.equal(workerEnv({ REDIS_URL: url }).REDIS_URL, url);
  }
});
