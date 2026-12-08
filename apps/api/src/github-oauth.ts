import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import type { Request } from "express";
import type { githubOAuthEnv } from "@devopsai/config";
import type { GitHubOAuthStore } from "./github-oauth-store.ts";
import { encryptGitHubToken } from "./github-token.ts";

const stateLifetimeMs = 10 * 60 * 1000;
const opaqueValue = /^[A-Za-z0-9_-]{43}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const digest = (value: string) => createHash("sha256").update(value).digest();

type OAuthConfig = NonNullable<ReturnType<typeof githubOAuthEnv>>;

function trustedOrganization(request: Request, gatewayKey: Buffer) {
  const presentedKey = request.get("X-DevOpsAI-Gateway-Key");
  const organization = request.get("X-DevOpsAI-Organization");
  if (!presentedKey || !/^[0-9a-f]{64}$/i.test(presentedKey) ||
      !timingSafeEqual(Buffer.from(presentedKey, "hex"), gatewayKey) ||
      !organization || !uuid.test(organization)) return undefined;
  return organization.toLowerCase();
}

function browserVerifier(request: Request, cookieName: string) {
  const cookies = request.headers.cookie?.split(";").map((cookie) => cookie.trim()) ?? [];
  const matches = cookies.filter((cookie) => cookie.startsWith(cookieName + "="));
  return matches.length === 1 ? matches[0].slice(cookieName.length + 1) : undefined;
}

async function githubJson(fetcher: typeof fetch, url: string, init: RequestInit) {
  const result = await fetcher(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new Error();
  const body: unknown = await result.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  return body as Record<string, unknown>;
}

export function createGitHubOAuthRouter(
  config: OAuthConfig,
  store: GitHubOAuthStore,
  fetcher: typeof fetch = fetch,
  clock: () => Date = () => new Date(),
) {
  const router = Router();
  const callbackUrl = config.GITHUB_OAUTH_CALLBACK_URL;
  const secure = new URL(callbackUrl).protocol === "https:";
  const cookieName = secure ? "__Host-devopsai-github-oauth" : "devopsai-github-oauth";
  const cookieOptions = { secure, httpOnly: true, sameSite: "lax", path: "/" } as const;
  const gatewayKey = Buffer.from(config.GITHUB_OAUTH_GATEWAY_KEY, "hex");
  const tokenKey = Buffer.from(config.GITHUB_TOKEN_ENCRYPTION_KEY, "hex");

  router.use((request, response, next) => {
    response.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (request.method === "HEAD") {
      response.set("Allow", "GET").sendStatus(405);
      return;
    }
    next();
  });

  router.get("/connect", async (request, response) => {
    const organizationId = trustedOrganization(request, gatewayKey);
    if (!organizationId || request.get("Sec-Fetch-Site") === "cross-site") {
      response.status(403).json({ error: "Organization access required" });
      return;
    }

    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const now = clock();
    const stored = await store.start({
      stateDigest: digest(state).toString("hex"),
      browserDigest: digest(verifier).toString("hex"),
      organizationId,
      expiresAt: new Date(now.getTime() + stateLifetimeMs),
    }, now);
    if (!stored) {
      response.status(403).json({ error: "Organization access required" });
      return;
    }

    const authorization = new URL("https://github.com/login/oauth/authorize");
    authorization.search = new URLSearchParams({
      client_id: config.GITHUB_OAUTH_CLIENT_ID,
      redirect_uri: callbackUrl,
      scope: "read:user",
      state,
      code_challenge: digest(verifier).toString("base64url"),
      code_challenge_method: "S256",
    }).toString();
    response.cookie(cookieName, verifier, { ...cookieOptions, maxAge: stateLifetimeMs });
    response.status(302).location(authorization.toString()).end();
  });

  router.get("/callback", async (request, response) => {
    const { state, code, error } = request.query;
    const verifier = browserVerifier(request, cookieName);
    if (typeof state !== "string" || !opaqueValue.test(state) || !verifier || !opaqueValue.test(verifier)) {
      response.status(400).json({ error: "Invalid or expired GitHub authorization state" });
      return;
    }
    const organizationId = await store.consume(
      digest(state).toString("hex"), digest(verifier).toString("hex"), clock(),
    );

    if (!organizationId) {
      response.status(400).json({ error: "Invalid or expired GitHub authorization state" });
      return;
    }
    response.clearCookie(cookieName, cookieOptions);
    if (error !== undefined || typeof code !== "string" || !code.trim() || code.length > 1024) {
      response.status(400).json({ error: "GitHub authorization was not completed" });
      return;
    }

    let account: Parameters<GitHubOAuthStore["saveAccount"]>[0];
    try {
      const token = await githubJson(fetcher, "https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.GITHUB_OAUTH_CLIENT_ID,
          client_secret: config.GITHUB_OAUTH_CLIENT_SECRET,
          code,
          redirect_uri: callbackUrl,
          code_verifier: verifier,
        }),
      });
      if (token.error || typeof token.access_token !== "string" || !token.access_token ||
          typeof token.token_type !== "string" || token.token_type.toLowerCase() !== "bearer") {
        throw new Error();
      }
      const user = await githubJson(fetcher, "https://api.github.com/user", {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token.access_token}`,
          "User-Agent": "DevOpsAI",
        },
      });
      if (typeof user.id !== "number" || !Number.isSafeInteger(user.id) || user.id <= 0 ||
          typeof user.login !== "string" || !user.login) throw new Error();

      const identity = { organizationId, githubUserId: BigInt(user.id) };
      const expiresIn = token.expires_in;
      const expiresAt = typeof expiresIn === "number" && Number.isSafeInteger(expiresIn) && expiresIn > 0
        ? new Date(clock().getTime() + expiresIn * 1000)
        : null;
      account = {
        ...identity,
        login: user.login,
        encryptedAccessToken: encryptGitHubToken(token.access_token, tokenKey, identity),
        tokenType: "bearer",
        tokenScope: typeof token.scope === "string" ? token.scope : null,
        tokenExpiresAt: expiresAt && Number.isFinite(expiresAt.getTime()) ? expiresAt : null,
      };
    } catch {
      response.status(502).json({ error: "GitHub authorization could not be completed" });
      return;
    }
    await store.saveAccount(account);
    response.status(200).json({ connected: true });
  });

  return router;
}
