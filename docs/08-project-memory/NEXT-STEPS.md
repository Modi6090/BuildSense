# Next steps

| Priority | Task | Dependency and completion criteria |
| --- | --- | --- |
| 1 | Preserve and review Milestone 3 working-tree changes with their documentation in the normal Git workflow. | Confirm the feature ref and known local changes. Record the commit only when created. |
| 2 | Run a live Milestone 3 smoke test when the non-production prerequisites are available. | Set up a membership-aware gateway and OAuth App using the [GitHub guide](../GITHUB_OAUTH.md). Authorize a designated account, list accessible repositories, connect and disconnect a fixture repository, and verify tenant denial with a second authorized test context. Record observed outcomes without secrets. |
| 3 | Start P02-M04 when authorized. | Verify planned API and storage contracts, authenticated delivery, invalid signature rejection, replay handling, and durable event/run side effects on fixtures. |
| 4 | Start P02-M05 when authorized. | Depends on persistent event receipts. Demonstrate recoverable dispatch, deterministic job identity, and transient/terminal retry behavior. |
| 5 | Re-run Phase 2 acceptance before starting Phase 3. | Compare live acceptance data with the [historical QA matrix](../PHASE_2_QA_REPORT.md). Require an actual GitHub delivery and application path. |

The last application instruction was to stop after Milestone 3. This handbook task does not change that authorization. See [active tasks](ACTIVE-TASKS.md).
