# storage and sync

furl reads and writes locally in indexeddb. the homelab server keeps committed data in sqlite. bend owns sequence dependency checks and draft replacement decisions. see [product](product.md) for user behavior.

## browser storage

the indexeddb envelope holds the device uuid, the last server revision, confirmed sequences, workspaces and guides, one ordered outbox, and active drafts. sequence, workspace, guide and operation ids are generated before an offline write. the local projection and its outbox append commit together. drafts may contain unfinished text and bindings and stay on the device until saved.

guide records store `{id, workspaceId, body, updatedAt}` (the display title is derived from the mandatory leading `# Title` heading in `body`). a guide's `workspaceId` is fixed at creation and must reference a live workspace on put. deleting a workspace cascade-deletes its linked guides in the same logical action, and the 5s undo banner restores both the workspace and its guides together.

guide assets store `{id, guideId, name, mime, data, updatedAt}` (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, or sanitized `image/svg+xml`; max 2 MB decoded; `data` base64-encoded on the wire/sqlite and cached locally in indexeddb for offline use). a guide asset's `guideId` is fixed at creation and must reference a live guide on put. guide markdown references uploaded assets as `![alt](asset:<id>)` and renders them via `<img src="blob:...">` so svgs never run inline scripts. deleting a guide or its workspace cascade-deletes its assets, and the 5s undo banner restores them together.

confirmed rows and pending operations form the saved library. syntax, undefined names and cycles can be saved. those errors disable playback and analytics for the affected sequences. a pending operation with a missing target or a protected deletion is excluded from the projection. a server rejection retains the payload and reason in recovery. retrying a rejected sequence creates a fresh operation id. transport retries reuse the original id.

sequence entries keep their version-one source text, notation version, name and ordered bindings. a saved binding refers to a sequence uuid in the same library. new workspaces use the library key `<puzzleId>:<workspaceUuid>`. the migrated v0.1.0 workspace keeps the bare puzzle key and can inherit `furl.tabs.v1`. stored data for retired puzzles is retained. new puts require a registered puzzle.

workspace metadata and primitives hydrate into a memory snapshot for synchronous readers. the open tabs, active tab and library visibility are device-local under `furl.workspace-tabs.v1:<id>`. `?reset=1` clears the browser database and local storage and returns to `/`.

workspace records can include `stickerColors`, a sparse map of home faces (`U`, `D`, `F`, `B`, `R`, `L`) to six-digit hex colors. entries matching the puzzle palette are omitted, and the map is omitted when empty. faces without an entry use the active global palette preset, then the puzzle defaults. the mcp workspace settings schema is unchanged.

workspace records can include `stickerLabels`, a map of sticker ids (`<piece>/<face>`, no whitespace, at most 64 characters) to labels of 1 to 256 characters, with at most 512 entries. keys are stored sorted, empty labels are dropped, the map is omitted when empty, and `__proto__`, `constructor` and `prototype` are rejected. each label edit writes the stored row's labels to indexeddb at once and leaves its other fields alone. other workspace writes keep the stored labels. labels that v0.7.0 and earlier kept under `furl:sticker-labels:<id>` in local storage show while the record has none. after each successful sync they fill a record that still has none, only when they fit unchanged, and the local key is removed once the server's confirmed row has labels. a stale local copy never overwrites a synced label.

the `settings` table holds one row with the fixed id `00000000-0000-4000-8000-000000000001` and payload `{id, palette}`. `palette` is a preset id (`classic`, `furl`, `pastel`, `high-contrast`, `japanese`, `retro`). the last received put wins. puts must name a preset this build ships, but stored and remote rows accept any `[a-z0-9-]{1,32}` id, and the browser shows an unknown preset as `classic`. a device that never chose a preset has no row and shows `classic`. indexeddb envelopes written before the table existed gain an empty `settings` list.

on upgrade, the browser moves the old `furl.workspaces.v1` rows and pending workspace operations into indexeddb and copies tabs to their device-local keys. it removes the old envelope after the transaction commits. the first unified sync requests a baseline from revision zero because the old sequence and workspace checkpoints used different counters. old workspaces without a confirmed checkpoint can seed missing rows after the baseline. an existing server tombstone or a workspace with the same bare library key takes precedence. migrated device tabs follow that bare library across workspace ids.

