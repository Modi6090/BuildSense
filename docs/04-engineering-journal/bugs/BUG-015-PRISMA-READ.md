# BUG-015 — Prisma migration status failed in Docker

2026-12-13 · Resolved · API image · Local deployment verification

## Error and investigation

VERIFIED that Prisma deploy applied the webhook migration, then migrate status reported P3015, “Could not find the migration file at migration.sql.” All eight files existed. The tracked GitHub integration SQL had mode 0600. Docker copied it with root ownership and ran Prisma as node.

## Solution and verification

The [services stage](../../../infrastructure/docker/node.Dockerfile) grants read access to migration SQL inside the image. After rebuilding API and worker, the same non-root status check found eight migrations and reported the database up to date. No migration content or host permissions changed.
