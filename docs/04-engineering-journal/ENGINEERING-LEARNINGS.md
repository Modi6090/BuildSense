# Engineering learnings

- Check the revision before interpreting results. A generic 404 proves little beyond route behavior in that checkout. [QA audit](../PHASE_2_QA_REPORT.md)
- Prefer a clean frozen install when validating package manager migrations. Workspace links can appear to work when a stale local install supplies a dependency. [BUG-006](bugs/BUG-006-WORKSPACE-INSTALL.md)
- Distinguish readiness from liveness. The baseline worker health tracked Redis, and the API liveness probe stayed independent from PostgreSQL. [Infrastructure architecture](../01-architecture/INFRASTRUCTURE-ARCHITECTURE.md)
- Express invariants in a single database operation where possible. Atomic OAuth state consumption and tenant uniqueness address concurrency properties with testable outcomes. [Database design](../01-architecture/DATABASE-DESIGN.md)
- Name the boundary exercised by each test. A mocked GitHub response, a disposable database, and a live provider test provide different evidence. [Test strategy](../06-testing-and-quality/TEST-STRATEGY.md)

For interview application, see [concepts and examples](../09-learning-and-interview-preparation/CONCEPTS-LEARNED.md).
