# harden property tests and playwright e2e to comply with verification law

status: done (`f48847a`, unpushed on `main`)

furl lacks property-based sync tests and shares one server instance across all playwright e2e specs instead of verifying server state via cli `op` commands against a fresh server per test, diverging from [0003_verification.md](/Users/vistor/piwa/hall/laws/webapps/0003_verification.md).

wanted:

- add `fast-check` property-based tests covering sync reconciliation, op idempotency, tombstones, `reset: true` recovery and dependency/rejection edge cases.
- update `scripts/check.ts` so playwright e2e runs against a fresh seeded server per test rather than one shared server across specs.
- update e2e specs (`tests/e2e/storage.ts`, `tests/e2e/acceptance.ts`, `tests/e2e/site.ts`, `tests/e2e/agent.ts`) to verify server state through `furl op` commands instead of raw `/sync/*` fetches, keeping `setOffline` coverage across browsers.

depends on: [0030](0030-unified-sync-and-op-cli.md).

exit gate: full `bun run check` passes (bend proofs, `tsc --noEmit`, unit and property tests, client/server builds and multi-browser playwright e2e).

candidate: webapp laws compliance (milestone 4 of 4)
