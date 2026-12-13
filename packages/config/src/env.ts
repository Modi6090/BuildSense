import { z } from "zod";

const port = (fallback: number) =>
  z.string().regex(/^\d{1,5}$/).transform(Number).pipe(
    z.number().int().min(1).max(65535),
  ).default(fallback);

const host = z.string().regex(/^[a-zA-Z0-9.:-]+$/).default("127.0.0.1");

const apiSchema = z.object({
  API_HOST: host,
  API_PORT: port(4000),
});

const key = z.string().regex(/^[0-9a-fA-F]{64}$/);
const githubOAuthSchema = z.object({
  GITHUB_OAUTH_CLIENT_ID: z.string().trim().min(1),
  GITHUB_OAUTH_CLIENT_SECRET: z.string().trim().min(1),
  GITHUB_OAUTH_CALLBACK_URL: z.url().refine((value) => {
    const url = new URL(value);
    return (url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) &&
      url.pathname === "/api/github/callback" && !url.username && !url.password && !url.search && !url.hash;
  }),
  GITHUB_OAUTH_GATEWAY_KEY: key,
  GITHUB_TOKEN_ENCRYPTION_KEY: key,
  GITHUB_OAUTH_PRIVATE_REPOSITORIES: z.enum(["true", "false"]).optional(),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
});

const githubOAuthKeys = [
  "GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_CLIENT_SECRET", "GITHUB_OAUTH_CALLBACK_URL",
  "GITHUB_OAUTH_GATEWAY_KEY", "GITHUB_TOKEN_ENCRYPTION_KEY",
] as const;

const workerSchema = z.object({
  WORKER_HOST: host,
  WORKER_PORT: port(4001),
  REDIS_URL: z.url({ protocol: /^rediss?$/, hostname: /.+/ }),
});

function parseEnv<T>(schema: z.ZodType<T>, env: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(env);
  if (!result.success) {
    const keys = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid environment variables: ${[...new Set(keys)].join(", ")}`);
  }
  return result.data;
}

export const apiEnv = (env = process.env) => parseEnv(apiSchema, env);
export const workerEnv = (env = process.env) => parseEnv(workerSchema, env);
export function githubOAuthEnv(env = process.env) {
  if (githubOAuthKeys.every((name) => !env[name])) return undefined;
  return parseEnv(githubOAuthSchema, env.GITHUB_OAUTH_PRIVATE_REPOSITORIES === ""
    ? { ...env, GITHUB_OAUTH_PRIVATE_REPOSITORIES: undefined }
    : env);
}

const githubWebhookSchema = z.object({
  GITHUB_WEBHOOK_ORIGIN: z.string().refine(value => {
    const url = URL.parse(value);
    return url?.protocol === "https:" && (value === url.origin || value === url.origin + "/");
  }).transform(value => new URL(value).origin).optional(),
  GITHUB_WEBHOOK_MASTER_KEY: key,
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
});

export function githubWebhookEnv(env = process.env) {
  if (!env.GITHUB_WEBHOOK_MASTER_KEY && !env.GITHUB_WEBHOOK_ORIGIN) return undefined;
  return parseEnv(githubWebhookSchema, { ...env, GITHUB_WEBHOOK_ORIGIN: env.GITHUB_WEBHOOK_ORIGIN || undefined });
}

const queueInteger = (max: number, fallback: number) =>
  z.string().regex(/^\d{1,6}$/).transform(Number).pipe(z.number().int().min(1).max(max)).default(fallback);

const workflowQueueSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
  WORKFLOW_QUEUE_ATTEMPTS: queueInteger(10, 5),
  WORKFLOW_QUEUE_BACKOFF_MS: queueInteger(60_000, 1_000),
  WORKFLOW_DISPATCH_INTERVAL_MS: queueInteger(60_000, 2_000),
});

export function workflowQueueEnv(env = process.env) {
  if (!env.WORKFLOW_QUEUE_ENABLED || env.WORKFLOW_QUEUE_ENABLED === "false") return undefined;
  if (env.WORKFLOW_QUEUE_ENABLED !== "true") throw new Error("Invalid environment variables: WORKFLOW_QUEUE_ENABLED");
  return parseEnv(workflowQueueSchema, env);
}
export { encryptGitHubToken, decryptGitHubToken } from "./github-token.ts";
