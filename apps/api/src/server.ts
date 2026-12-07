import { apiEnv } from "@devopsai/config";
import { createApp } from "./app.ts";

try {
  const { API_HOST, API_PORT } = apiEnv();
  const server = createApp().listen(API_PORT, API_HOST);
  server.once("listening", () => {
    console.info(JSON.stringify({ service: "api", event: "listening", port: API_PORT }));
  });
  server.on("error", (error: NodeJS.ErrnoException) => {
    console.error(JSON.stringify({
      service: "api", event: "server_error", code: error.code, host: API_HOST, port: API_PORT,
    }));
    process.exitCode = 1;
  });

  const shutdown = () => {
    server.close((error) => {
      if (error) process.exitCode = 1;
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (error) {
  console.error(JSON.stringify({
    service: "api", event: "startup_error",
    message: error instanceof Error ? error.message : "Unexpected startup error",
  }));
  process.exitCode = 1;
}
