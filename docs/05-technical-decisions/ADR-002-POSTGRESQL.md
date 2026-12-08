# ADR-002 — Use PostgreSQL with Prisma migrations

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-07 |
| Status | Accepted implementation, reconstructed rationale |

## Context

The foundation needs a durable organization identity and later tenant-linked integration records.

## Problem

Choose storage and schema evolution that can enforce relationship invariants.

## Alternatives considered

Alternative database evaluations are UNKNOWN.

## Decision

Use PostgreSQL and versioned Prisma migrations with the organization table as baseline.

## Reasons

Relational keys and deployed migrations fit the observed tenant model. The original notes explicitly establish the baseline.

## Trade-offs

Database provisioning, client generation and migration deployment become separate operational requirements.

## Consequences

Use a disposable relational database for drift and constraint tests.

## Related implementation

`bf599b4`, [database reference](../DATABASE.md).
