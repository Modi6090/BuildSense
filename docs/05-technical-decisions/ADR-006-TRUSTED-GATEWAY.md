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

## Clerk-backed authorization

The dashboard can use Clerk for sign-in and organization switching. Express verifies the Clerk session and authorized origin, requires the active organization's administrator role, and looks up the internal tenant through the nullable unique `organizations.clerk_organization_id` column. Provisioning the link is an operator action. Existing rows retain their UUIDs and relationships when the migration runs.

This approach adds managed identity with an optional deployment dependency, while keeping the existing gateway available for other identity systems. The alternatives were building sessions and membership locally or migrating to a self-hosted identity library. Both require more application ownership of session lifecycle and membership data. A GitHub App migration would address repository access for the worker and is independent of the sign-in choice.

The [Clerk setup](../GITHUB_OAUTH.md#use-clerk-for-devopsai-sign-in) documents configuration and callback routing. The callback and webhook continue to use their existing state and signature checks.
