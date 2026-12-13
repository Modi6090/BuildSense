import { clerkMiddleware, getAuth } from "@clerk/express";
import type { PrismaClient } from "@devopsai/database";
import type { ResolveOrganization } from "./gateway-organization.ts";

export function createClerkAuthorization(
  db: Pick<PrismaClient, "organization">,
  callbackUrl: string,
  env = process.env,
) {
  const secretKey = env.CLERK_SECRET_KEY;
  const publishableKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!secretKey && !publishableKey) return;
  const secretMode = /^sk_(test|live)_[\w-]+$/.exec(secretKey ?? "")?.[1];
  const publicMode = /^pk_(test|live)_[\w=-]+$/.exec(publishableKey ?? "")?.[1];
  if (!secretMode || secretMode !== publicMode) throw new Error("Invalid Clerk key configuration");
  const origin = new URL(callbackUrl).origin;
  const middleware = clerkMiddleware({ secretKey, publishableKey, authorizedParties: [origin], jwtKey: env.CLERK_JWT_KEY || undefined });

  const resolveOrganization: ResolveOrganization = async (request) => {
    const presentedOrigin = request.get("Origin");
    if (request.get("Sec-Fetch-Site") === "cross-site" ||
        (presentedOrigin !== origin && (presentedOrigin || request.method !== "GET"))) return;
    const auth = getAuth(request, { acceptsToken: "session_token" });
    if (!auth.userId || !auth.orgId || auth.orgRole !== "org:admin") return;
    const organization = await db.organization.findUnique({
      where: { clerkOrganizationId: auth.orgId },
      select: { id: true },
    });
    return organization?.id;
  };
  return { middleware, resolveOrganization };
}
