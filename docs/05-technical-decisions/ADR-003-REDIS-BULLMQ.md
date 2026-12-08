# ADR-003 — Establish Redis and BullMQ queue boundary

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-07 |
| Status | Accepted scaffold, reconstructed rationale |

## Context

The worker boundary is intended for asynchronous failure processing.

## Problem

Prepare queue infrastructure and report dependency availability.

## Alternatives considered

Evaluations of other brokers are UNKNOWN.

## Decision

Create the named BullMQ queue on Redis and implement dependency-sensitive worker health.

## Reasons

An independent queue boundary gives future asynchronous work a dedicated process. The initial source wires health to a Redis ping.

## Trade-offs

A new dependency can make the worker unhealthy. Queue availability does not prove job processing or durability across systems.

## Consequences

Durable publishing, idempotent jobs and retries need future implementation and acceptance tests.

## Related implementation

`bf599b4`, [worker source](../../apps/worker/src/index.ts), [baseline QA](../PHASE_2_QA_REPORT.md).
