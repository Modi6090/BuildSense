// Run from the repository root with Node 24 and Google Chrome installed.
// The temporary dashboard copy uses a synthetic API and bypasses the Clerk widget.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const root = process.cwd();
const temp = mkdtempSync(join(tmpdir(), "buildsense-browser-"));
const dashboard = join(temp, "apps/dashboard");
const repoId = "10000000-0000-4000-8000-000000000001";
const signature = "TS4321 <script>fixture</script>";
const filter = { from: "2026-05-24", to: "2026-05-28", repositoryId: repoId };
const pattern = { category: "compilation", kind: "root_cause", signature };
const repository = { id: repoId, name: "fixture/repo" };
const totals = { attempts: 2, completed: 2, failed: 2, succeeded: 0, otherCompleted: 0, successRate: 0,
  durationSamples: 0, averageDurationSeconds: null, p95DurationSeconds: null };
const overview = { filter, repositories: [repository], totals, daily: [], health: [], categories: [],
  recurring: [{ ...pattern, repositoryId: repoId, failedAttempts: 2, preventiveAction: "Run the typecheck" }], insights: [] };
const detail = { filter, repository, pattern, total: 2, firstOccurredAt: "2026-05-24T10:00:00.000Z",
  lastOccurredAt: "2026-05-25T10:00:00.000Z", page: 1, perPage: 1, nextPage: 2,
  items: [{ id: "run-1", githubRunId: "123", runAttempt: 2, workflowName: "CI", branch: "main",
    status: "completed", conclusion: "failure", occurredAt: "2026-05-25T10:00:00.000Z",
    jobs: [{ id: "job-1", name: "Tests", logStatus: "expired", truncated: true, analysis: {
      id: "analysis-1", version: 2, completedAt: null, confidence: 0.9, rootCause: signature, explanation: "Type mismatch",
      fixes: [{ recommendation: "Check types", example: "<img src=x onerror=alert(1)>" }],
      evidence: [{ line: 42, text: "<script>fixture</script>", step: "Compile" }], relatedErrors: [],
    } }] }] };
