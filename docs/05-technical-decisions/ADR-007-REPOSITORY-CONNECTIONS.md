# ADR-007 — Check explicit GitHub access before connecting

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-08 |
| Status | Accepted implementation in the feature working tree |

## Context

Clients select repositories by provider ID, and multiple OAuth accounts may exist per tenant.

## Problem

Validate provider access while keeping local connection history stable.

## Alternatives considered

Original alternatives are UNKNOWN. An arbitrary public metadata lookup by ID would only answer visibility.

## Decision

Search the selected account's authenticated list for the ID, scope writes to the authorization tenant, and use soft disconnect with row reuse.

## Reasons

The list reflects explicit account access, while scoped uniqueness and stable local IDs retain connection integrity.

## Trade-offs

Connection may require several paginated requests and is subject to GitHub limits and a request deadline.

## Consequences

Clients can select the tenant account explicitly. Revoked tokens require reconnection. Dispatch and webhook setup remain later milestones.

## Related implementation

Working tree over `6dfe1f5`, [repository router](../../apps/api/src/repositories.ts), [P02-M03](../03-milestone-reports/P02-M03-REPOSITORY-MANAGEMENT.md).
