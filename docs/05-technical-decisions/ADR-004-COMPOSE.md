# ADR-004 — Use Compose with private local service networking

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-07 |
| Status | Accepted, documented |

## Context

Developers need repeatable versions and local service wiring across four apps and two dependencies.

## Problem

Expose convenient development entry points while limiting host-facing interfaces.

## Alternatives considered

Alternative environments are UNKNOWN. The host-runtime override is an implemented development path.

## Decision

Use Compose profiles and publish dashboard and API to loopback. Use an override for loopback DB and Redis ports.

## Reasons

Preserves service-name addressing inside Compose and supports host developers who need direct DB/Redis connections.

## Trade-offs

Requires Docker access. Host and container URLs differ. Production deployment requirements are separate.

## Consequences

Named volumes preserve state across ordinary shutdown. CI can discard its isolated stack.

## Related implementation

`bf599b4`, [Compose](../../compose.yaml), [host override](../../infrastructure/docker/host.compose.yaml).
