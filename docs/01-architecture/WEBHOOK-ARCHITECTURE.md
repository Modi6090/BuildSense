# GitHub webhook architecture

A repository-scoped GitHub webhook posts raw JSON to `POST /api/webhooks/github?connectionId=<DevOpsAI repository UUID>`. The API verifies GitHub's HMAC-SHA256 over the exact bytes before decoding JSON. The connection UUID selects a dedicated signing secret derived from an independent server master key. A secret provisioned for one connection cannot authorize another, including a connection to the same GitHub repository in a different tenant.

The application checks the signed repository ID and full name against an active connection. The tenant is derived from that row. A transaction locks the repository against concurrent disconnection, inserts the unique delivery, and projects the workflow run attempt. A duplicate in the same connection returns success without another write. A delivery ID already used by another connection receives the same response as an unavailable connection.

Only validated workflow fields are retained. The workflow run identity includes the attempt number. Provider update timestamps and status precedence prevent earlier deliveries from rolling back a newer or completed projection. Signed ping and unsupported events are acknowledged without state changes. Signed webhooks do not require browser gateway headers. Expose only the intended webhook route publicly and preserve the raw body and query string.

See the [GitHub integration guide](../GITHUB_OAUTH.md) and [API reference](../API.md).
