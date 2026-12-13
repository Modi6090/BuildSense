# ADR-009 — Manage repository hooks with OAuth

Accepted 2026-12-13

## Context and problem

Manual configuration repeats secret handling and makes callback changes difficult to verify.

## Alternatives considered

Manual provisioning remains available. A GitHub App would change installation identity, permission grants and delivery routing. That migration is deferred.

## Decision and reasons

Enable management with a server-controlled HTTPS origin. Reuse tenant-bound OAuth credentials, the existing HMAC derivation and repository UUID. Store the provider ID and configuration fingerprint. Serialize changes using an expiring database lease. Match an existing manual callback only by exact URL during initial setup.

## Trade-offs and consequences

The OAuth user needs hook administration rights. A provider write and a local write cannot commit atomically. A retry checks for a matching remote hook. If a connection has no saved ID after a partial failure, inspect GitHub before changing hosts or disconnecting. Rotations require coordinated API restarts. A signed ping proves delivery at a point in time.

## Related implementation

See [manager](../../apps/api/src/hook-manager.ts) and [P02-M07](../03-milestone-reports/P02-M07-MANAGED-HOOKS.md).
