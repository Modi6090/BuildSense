# Architecture diagrams

## Service boundaries in the audited checkout

The external gateway is a setup dependency. The dashboard landing page, API liveness, Redis queue health and FastAPI health also run independently.

```mermaid
flowchart LR
  Browser --> Dashboard["Next.js landing page"]
  Browser --> Gateway["External membership-aware gateway"]
  Gateway --> API["Express API"]
  API --> GitHub["GitHub OAuth and REST"]
  API --> PG["PostgreSQL via Prisma"]
  Worker["Workflow dispatcher and worker"] --> Redis["Redis / BullMQ queue"]
  Worker --> PG
  AI["FastAPI service"] --> Health["Health and OpenAPI"]
```

## OAuth launch and callback

```mermaid
sequenceDiagram
  participant B as Browser
  participant G as Gateway
  participant A as Express API
  participant P as PostgreSQL
  participant H as GitHub
  B->>G: Start integration
  G->>A: Authorized tenant headers
  A->>P: Store state and browser digests with expiry
  A-->>B: Browser cookie and authorization redirect
  B->>H: Consent with PKCE challenge
  H-->>B: Authorization code and state redirect
  B->>G: Callback with original cookie
  G->>A: Forward callback
  A->>P: Atomically claim matching state
  A->>H: Exchange code and retrieve identity
  A->>P: Upsert encrypted account under state tenant
  A-->>B: Account connection confirmation
```

## Phase 2 workflow delivery

```mermaid
flowchart LR
  Delivery["GitHub delivery"] --> Verify["Verify signature and connection"]
  Verify --> Persist["Store receipt, pending dispatch and attempt"]
  Persist --> Queue["Lease and publish workflow-event"]
  Queue --> Consumer["Lock and process pending receipt"]
  Consumer --> Result["Persist processing outcome"]
```

See the [webhook architecture](WEBHOOK-ARCHITECTURE.md) and [queue design](QUEUE-AND-WORKER.md). Log retrieval and advisory analysis remain planned for [Phase 3](../02-development-phases/PHASE-03-CI-CD-ANALYSIS.md).

## Managed hooks

```mermaid
flowchart LR
  Admin --> Dashboard --> API
  API -->|Hook management via OAuth| GitHub
  API -->|Lease and hook metadata| PostgreSQL
  GitHub -->|Signed ping or workflow| HTTPS --> API
```

[Phase 3 data flow](../ARCHITECTURE.md#phase-3-processing) adds scheduler, Actions reads and encrypted log persistence.

## Phase 4 analysis

```mermaid
flowchart LR
  DB[(PostgreSQL)] -->|Due failed jobs| Worker
  Worker -->|Scoped analysis IDs| Queue[BullMQ analysis queue]
  Queue --> Worker
  Worker -->|Redacted evidence| Model[Local inference server]
  Model -->|Structured diagnosis| Worker
  Worker -->|Lease-guarded result| DB
  DB --> API[Tenant-authorized monitoring API]
  API --> Dashboard[Dashboard proxy]
```
