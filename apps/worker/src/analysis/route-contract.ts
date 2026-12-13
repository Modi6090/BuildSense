import type { Evidence } from "./evidence.ts";

const routePath = /^\/(?:[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*\/?)?$/;

const isRoute = (path: string) => path.length <= 160 && routePath.test(path);

// This requires executable fixture context. An HTTP status in the log alone cannot establish a route contract.
export function diagnoseLiteralRouteMismatch(evidence: Evidence) {
  const assertion = evidence.lines.find(line => line.line === evidence.primary);
  const failure = assertion && /^AssertionError: expected HTTP (2\d\d), got HTTP 404 from GET (\/\S+)$/.exec(assertion.text);
  if (!assertion?.step || !failure || !isRoute(failure[2])) return;
  const [, expectedStatus, requestedPath] = failure;
  const lines = evidence.lines.filter(line => line.step === assertion.step && line.line < assertion.line);
  for (const declaration of lines) {
    const fn = /^def ([A-Za-z_]\w*)\(([A-Za-z_]\w*)\):$/.exec(declaration.text);
    if (!fn) continue;
    const definition = lines.find(line => line.line === declaration.line + 1);
    const fallback = lines.find(line => line.line === declaration.line + 2);
    const literal = definition && /^([A-Za-z_]\w*)\s*=\s*(\{.*\})$/.exec(definition.text);
    const lookup = fallback && /^return ([A-Za-z_]\w*)\.get\(([A-Za-z_]\w*),\s*404\)$/.exec(fallback.text);
    if (!definition || !fallback || !literal || !lookup || lookup[1] !== literal[1] || lookup[2] !== fn[2]) continue;
    const request = lines.find(line => {
      if (line.line <= fallback.line) return false;
      const call = /^[A-Za-z_]\w*\s*=\s*([A-Za-z_]\w*)\("([^"]*)"\)$/.exec(line.text);
      return call?.[1] === fn[1] && call[2] === requestedPath;
    });
    if (!request) continue;

    let entries: [string, unknown][];
    try {
      entries = Object.entries(JSON.parse(literal[2]));
    } catch {
      continue;
    }
    if (entries.some(([path, status]) => !isRoute(path) || !Number.isInteger(status))) continue;
    if (entries.some(([path]) => path === requestedPath)) continue;
    const matches = entries.filter(([, status]) => status === Number(expectedStatus));
    if (matches.length !== 1) continue;
    const supportedPath = matches[0][0];
    return {
      category: "test",
      rootCause: `The test requests ${requestedPath}, but the route map defines ${supportedPath} for HTTP ${expectedStatus}.`,
      explanation: `The lookup falls back to HTTP 404 because ${requestedPath} is absent from the route map.`,
      confidence: 1,
      evidenceLines: [definition.line, fallback.line, request.line, assertion.line],
      relatedLines: [],
      alternatives: [`If ${requestedPath} is the intended public route, update the implementation or add an explicit route for it.`],
      fixes: [{
        recommendation: `If ${supportedPath} is the intended route, change the test URL from ${requestedPath} to ${supportedPath}.`,
        rationale: `The defined route returns HTTP ${expectedStatus} and leaves the 404 fallback intact.`,
        location: `Request call shown on log line ${request.line}.`,
        example: null,
        risk: `Confirm the route contract before changing the test so it still covers the intended endpoint.`,
        verification: `Rerun the test and verify ${supportedPath} returns HTTP ${expectedStatus} while an unknown path returns 404.`,
      }],
    };
  }
}
