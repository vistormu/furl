# detect backup restore via database epoch when rev catches up

status: done in 516d4da

`POST /api/sync` currently triggers `reset: true` only when `since > rev`. if a server is restored from an older backup and new writes push `rev` back up to or above a client's saved `since` checkpoint before that client syncs, the client never receives `reset: true`. it keeps stale rows, and the same `(id, rev)` can hold different content on different devices.

discovered by `fast-check` sync property testing during M4 ([0031](0031-verification-law-compliance.md)).

wanted:

- persist a database epoch/generation identifier (rotated on restore or fresh db creation) in sqlite metadata.
- include the epoch in `POST /api/sync` requests/responses (or treat a missing/mismatched epoch as a reset).
- trigger `reset: true` with all live rows whenever the client's epoch does not match the server's epoch, even when `since <= rev`.
- expand the `reset: true` property test in `tests/unit/sync.property.test.ts` to cover post-restore writes that surpass the client's prior checkpoint.

depends on: [0030](0030-unified-sync-and-op-cli.md), [0031](0031-verification-law-compliance.md).

exit gate: a client syncing after a backup restore followed by new writes pushing `rev >= since` receives `reset: true` and converges with the server; unit, property, and e2e tests pass.
