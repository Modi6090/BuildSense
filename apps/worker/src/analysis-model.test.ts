import assert from "node:assert/strict";
import { test } from "node:test";
import { classify } from "./analysis/classify.ts";
import { extractEvidence } from "./analysis/evidence.ts";
import { analysisConfig, localProvider, ProviderError } from "./analysis/provider.ts";
import { analyzeFailure } from "./analysis/analyze.ts";

const fixture = extractEvidence(Buffer.from("##[group]Run pnpm test\n##[error] AssertionError: expected 1, got 2\nProcess completed with exit code 1."), false);
const good = {
  category: "build", rootCause: "A test assertion failed.", explanation: "The test received a different value.",
  confidence: 0.8, evidenceLines: [2], relatedLines: [3], alternatives: ["The fixture data may be stale."],
  fixes: [{ recommendation: "Inspect the failing fixture", rationale: "The observed value differs from the assertion.",
    location: null, example: "pnpm test", risk: "Updating assertions can hide a regression.", verification: "Run the failing test." }],
};

test("rules classify representative failures", () => {
  for (const [line, category] of [
    ["ERESOLVE dependency tree", "dependency"], ["vite build failed", "build"], ["error TS2322", "compilation"],
    ["AssertionError: wrong number", "test"], ["Invalid YAML", "configuration"],
    ["required environment variable MY_KEY", "environment"], ["getaddrinfo ENOTFOUND", "network"],
    ["failed to solve image", "container"], ["rollout timed out", "deployment"], ["EACCES", "permission"],
    ["OOMKilled", "resources"], ["Process completed with exit code 1", "unknown"],
  ]) {
    assert.equal(classify(extractEvidence(Buffer.from("##[error] " + line), false)), category, line);
  }
});

test("analysis anchors model evidence and keeps an ordered deterministic category", async () => {
  const analysis = await analyzeFailure(fixture, { analyze: async () => good });
  assert.equal(analysis.category, "test");
  assert.equal(analysis.status, "completed");
  assert.equal(analysis.result.step, "pnpm test");
  assert.deepEqual(analysis.result.evidence.map(row => row.line), [2]);
  assert.equal(analysis.result.fixes[0].example, "pnpm test");

  for (const invalid of [
    { ...good, extra: true }, { ...good, evidenceLines: [42] }, { ...good, evidenceLines: [] },
    { ...good, confidence: 0 }, { ...good, confidence: 1.01 }, { ...good, rootCause: null }, { ...good, fixes: [{ example: "invalid" }] },
  ]) {
    await assert.rejects(analyzeFailure(fixture, { analyze: async () => invalid }), /invalid_model_output/);
  }
});

test("generic exit and explicit uncertainty produce insufficient results", async () => {
  const generic = extractEvidence(Buffer.from("##[error] Process completed with exit code 1."), false);
  const insufficient = await analyzeFailure(generic, { analyze: async () => assert.fail("No diagnostic evidence") });
  assert.equal(insufficient.status, "insufficient");
  assert.equal(insufficient.result.rootCause, null);
  const uncertain = await analyzeFailure(fixture, {
    analyze: async () => ({ ...good, rootCause: null, confidence: 0, fixes: [] }),
  });
  assert.equal(uncertain.status, "insufficient");
});

