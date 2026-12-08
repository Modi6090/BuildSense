import assert from "node:assert/strict";
import { test } from "node:test";
import { apiEnv, githubOAuthEnv, workerEnv } from "./env.ts";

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

test("GitHub OAuth is opt-in and validates callback URLs and key lengths", () => {
  const configuration = {
    GITHUB_OAUTH_CLIENT_ID: "fixture-client",
    GITHUB_OAUTH_CLIENT_SECRET: "fixture-secret",
    GITHUB_OAUTH_CALLBACK_URL: "http://127.0.0.1:4000/api/github/callback",
    GITHUB_OAUTH_GATEWAY_KEY: "ab".repeat(32),
    GITHUB_TOKEN_ENCRYPTION_KEY: "cd".repeat(32),
    DATABASE_URL: "postgresql://fixture@localhost/fixture",
  };
  assert.equal(githubOAuthEnv({ DATABASE_URL: configuration.DATABASE_URL }), undefined);
  assert.deepEqual(githubOAuthEnv(configuration), configuration);
  assert.throws(() => githubOAuthEnv({ GITHUB_OAUTH_CLIENT_ID: "fixture-client" }), /GITHUB_OAUTH_CLIENT_SECRET/);
  assert.throws(() => githubOAuthEnv({ ...configuration, GITHUB_TOKEN_ENCRYPTION_KEY: "short-secret" }),
    /^Error: Invalid environment variables: GITHUB_TOKEN_ENCRYPTION_KEY$/);
  assert.throws(() =>
    githubOAuthEnv({ ...configuration, GITHUB_OAUTH_CALLBACK_URL: "http://example.org/api/github/callback" }),
    /GITHUB_OAUTH_CALLBACK_URL/);
});
