import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { createServer } from "node:http";
import { duplexPair } from "node:stream";
import { Router } from "express";
import { test } from "node:test";
import type { PrismaClient } from "@devopsai/database";
import { createApp } from "./app.ts";
import { createClerkAuthorization } from "./clerk-organization.ts";

const origin = "https://devopsai.example";
const issuer = "https://clerk.example";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = {
  CLERK_SECRET_KEY: "sk_test_fixture",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("clerk.example$").toString("base64")}`,
  CLERK_JWT_KEY: publicKey.export({ type: "spki", format: "pem" }).toString(),
};

function session(claims: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const input = [
    encode({ alg: "RS256", typ: "JWT", kid: "fixture", cat: "cl_B7d4PD111AAA" }),
    encode({
      iss: issuer, sub: "user_fixture", sid: "sess_fixture", sts: "active", v: 2,
      azp: origin, iat: now, nbf: now - 5, exp: now + 120,
      o: { id: "org_fixture", rol: "admin", slg: "fixture" },
      ...claims,
    }),
  ].join(".");
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`;
}

test("Clerk authorization uses a verified organization and admin role before resolving a tenant", async () => {
  const tenants: string[] = [];
  const db = {
    organization: {
      async findUnique(args: { where: { clerkOrganizationId: string } }) {
        tenants.push(args.where.clerkOrganizationId);
        return args.where.clerkOrganizationId === "org_fixture" ? { id: "internal-tenant" } : null;
      },
    },
  } as unknown as Pick<PrismaClient, "organization">;
  const authorization = createClerkAuthorization(db, `${origin}/api/github/callback`, env);
  assert.ok(authorization);
  const routes = Router();
  routes.all("/repositories", async (request, response) => {
    const tenant = await authorization.resolveOrganization(request);
    response.status(tenant ? 200 : 403).json({ tenant });
  });
  const oauth = Router();
  oauth.get("/callback", (_request, response) => { response.sendStatus(200); });
  const server = createServer(createApp(oauth, routes, undefined, authorization.middleware));

  async function request(token?: string, method = "GET", path = "/api/repositories", callerOrigin?: string) {
    const [client, socket] = duplexPair();
    const parts = [
      `${method} ${path} HTTP/1.0`, "Host: devopsai.example", "X-Forwarded-Proto: https",
      "X-DevOpsAI-Organization: forged",
      ...(token ? [`Authorization: Bearer ${token}`] : []),
      ...(callerOrigin ? [`Origin: ${callerOrigin}`] : []),
      "", "",
    ];
    try {
      const response = new Promise<string>((resolve, reject) => {
        let wire = "";
        client.setEncoding("utf8");
        client.on("data", (chunk: string) => { wire += chunk; });
        client.on("end", () => resolve(wire));
        client.on("error", reject);
      });
      server.emit("connection", socket);
      client.write(parts.join("\r\n"));
      return await response;
    } finally {
      client.destroy();
      socket.destroy();
    }
  }

  assert.match(await request(), /^HTTP\/1\.1 403 /);
  assert.match(await request(session({ o: undefined })), /^HTTP\/1\.1 403 /);
  assert.match(await request(session({ o: { id: "org_fixture", rol: "member" } })), /^HTTP\/1\.1 403 /);
  assert.match(await request(session({ azp: "https://other.example" })), /^HTTP\/1\.1 403 /);
  assert.match(await request(session(), "POST", "/api/repositories", "https://other.example"), /^HTTP\/1\.1 403 /);
  assert.match(await request(session(), "POST"), /^HTTP\/1\.1 403 /);
  assert.deepEqual(tenants, []);

  assert.match(await request(session({ o: { id: "org_unmapped", rol: "admin" } })), /^HTTP\/1\.1 403 /);
  const authorized = await request(session(), "POST", "/api/repositories", origin);
  assert.match(authorized, /^HTTP\/1\.1 200 /);
  assert.match(authorized, /"tenant":"internal-tenant"/);
  assert.deepEqual(tenants, ["org_unmapped", "org_fixture"]);
  assert.match(await request(undefined, "GET", "/api/github/callback"), /^HTTP\/1\.1 200 /);
});

test("Clerk stays optional and rejects partial or mismatched key configuration", () => {
  const db = {} as Pick<PrismaClient, "organization">;
  assert.equal(createClerkAuthorization(db, origin, {}), undefined);
  assert.throws(() => createClerkAuthorization(db, origin, { CLERK_SECRET_KEY: env.CLERK_SECRET_KEY }), /Invalid Clerk key/);
  assert.throws(() => createClerkAuthorization(db, origin, { ...env, CLERK_SECRET_KEY: "sk_live_fixture" }), /Invalid Clerk key/);
});
