import express from "express";
import type { RequestHandler, Router } from "express";
import type { HealthResponse } from "@devopsai/shared";

export function createApp(
  githubOAuth?: Router, repositories?: Router, githubWebhooks?: Router, userAuthentication?: RequestHandler,
) {
  const app = express();
  app.disable("x-powered-by");

  app.get("/health", (_request, response) => {
    const health: HealthResponse = { status: "ok", service: "api" };
    response.set("Cache-Control", "no-store").json(health);
  });

  if (githubWebhooks) app.use("/api", githubWebhooks);
  if (userAuthentication) {
    app.use(["/api/github/connect", "/api/github/repositories", "/api/repositories", "/api/analytics"], userAuthentication);
  }
  if (repositories) app.use("/api", repositories);
  if (githubOAuth) app.use("/api/github", githubOAuth);

  app.use((_request, response) => {
    response.status(404).json({ error: "Not found" });
  });

  const handleError: express.ErrorRequestHandler = (_error, _request, response, next) => {
    console.error(JSON.stringify({ service: "api", event: "request_error" }));
    if (response.headersSent) {
      next(_error);
      return;
    }
    response.status(500).json({ error: "Internal server error" });
  };
  app.use(handleError);
  return app;
}
