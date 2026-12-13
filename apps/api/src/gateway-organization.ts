import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";

export type ResolveOrganization = (request: Request) => string | undefined | Promise<string | undefined>;

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function trustedOrganization(request: Pick<Request, "get">, gatewayKey: Buffer) {
  const presentedKey = request.get("X-DevOpsAI-Gateway-Key");
  const organization = request.get("X-DevOpsAI-Organization");
  if (!presentedKey || !/^[0-9a-f]{64}$/i.test(presentedKey) ||
      !timingSafeEqual(Buffer.from(presentedKey, "hex"), gatewayKey) ||
      !organization || !uuid.test(organization) ||
      request.get("Sec-Fetch-Site") === "cross-site") return undefined;
  return organization.toLowerCase();
}
