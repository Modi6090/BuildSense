import { spawnSync } from "node:child_process";

const database = URL.parse(process.env.DATABASE_URL ?? "");
const isLocalDevelopmentDatabase = database?.protocol === "postgresql:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) &&
  database.port === "5432" &&
  database.username === "devopsai" &&
  database.pathname === "/devopsai" &&
  !database.search && !database.hash;

if (!isLocalDevelopmentDatabase) {
  console.error("db:push requires the local DevOpsAI PostgreSQL URL on port 5432 without query parameters.");
  process.exit(1);
}

const result = spawnSync("prisma", ["db", "push"], { stdio: "inherit" });
if (result.error) console.error("Could not start Prisma.");
process.exitCode = result.status ?? 1;
