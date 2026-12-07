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
