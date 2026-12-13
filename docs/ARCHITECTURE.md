# Architecture

The dashboard renders the product interface and will call the Express REST API. The API owns authorization and tenant-scoped persistence. A separate BullMQ worker will process jobs using Redis and call the internal FastAPI analysis service. PostgreSQL is the durable store. The AI service will accept sanitized logs and return validated recommendations without command execution.

Use pnpm workspaces for TypeScript services and shared packages, with an independent Python environment for FastAPI. Compose defines local infrastructure and development service networking. Only the dashboard and API are published to the host in the full stack.

The dashboard scaffold uses Next.js, TypeScript and Tailwind. Introduce Shadcn UI and Recharts with the product views that first require those components. Phase 1 initializes a BullMQ queue and a Redis readiness probe. A consumer will arrive with the first queued job. Prisma uses an organization table as its migration baseline.

## Phase 3 processing

The existing receipt consumer handles signed snapshots. A separate BullMQ queue reconciles connected repositories, run attempts and log collection using indexed due times in PostgreSQL. An inserted attempt becomes eligible automatically, including attempts inserted by the webhook transaction. The API serves stored metadata without a provider round trip. [Decision and storage trade-offs](05-technical-decisions/ADR-010-MONITORING.md).

```mermaid
flowchart LR
  GitHub -->|signed webhook| API -->|receipt and attempt| PostgreSQL
  PostgreSQL -->|due records| Scheduler --> BullMQ
  BullMQ --> Worker -->|runs and jobs| GitHub
  Worker -->|temporary HTTPS link| Storage[GitHub log storage]
  Worker -->|metadata and encrypted prefix| PostgreSQL
  Dashboard -->|authenticated reads| API
```

## Phase 4 processing

A separate BullMQ queue dispatches eligible failed jobs from PostgreSQL. The worker opens the Phase 3 excerpt and selects redacted evidence before calling the configured local model. Strict response validation resolves cited line numbers to selected excerpts. Lease-guarded writes store the result and the authorized API exposes it through the monitoring route. Fixes remain advisory text.

[Decision and trade-offs](05-technical-decisions/ADR-011-FAILURE-ANALYSIS.md)
