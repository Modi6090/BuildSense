# System architecture

The application is divided into four deployable services. The dashboard renders the landing page. Express handles health and the opt-in GitHub integration. PostgreSQL maintains durable tenant data. The BullMQ service connects to Redis and processes durable pending workflow events when enabled. FastAPI exposes a Python service boundary.

The GitHub integration uses a private API upstream behind an external, membership-aware gateway. OAuth redirects and callback state bridge a browser session and the tenant. Repository calls are made server-side with the selected tenant account credential, and connection state is stored in PostgreSQL.

| Design area | Detail |
| --- | --- |
| Request path | [Backend architecture](BACKEND-ARCHITECTURE.md) and [API design](API-DESIGN.md) |
| React application | [Frontend architecture](FRONTEND-ARCHITECTURE.md) |
| Durable state | [Database design](DATABASE-DESIGN.md) |
| Process and network boundaries | [Infrastructure architecture](INFRASTRUCTURE-ARCHITECTURE.md) |
| Flows | [Architecture diagrams](ARCHITECTURE-DIAGRAMS.md) |

The current delivery path runs from GitHub to the [verified webhook intake](WEBHOOK-ARCHITECTURE.md), PostgreSQL receipt, [BullMQ dispatcher and worker](QUEUE-AND-WORKER.md), and persisted workflow state. Analysis remains planned for [Phase 3](../02-development-phases/PHASE-03-CI-CD-ANALYSIS.md).

## Phase 5 analytics

Analytics flows from the organization-authorized dashboard through the Express API to set-based PostgreSQL reads of existing attempt and analysis records. GitHub collection, queue processing and model inference remain with the existing workers. The [Phase 5 report](../phases/PHASE_5.md#architecture) diagrams the read path.