let mode = "error";
let requests = 0;
const api = createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  response.setHeader("Content-Type", "application/json");
  if (url.pathname.endsWith("/overview")) {
    const comparison = url.searchParams.get("compare") === "previous" ? {
      filter: { ...filter, from: "2026-05-19", to: "2026-05-23" }, totals,
    } : undefined;
    return response.end(JSON.stringify({ ...overview, comparison }));
  }
  if (!url.pathname.endsWith("/attempts")) { response.statusCode = 404; return response.end("{}"); }
  requests++;
  await delay(mode === "error" ? 1500 : 250);
  if (url.searchParams.get("repositoryId") !== repoId || url.searchParams.get("signature") !== signature ||
      url.searchParams.get("from") !== filter.from || url.searchParams.get("to") !== filter.to) {
    response.statusCode = 400; return response.end("{}");
  }
  if (mode === "error") { response.statusCode = 404; return response.end("{}"); }
  if (mode === "empty") return response.end(JSON.stringify({ ...detail, total: 0, items: [], nextPage: null,
    firstOccurredAt: null, lastOccurredAt: null }));
  if (url.searchParams.get("page") === "2") return response.end(JSON.stringify({ ...detail, page: 2, nextPage: null,
    items: [{ ...detail.items[0], id: "run-2", runAttempt: 1 }] }));
  return response.end(JSON.stringify(detail));
});
let next, chrome, socket;
async function eventually(check, label, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { const value = await check(); if (value) return value; } catch {}
    await delay(150);
  }
  throw new Error("Timed out: " + label);
}
try {
  mkdirSync(dashboard, { recursive: true });
  cpSync(join(root, "apps/dashboard"), dashboard, { recursive: true,
    filter: path => !["node_modules", ".next", "tests", "tsconfig.tsbuildinfo"].includes(basename(path)) && !basename(path).startsWith(".env") });
  mkdirSync(join(temp, "packages/shared"), { recursive: true });
  cpSync(join(root, "packages/shared/src"), join(temp, "packages/shared/src"), { recursive: true });
  for (const filename of ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"]) cpSync(join(root, filename), join(temp, filename));
  symlinkSync(join(root, "node_modules"), join(temp, "node_modules"), "dir");
  symlinkSync(join(root, "apps/dashboard/node_modules"), join(dashboard, "node_modules"), "dir");
  // Replace only the authentication shell in the isolated copy. Preserve route parsing, components and rewrites.
  writeFileSync(join(dashboard, "app/account-controls.tsx"), `import type { ReactNode } from "react";
import { AnalyticsDashboard } from "./analytics-dashboard";
export function AccountControls({ children, initialSearch }: { children?: ReactNode; initialSearch?: string; dashboardOrigin?: string }) {
  return children ?? <AnalyticsDashboard initialSearch={initialSearch} />;
}`);
  for (const relative of ["app/page.tsx", "app/investigation/page.tsx"]) {
    const file = join(dashboard, relative);
    const source = readFileSync(file, "utf8")
      .replace('import { ClerkProvider } from "@clerk/nextjs";', 'import type { ReactNode } from "react";\nconst ClerkProvider = ({children}: {children: ReactNode; publishableKey: string}) => children;')
      .replace("process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", '"fixture"');
    writeFileSync(file, source);
  }
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  next = spawn("node", [join(dashboard, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: dashboard, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", CLERK_SECRET_KEY: "",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "", DEVOPSAI_API_ORIGIN: `http://127.0.0.1:${api.address().port}` }, stdio: "ignore",
  });
  await eventually(async () => (await fetch(origin)).ok, "dashboard server");
  const profile = join(temp, "chrome");
  chrome = spawn(process.env.CHROME_BINARY || "google-chrome", ["--headless", "--no-sandbox", "--disable-dev-shm-usage",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  const debugPort = await eventually(() => existsSync(join(profile, "DevToolsActivePort")) &&
    readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0], "Chrome DevTools");
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await once(socket, "open");
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (exceptionDetails) throw new Error("Browser evaluation error");
    return result.value;
  };
  const waitText = text => eventually(() => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`), text);
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: origin + "/?" + new URLSearchParams({ ...filter, compare: "previous" }) });
  await waitText(signature);
  await evaluate("document.querySelector('a[href^=\"/investigation?\"]').focus()");
  assert.equal(await evaluate("document.activeElement.tagName"), "A");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitText("Loading investigation");
  await waitText("This repository is no longer available");
  mode = "success";
  await evaluate("[...document.querySelectorAll('button')].find(x=>x.innerText==='Retry').click()");
  await waitText("AI-suggested remediation");
  await waitText("Logs: expired");
  await evaluate("document.querySelector('details summary').click()");
  await waitText("Line 42");
  assert.equal(await evaluate("document.querySelectorAll('img[src=x]').length"), 0);
  assert.equal(await evaluate("document.querySelectorAll('script').length > 0 && document.body.innerText.includes('<script>fixture</script>')"), true);
  assert.equal(await evaluate("document.querySelector('a[href*=\"github.com/fixture/repo/actions/runs/123/attempts/2\"]') !== null"), true);
  for (const width of [1440, 390, 320]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await eventually(() => evaluate("document.documentElement.scrollWidth <= innerWidth"), "responsive " + width);
  }
  await evaluate("[...document.querySelectorAll('button')].find(x=>x.innerText==='Next page').click()");
  await waitText("Attempt 1");
  await evaluate("[...document.querySelectorAll('button')].find(x=>x.innerText==='Previous page').click()");
  await waitText("Attempt 2");
  mode = "empty";
  await evaluate("[...document.querySelectorAll('button')].find(x=>x.innerText==='Refresh investigation').click()");
  await waitText("This signature no longer occurs");
  await evaluate("[...document.querySelectorAll('a')].find(x=>x.innerText.includes('Back to analytics')).click()");
  await waitText("Pipeline analytics");
  await waitText(signature);
  assert.equal(await evaluate("document.querySelector('select').value"), repoId);
  assert.equal(await evaluate("document.querySelector('input[type=checkbox]').checked"), true);
  assert.ok(requests >= 5);
  console.log("PASS: Chrome keyboard drill-through, 404/retry, evidence escaping, retained log status, pagination, empty state, filter return and 1440/390/320px layouts");
} finally {
  socket?.close();
  chrome?.kill();
  next?.kill();
  api.closeAllConnections();
  api.close();
  await delay(1000);
  rmSync(temp, { recursive: true, force: true });
}
