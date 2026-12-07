# Technical decisions

- Use a standalone Python service and pnpm workspaces for the TypeScript services. Declare local dependencies with `workspace:*` and use frozen installs in CI and Docker.
- Use Node.js 24 native TypeScript stripping with a separate strict type check for the API and worker.
- Publish app ports to loopback and keep PostgreSQL and Redis internal by default. A Compose override supports host development.
- Start with the organization table as the first Prisma migration.
- Add Shadcn UI and Recharts with the first data-backed dashboard views.
