import type { Evidence } from "./evidence.ts";

export const categories = [
  "dependency", "build", "compilation", "test", "configuration", "environment",
  "network", "container", "deployment", "permission", "resources", "unknown",
] as const;
export type Category = typeof categories[number];

const rules: ReadonlyArray<readonly [Category, RegExp]> = [
  ["resources", /OOMKilled|out of memory|heap limit|no space left|ENOSPC|quota exceeded/i],
  ["permission", /permission denied|access denied|authentication failed|not authorized|unauthorized|forbidden|EACCES/i],
  ["environment", /(?:missing|required|undefined|unset).{0,30}environment variable|environment variable.{0,50}(?:not set|missing|required|undefined)/i],
  ["network", /ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|could not resolve host|network timeout/i],
  ["configuration", /invalid (?:configuration|config file|yaml)|yaml (?:parse|syntax) error|unknown configuration key/i],
  ["dependency", /ERESOLVE|ERR_PNPM_|no matching distribution|could not find a version|failed to install dependenc|unable to resolve dependenc/i],
  ["compilation", /error TS\d{4}|compilation failed|compiler error|syntaxerror|cannot find symbol/i],
  ["test", /assertionerror|tests? fail(?:ed|ure)|fail(?:ed)?\s+\S+\.test\.|\d+ failed, \d+ passed/i],
  ["container", /failed to solve|docker daemon|image pull backoff|failed to (?:pull|build) (?:the )?(?:docker )?image/i],
  ["deployment", /deploy(?:ment)? failed|rollout.{0,40}(?:failed|timed out)|progress deadline exceeded/i],
  ["build", /build (?:failed|error)|failed to build|bundl(?:e|ing) failed/i],
];

export function classify(evidence: Evidence): Category {
  const primary = evidence.lines.find(line => line.line === evidence.primary);
  const context = evidence.lines.filter(line => line.step === primary?.step).map(line => line.text).join("\n");
  return rules.find(([, pattern]) => pattern.test(primary?.text ?? ""))?.[0]
    ?? rules.find(([, pattern]) => pattern.test(context))?.[0]
    ?? "unknown";
}