## server and wire

the database shares `meta.revision` across `records`, `workspaces`, `guides`, `guide_assets` and `settings`. opening an older database raises the counter to at least the largest stored revision and creates any missing tables atomically. rows, tombstones, receipts, visitors and agent connections survive the upgrade.

`POST /api/sync` accepts `{since, epoch?, ops}`. each op has `table` (`records`, `workspaces`, `guides`, `guide_assets` or `settings`), its immutable operation uuid `id`, a target uuid `rowId` and `kind` (`put` or `del`). puts include the complete row payload as `fields`. record ops carry `deviceId`, and record deletes can include `puzzle`. same-origin and JSON checks apply. `/api/sync` is intentionally unauthenticated for now because furl runs on a self-hosted trusted network (homelab/tailnet).

the server processes ops in request order inside one sqlite immediate transaction. savepoints isolate invalid ops and bend dependency rejections. each changed row advances the counter and receives that revision. a delete of a live row writes a tombstone. deleting an absent row or a tombstone succeeds without advancing the counter. a later valid put can recreate a deleted id. receipts deduplicate retries, including semantic rejections. reusing the same op id with a different payload is rejected.

the response is `{rev, epoch, changes, rejected, reset?}`. changes carry the table, row id, `rev`, `deleted` and the row payload. record changes also carry the authoring operation and device ids for draft reconciliation. rejections carry the op id and reason, with dependent ids for protected deletes. normally changes include all rows newer than `since`, including tombstones. if `since` exceeds the server revision at the start of the transaction, the server still processes the pending ops and returns `reset: true` with all live rows at the resulting revision.

the database epoch is a random id in `meta.epoch`. a fresh database and an upgraded one that lacks it get one on open, and restore rotates it. the browser keeps the last epoch it saw as `serverEpoch` in its sync state and sends it with every request. when `since` is above zero and `epoch` is missing or differs from the server's, the server returns `reset: true` with all live rows even if `since <= rev`. a restore followed by new writes can push `rev` past an old checkpoint, and the epoch is what exposes it. `since: 0` never resets on epoch, and every response carries the current epoch. a browser upgraded from before epochs resets once. `resetEpoch` stays a separate local counter of how many resets the browser applied.

the browser applies changes, retires completed ops and writes the new checkpoint in one transaction. on reset it replaces both confirmed datasets with the live rows and retains drafts, recovery and pending ops queued during the request. remote winning edits replace the matching draft. a confirmation of the device's own save preserves subsequent draft edits. sync runs at launch, shortly after a local write, on reconnection, on foregrounding and every 15 seconds while visible. a transport failure leaves the outbox available for retry.

## terminal and backups

use `furl op [--db <path>] list [records|workspaces|guides|guide_assets|settings]`, `get <table> <id>`, `put <table> <id> <json|->` or `del <table> <id>`. the database path comes from `--db`, then `FURL_DB`, then `/data/furl.db`. a put takes the same complete payload as sync, including the matching row id. `-` reads json from stdin. list and get show live rows. writes use the sync transaction and appear at the next client sync. successful output is json.

sqlite uses wal and full synchronization. `VACUUM INTO` makes a consistent backup of both tables and the operation receipts. restore can discard writes that clients have already acknowledged, and `furl restore` gives the restored database a new epoch. see [deploy](runbooks/deploy.md), [backup](runbooks/backup.md) and [restore](runbooks/restore.md).

## app shell

startup requests persistent browser storage. the worker precaches the versioned app shell and sends api, agent and mcp requests to the server. navigation to a client route can use the offline shell. updates activate after the old worker's tabs close. vite dev clears the cached shell and unregisters its worker.

the visitor counter lives in sqlite and is available at `/api/visitors`. the browser posts once per session and displays its last known count offline.

workspace records can include `category`, a trimmed non-empty string of at most 60 characters naming the user's collection category. the field is omitted for uncategorized workspaces. categories exist only through this field: a category appears on the collection page when a workspace uses it and disappears when none does. names compare case-insensitively, and `uncategorized` is stored as no category.
