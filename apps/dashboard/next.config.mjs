const apiOrigin = process.env.DEVOPSAI_API_ORIGIN || "http://127.0.0.1:4000";
const githubRoutes = [
  "/api/github/connect",
  "/api/github/callback",
  "/api/github/repositories",
  "/api/repositories",
  "/api/repositories/:id",
  "/api/repositories/:id/webhook",
  "/api/repositories/:id/delivery",
  "/api/repositories/:id/monitoring/:path*",
];

/** @type {import('next').NextConfig} */
const config = {
  async rewrites() {
    return githubRoutes.map((source) => ({ source, destination: new URL(source, apiOrigin).href }));
  },
};

export default config;
