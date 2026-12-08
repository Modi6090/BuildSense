# ADR-006 — Authorize organization at the gateway and bind OAuth state

| Record | Value |
| --- | --- |
| Date of evidence | 2026-12-08 |
| Status | Accepted, documented |

## Context

The foundation has no native session or organization membership service.

## Problem

Establish verified organization scope at OAuth launch and defend its callback.

## Alternatives considered

The original roadmap proposed in-product identity and GitHub Apps. Evidence of a formal comparison is UNKNOWN.

## Decision

Use an external membership-aware gateway and private headers. Consume time-limited browser-bound state atomically, use S256 PKCE, and encrypt tokens with AES-256-GCM bound to tenant and account.

## Reasons

Allows authorization now with a defined upstream boundary. State, PKCE and credential encryption cover distinct trust transitions.

## Trade-offs

Deployment needs a gateway, correct header stripping, and encryption key management. OAuth `repo` scope is broad when private access is enabled.

## Consequences

A live provider check requires the external identity and OAuth setup. Mock tests exercise the application contract.

## Related implementation

`6dfe1f5`, [GitHub guide](../GITHUB_OAUTH.md), [P02-M02](../03-milestone-reports/P02-M02-GITHUB-OAUTH.md).
