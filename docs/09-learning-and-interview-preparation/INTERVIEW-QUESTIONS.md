# Interview questions

1. **Why use PostgreSQL alongside Redis?** PostgreSQL owns durable organization and integration state. Redis supports the planned asynchronous queue. The current worker verifies Redis availability.
2. **How is an organization selected safely?** The external gateway verifies membership and supplies authorized upstream headers. The callback uses tenant scope from browser-bound state, and repository persistence queries carry tenant scope.
3. **How do you prevent duplicate connections under race conditions?** A tenant/provider repository unique constraint arbitrates concurrent inserts. A disconnected row can be restored with a conditional update.
4. **How is provider access established?** The selected server-side credential retrieves the authenticated account's explicit-access repository list and the connection path matches the provider ID there.
5. **How did you demonstrate history retention?** Create fixture run and event rows in disposable PostgreSQL. Disconnect, recheck rows and timestamp, reconnect and assert the same connection UUID.
6. **How would you explain the GitHub mock limitation?** Tests cover the local provider contract and failure mapping. Live gateway routing, provider policy and real consent require non-production acceptance.
7. **What would you do if a webhook returned 404?** Confirm the serving revision and route registration, then run distinct signature and replay checks with observable side effects.

See [project explanation](PROJECT-EXPLANATION.md) for a concise project narrative.
