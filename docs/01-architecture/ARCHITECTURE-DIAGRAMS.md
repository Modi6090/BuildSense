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
  Worker["Worker health service"] --> Redis["Redis / BullMQ queue"]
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

## Planned event-to-analysis flow

```mermaid
flowchart LR
  Delivery["GitHub delivery"] --> Verify["Verify and validate event"]
  Verify --> Persist["Durable receipt and workflow run"]
  Persist --> Queue["Recoverable BullMQ dispatch"]
  Queue --> Analyze["Sanitize logs and analyze failure"]
  Analyze --> UI["Present evidence and advisory recommendations"]
```

See [Phase 2](../02-development-phases/PHASE-02-GITHUB-INTEGRATION.md) for the boundary between existing storage and future runtime delivery.
