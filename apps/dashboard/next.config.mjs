const apiOrigin = process.env.DEVOPSAI_API_ORIGIN || "http://127.0.0.1:4000";
const apiRoutes = [
  "/api/github/connect",
  "/api/github/callback",
  "/api/github/repositories",
  "/api/repositories",
  "/api/repositories/:id",
  "/api/repositories/:id/webhook",
  "/api/repositories/:id/delivery",
  "/api/repositories/:id/monitoring/:path*",
  "/api/analytics/:path*",
];

/** @type {import('next').NextConfig} */
const config = {
  async rewrites() {
    return apiRoutes.map((source) => ({ source, destination: new URL(source, apiOrigin).href }));
  },
};

export default config;
