import { classify } from "./classify.ts";
import type { Evidence } from "./evidence.ts";
import type { AnalysisProvider } from "./provider.ts";
import { validateResponse } from "./response.ts";

export async function analyzeFailure(evidence: Evidence, provider: AnalysisProvider) {
  const hint = classify(evidence);
  const primaryError = evidence.lines.find(line => line.line === evidence.primary) ?? null;
  const hasDiagnostic = hint !== "unknown" || evidence.lines.some(line => line.text.match(
    /error|failed|failure|exception|traceback|panic|ENOTFOUND|ECONNRESET|ETIMEDOUT|OOMKilled/i,
  ) && !/process completed with exit code|command failed with exit code/i.test(line.text));
  const model = hasDiagnostic ? validateResponse(await provider.analyze({ evidence, categoryHint: hint }), evidence) : null;
  const status = model?.rootCause ? "completed" : "insufficient";
  return {
    status,
    category: hint === "unknown" ? model?.category ?? hint : hint,
    confidence: model?.confidence ?? 0,
    result: {
      primaryError, step: primaryError?.step ?? null, truncated: evidence.truncated,
      rootCause: model?.rootCause ?? null,
      explanation: model?.explanation ?? "The collected excerpt has no diagnostic error beyond workflow status or an exit code.",
      evidence: evidence.lines.filter(line => model?.evidenceLines.includes(line.line)),
      relatedErrors: evidence.lines.filter(line => model?.relatedLines.includes(line.line)),
      alternatives: model?.alternatives ?? [],
      fixes: model?.fixes ?? [],
    },
  };
}
