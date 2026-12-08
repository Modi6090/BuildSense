# Deployment guide

The checked-in deployment path is local Compose and CI smoke verification. Production hosting, an external production gateway, a backup schedule, and release automation are **UNKNOWN** from repository evidence.

For an authorized integration environment:

1. Identify the revision and verify that required working-tree features are included in the deployment artifact.
2. Build the Node and Python images with the checked-in Compose and Dockerfiles.
3. Configure a dedicated PostgreSQL target, apply migrations, and verify service health.
4. Set GitHub OAuth configuration and deploy behind the membership-aware gateway using the [OAuth guide](../GITHUB_OAUTH.md). Keep the upstream private and use the configured HTTPS callback.
5. Run manual smoke checks with a designated fixture account and repository. Record fixture type, revision and test outcomes without writing credentials to the record.

For CI behavior and limits see [test strategy](../06-testing-and-quality/TEST-STRATEGY.md). For rollback decisions, document image and migration compatibility before deployment. No production rollback procedure is established.
