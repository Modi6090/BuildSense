# ADR-001 — Use pnpm workspaces and native TypeScript execution

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-07 |
| Status | Accepted, documented |

## Context

Four application processes share TypeScript configuration and packages, while Python dependencies have their own environment.

## Problem

Keep package resolution consistent across local development, CI and Docker.

## Alternatives considered

The earlier npm workspace is evidenced by `bf599b4`. Other package managers or build pipelines are UNKNOWN.

## Decision

Pin pnpm, link local dependencies with `workspace:*`, use frozen installs, and run API/worker TypeScript on Node 24 with separate strict checks.

## Reasons

The decision notes specify workspace links and a reproducible install contract. Runtime TypeScript support avoids a separate emit step for these services.

## Trade-offs

Toolchain versions and native runtime syntax support matter. A generated Prisma client is still needed.

## Consequences

CI and images install from the same lockfile. FastAPI retains separate pinned requirements.

## Related implementation

`0ba1488`, [manifest](../../package.json), [original decisions](../DECISIONS.md).
