# ADR-005 — Enforce tenant consistency and integration identities in SQL

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-08 |
| Status | Accepted, documented |

## Context

GitHub IDs and tenant-owned local records coexist. Retries can arrive concurrently.

## Problem

Prevent cross-tenant links, duplicate identities, and accidental loss of history.

## Alternatives considered

No original alternatives comparison is preserved. Application-only checks would lack a database constraint under concurrent use.

## Decision

Use composite tenant keys, scoped account and repository uniqueness, global delivery UUID uniqueness, and distinct workflow run attempts. Preserve repository history on disconnect.

## Reasons

Database constraints enforce invariants across application instances. Stable local IDs retain history.

## Trade-offs

Composite keys require careful relation mapping. Tenant-scoped endpoint authorization remains necessary.

## Consequences

Later handlers can build on durable identifiers, delivery constraints and an indexed dispatch marker.

## Related implementation

`6dfe1f5`, [database design](../01-architecture/DATABASE-DESIGN.md), [P02-M01](../03-milestone-reports/P02-M01-DATABASE.md).
