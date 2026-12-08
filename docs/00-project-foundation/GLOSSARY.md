# Glossary

| Term | Meaning in DevOpsAI |
| --- | --- |
| Tenant | A DevOpsAI organization used to scope authorization and stored records. |
| Trusted gateway | External authentication and membership enforcement layer that supplies private upstream headers. |
| OAuth state | A one-time value tied to an authorized tenant and browser. The database stores digests. |
| PKCE | Proof Key for Code Exchange. GitHub receives an S256 challenge and the exchange supplies the verifier. |
| GitHub repository ID | Provider identity serialized as a decimal string by the API. |
| Repository connection ID | DevOpsAI UUID used when disconnecting a repository. |
| Delivery ID | GitHub delivery UUID with a database uniqueness constraint in the event model. |
| Run attempt | A single execution attempt under the GitHub run ID. |
| Schema drift | Difference between an applied database schema and the Prisma data model. |
| Liveness / readiness | The API answers a process-liveness route. The worker checks Redis availability before declaring itself healthy. |
