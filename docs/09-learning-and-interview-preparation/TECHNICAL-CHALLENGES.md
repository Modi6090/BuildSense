# Technical challenges

| Challenge | Approach and evidence | Follow-up discussion |
| --- | --- | --- |
| Concurrent OAuth callbacks | One conditional database delete claims valid state. [OAuth tests](../../apps/api/src/github-oauth.test.ts) cover races and replay. | Why would separate SELECT and DELETE operations permit another claimant? |
| Tenant-safe repository lifecycle | Scoped authorization and uniqueness handle explicit access, concurrent writes, and stable reconnection. [Repository tests](../../apps/api/src/repositories.test.ts) | How could pagination rate limits affect a connection attempt? |
| Reproducible developer setup | Frozen workspace resolution, explicit Prisma generation, and loopback host override. [P01-M01](../03-milestone-reports/P01-M01-FOUNDATION.md) | What signals distinguish a missing URL from a PostgreSQL startup race? |
| Acceptance on the wrong revision | Git and runtime evidence scoped the generic 404 to the baseline. [BUG-005](../04-engineering-journal/bugs/BUG-005-PHASE-REF.md) | How do you prove which data path an integration test exercised? |

For code-facing details see [system architecture](../01-architecture/SYSTEM-ARCHITECTURE.md).
