# Debugging log

Start by identifying the failing layer and reproducing it at the same revision and environment. Keep the exact error when the source preserves it. Record a summarized symptom when the raw output is missing.

| Symptom | First diagnostic | Recovered record |
| --- | --- | --- |
| Docker cannot start services | Compare `docker info` with daemon-free Compose configuration validation. | [BUG-001](bugs/BUG-001-DOCKER-SOCKET.md) |
| Prisma rejects configuration | Check package-local environment loading and exported variable precedence without printing values. | [BUG-002](bugs/BUG-002-PRISMA-ENV.md) |
| PostgreSQL TCP fails during startup | Wait for readiness, then repeat an authenticated query. | [BUG-007](bugs/BUG-007-POSTGRES-READINESS.md) |
| Next.js generated types are unstable | Check whether a dev server shares the build output directory. | [BUG-003](bugs/BUG-003-NEXT-BUILD-RACE.md) |
| Framework import fails | Check the Python interpreter against requirements. | [BUG-004](bugs/BUG-004-FASTAPI-ENV.md) |
| Workspace install tries the registry for a local dependency | Inspect manifest syntax, local links and frozen lockfile. | [BUG-006](bugs/BUG-006-WORKSPACE-INSTALL.md) |
| Webhook probes return generic 404 | Inspect Git ref and actual router registration before drawing conclusions about signature verification. | [BUG-005](bugs/BUG-005-PHASE-REF.md) |
| OAuth tests fail type checking on UUID fixtures | Verify fixture and function parameter types. | [BUG-008](bugs/BUG-008-UUID-FIXTURE-TYPES.md) |
| Git history unavailable | Check for accessible Git metadata before drawing conclusions about earlier revisions. | [BUG-009](bugs/BUG-009-GIT-METADATA.md) |
| Local probes fail only in a managed session | Compare in-process tests to approved local network execution. | [BUG-010](bugs/BUG-010-MANAGED-NETWORK.md) |
| Prisma reports P1001 after schema validation | Check database reachability from the same environment. | [BUG-011](bugs/BUG-011-PRISMA-P1001.md) |

For current constraints see [known issues](../06-testing-and-quality/KNOWN-ISSUES.md).
