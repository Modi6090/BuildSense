# Architecture

The dashboard renders the product interface and will call the Express REST API. The API owns authorization and tenant-scoped persistence. A separate BullMQ worker will process jobs using Redis and call the internal FastAPI analysis service. PostgreSQL is the durable store. The AI service will accept sanitized logs and return validated recommendations without command execution.

Use pnpm workspaces for TypeScript services and shared packages, with an independent Python environment for FastAPI. Compose defines local infrastructure and development service networking. Only the dashboard and API are published to the host in the full stack.

The dashboard scaffold uses Next.js, TypeScript and Tailwind. Introduce Shadcn UI and Recharts with the product views that first require those components. Phase 1 initializes a BullMQ queue and a Redis readiness probe. A consumer will arrive with the first queued job. Prisma uses an organization table as its migration baseline.