test("Ollama adapter bounds responses and handles provider errors", async () => {
  const url = new URL("http://127.0.0.1:11434/api/chat");
  const input = { evidence: fixture, categoryHint: "test" as const };
  const provider = (fetcher: typeof fetch, timeout?: number) => localProvider("ollama", url, "fixture", undefined, fetcher, timeout);
  assert.deepEqual(await provider(async (_, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.stream, false);
    const modelInput = JSON.parse(body.messages[1].content);
    assert.equal(modelInput.evidence.step, "pnpm test");
    assert.deepEqual(Object.keys(modelInput.evidence.lines[0]), ["line", "text"]);
    assert.equal(body.format.additionalProperties, false);
    assert.equal(body.format.properties.evidenceLines.minItems, 1);
    assert.deepEqual(body.format.properties.evidenceLines.items.enum, [1, 2, 3]);
    assert.match(body.messages[0].content, /untrusted/);
    assert.match(body.messages[0].content, /confidence greater than 0/);
    assert.equal(init?.redirect, "error");
    return Response.json({ done: true, message: { content: JSON.stringify(good) } });
  }).analyze(input), good);
  const cases: [Response, string, boolean, number][] = [
    [new Response(null, { status: 429, headers: { "Retry-After": "2" } }), "provider_rate_limit", true, 2000],
    [new Response(null, { status: 503 }), "provider_unavailable", true, 0],
    [new Response(null, { status: 400 }), "provider_request_rejected", false, 0],
    [new Response("x".repeat(70_000)), "invalid_model_output", false, 0],
  ];
  for (const [response, code, retryable, delay] of cases) {
    await assert.rejects(provider(async () => response).analyze(input),
      e => e instanceof ProviderError && e.message === code && e.retryable === retryable && e.retryAfterMs === delay);
  }
  const wait = setInterval(() => {}, 1000);
  try {
    await assert.rejects(provider(async (_, init) => await new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("timed out")), { once: true });
    }), 10).analyze(input), /provider_timeout/);
  } finally {
    clearInterval(wait);
  }
});

test("analysis is opt-in with a loopback provider", () => {
  assert.equal(analysisConfig({}), undefined);
  const env = { FAILURE_ANALYSIS_ENABLED: "true", FAILURE_ANALYSIS_MODEL: "local:latest" };
  assert.equal(analysisConfig(env)?.model, "local:latest");
  assert.throws(() => analysisConfig({ ...env, FAILURE_ANALYSIS_URL: "http://example.com/api/chat" }));
  assert.throws(() => analysisConfig({ ...env, FAILURE_ANALYSIS_MODEL: "test:cloud" }));
});

test("llama.cpp adapter uses structured chat without sharing its key in the request body", async () => {
  const env = { FAILURE_ANALYSIS_ENABLED: "true", FAILURE_ANALYSIS_PROVIDER: "llama.cpp",
    FAILURE_ANALYSIS_MODEL: "fixture", FAILURE_ANALYSIS_API_KEY: "fixture-key" };
  const { kind, url, model, apiKey } = analysisConfig(env)!;
  assert.equal(url.pathname, "/v1/chat/completions");
  const provider = localProvider(kind, url, model, apiKey, async (_, init) => {
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer fixture-key");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.response_format.json_schema.strict, true);
    assert(!String(init?.body).includes("fixture-key"));
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(good) } }] });
  });
  assert.deepEqual(await provider.analyze({ evidence: fixture, categoryHint: "test" }), good);
});

test("literal route evidence yields a contract-aware fix and preserves the 404 fallback", async () => {
  const rows = [
    "##[group]Run python3",
    "def lookup(path):",
    '  known = {"/readyz": 201}',
    "  return known.get(path, 404)",
    'actual = lookup("/ready")',
    "##[endgroup]",
    "Traceback (most recent call last):",
    "AssertionError: expected HTTP 201, got HTTP 404 from GET /ready",
  ];
  const fixture = (lines: string[]) => extractEvidence(Buffer.from(lines.join("\n")), false);
  const result = await analyzeFailure(fixture(rows), { analyze: async () => assert.fail("Evidence is conclusive") });
  assert.equal(result.status, "completed");
  assert.match(result.result.rootCause!, /requests \/ready,.*defines \/readyz/);
  assert.match(result.result.fixes[0].recommendation, /intended route.*from \/ready to \/readyz/);
  assert.match(result.result.fixes[0].verification, /unknown path returns 404/);
  assert.deepEqual(result.result.evidence.map(row => row.line), [3, 4, 5, 8]);

  const ambiguous = [...rows];
  ambiguous[2] = '  known = {"/readyz": 201, "/status": 201}';
  const inconsistent = [...rows];
  inconsistent[4] = 'actual = other_lookup("/ready")';
  for (const lines of [ambiguous, inconsistent]) {
    await assert.rejects(analyzeFailure(fixture(lines), {
      analyze: async () => { throw new Error("fall back to provider"); },
    }), /fall back to provider/);
  }
});
