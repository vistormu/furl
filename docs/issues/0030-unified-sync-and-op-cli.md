# unify sync protocol, indexeddb storage and terminal op cli

status: done (`ffbbc58`, unpushed on `main`)

furl splits sync across `/sync/*` endpoints and `localStorage` workspaces, cannot recover automatically after a server backup restore, and has no terminal `op` commands, diverging from [0002_offline-and-sync.md](/Users/vistor/piwa/hall/laws/webapps/0002_offline-and-sync.md).

wanted:

- unify `rev` across `records` (sequences) and `workspaces` in sqlite, with a one-time migration for existing `/data/furl.db` databases.
- replace `/sync/*` with a single `POST /api/sync` taking `{since, ops}` and returning `{rev, changes, rejected, reset?}`.
- apply ops in order inside one sqlite transaction with per-op savepoints for rejections (preserving bend `decide()` dependency protection), idempotent `del` tombstones, and `reset: true` with all live rows when `since > rev`.
- add terminal `furl op` commands routing through the same server store methods so cli writes bump `rev`.
- move synced workspaces from `localStorage` (`furl.workspaces.v1`) into indexeddb alongside sequences with a one-time browser migration, keeping device-local `tabState` local.
- use one indexeddb outbox and `POST /api/sync` loop on the client, handling `changes`, `rejected` and `reset: true` (replacing the local store after a backup restore).
- update `docs/storage.md` and unit tests (`tests/unit/storage.test.ts`) to match.

depends on: [0028](0028-server-and-homelab-law-compliance.md).

exit gate: existing sqlite databases and browser storage migrate cleanly; sequences and workspaces sync via `POST /api/sync`; backup restore triggers `reset: true` recovery; `furl op` writes reach clients on sync; unit tests and builds pass.

candidate: webapp laws compliance (milestone 3 of 4)
