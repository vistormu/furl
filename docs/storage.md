# storage and sync

saved library state, explicit pending saves and the active draft are separate durable records. [product](product.md) owns the agreed offline and conflict behavior; this document defines the version-one storage and delivery contract. [the storage experiment](audits/storage-sync.md) tests it without deploying a homelab service.

use IndexedDB for browser persistence and a Bun HTTP adapter with SQLite in the homelab for v0.1. bend owns candidate-library transitions, validation and draft replacement decisions; adapters own database, browser and network effects.

## identities and stored content

sequence, device and operation identities are independent UUIDs generated before any offline save. a sequence keeps its identity across rename, edit, sync, deletion and a later received save for that identity. a device identity persists with that browser's local database. an operation identity identifies one immutable explicit save/delete intent, not a retry attempt.

a saved entry carries schema version, puzzle identity, notation version, optional display name, expression text and an ordered binding list. local bindings preserve their names and expression text. library bindings preserve an alias and the target sequence identity. source text is retained; generated ASTs, research numeric IDs and rendered transforms are not the persistence format.

versions start at one. the reference codec supports only schema/notation one and registered puzzles (`3x3x3`, or `3x3x3:<workspaceUuid>` for one workspace's library). unknown versions are rejected without overwriting the original data. each future migration must be explicit and tested; a failed decode must never silently start a fresh library. stable stored identities are mapped to temporary puzzle/compiler IDs only at the domain boundary.

## browser state

the logical browser record contains the device identity, last confirmed server revision and records, an ordered outbox, the active sequence identity and the active draft. the reference adapter stores this envelope in one IndexedDB record so changes to related fields commit atomically; a later physical layout must preserve those transaction boundaries.

1. draft recovery writes the raw editor entry locally, including incomplete expressions, unresolved names and unfinished binding rows. it neither creates an outbox operation nor updates the saved library. a draft recovery write is acknowledged only after its transaction commits.
2. auto-saving a named sequence validates schema and target-reference existence against locally visible saved versions. named sequences with syntax, undefined-name or cycle errors still save locally and queue for sync, showing their error and disabling playback and analytics for themselves and dependents until fixed. a successful local transaction stores the immutable save operation and updates its pending projection together. it clears only a matching draft; a subsequent or different draft is retained. saving is not reported successful if this transaction aborts.
3. locally saved pending entries are visible to dependents on that device. transport has not yet confirmed them to other devices. the outbox survives closing the app, browser restart and connection failures.
4. confirmed state plus valid pending operations forms the local saved-library projection. after an incoming change, a pending operation that violates deletion protection or references a deleted target is excluded from that projection and identified as blocked, while its payload and delivery intent remain available.
5. terminally rejected saves remain in recovery state with their payload and reason. they are not treated as confirmed entries or silently reapplied to dependents. editing starts a local draft; an explicit retry creates a new operation identity and revalidates against current server state.

transport retries reuse the original operation identity and identical payload. rejected-intent retries use a new identity because they are a new request for validation after circumstances may have changed.

### workspaces and the visitor counter

saved named workspaces live outside the frozen v1 sequence codec and sync through their own same-origin endpoints (`GET /sync/workspaces` and `POST /sync/workspaces`) backed by a `workspaces` table in the same SQLite database (included in `VACUUM INTO` backups). the browser keeps them in `localStorage` under `furl.workspaces.v1`: `{version: 1, workspaces: [...], sync?: {revision, outbox}}`, each with `id`, `puzzleId`, `name`, `background` (`#rrggbb`), `defaultView`, the ordered `primitives` (`symbol` plus legal-move id), `libraryKey` and its own device-local open-tab state (`tabState`: tabs, active tab, library open). `tabState` stays local to the browser; workspace metadata, primitives and deletions (tombstones) sync with last-received-save semantics and an offline outbox. `?reset=1` clears it with the rest of local storage and returns to `/`. each workspace has its own sequence library: its entries carry `puzzle: "<puzzleId>:<workspaceUuid>"` (the codec also still accepts a bare puzzle id: v0.1.0 sequences, drafts and `furl.tabs.v1` tabs with the bare key move on first visit into one migrated workspace whose `libraryKey` is that bare id, and every new workspace gets its own key), so same-puzzle workspaces never share sequences and a saved reference cannot cross libraries. a draft recovered from IndexedDB opens only in a workspace that does not already have it open.

workspace primitives map letter-only symbols to puzzle legal-move ids (symbols are letters only because the lexer reads trailing digits as counts). the sequence compiler indexes each workspace's primitive table directly so expanded turns keep the workspace's own symbols, and resolves each index into its view-relative physical move at the puzzle-engine and renderer boundary.

the home page's visitor counter is one SQLite row (`visitors`, `id = 1`) beside the library tables: `GET /api/visitors` returns `{count}`, same-origin `POST /api/visitors` increments it and returns the new value. the browser posts once per session (`sessionStorage`), then only reads; offline it shows the last count it saw. `/api/*` is never cached by the service worker, and unknown paths without a file extension get the app shell so client routes survive a reload.

## server transaction

fully decoded mutation bodies enter the server's serialized transaction path. their admission/commit order is the meaning of “received” for the product's last-received-save rule; client edit timestamps do not select winners. rejected attempts do not advance the accepted library revision.

for each mutation, the server:

1. looks up the operation identity before revalidation. an identical replay returns its original receipt without applying another mutation or assigning a new revision. reusing an identity with another payload is rejected.
2. constructs the candidate from the latest committed library. deletion checks identify dependent entries and reject protected deletions. put checks verify schema validity and that every linked library target exists in the same puzzle and is not deleted. named entries containing syntax, undefined-name or cycle errors are accepted and stored so auto-save works seamlessly across devices; the client flags their errors and disables playback and analytics until fixed. the client cannot supply a trusted “valid” flag.
3. on acceptance, stores the changed entry/tombstone, increments the server revision and writes the durable receipt in one transaction. on semantic rejection, stores the rejection receipt without changing library records or the revision. database failure rolls back the record, revision and receipt together.

SQLite's reference adapter uses an immediate transaction, WAL and full synchronization. the full candidate graph is checked by the bend parser/resolver pipeline inside that transaction. the small storage laws assume the validator's result; database and adapter correctness are established by integration tests, not by those laws.

both deletion and save participate in receipt order. a later received valid save for a deleted identity recreates that entry; it is not suppressed by an earlier tombstone or an older client edit date. this follows the agreed last-received policy. protected deletions still fail even if an offline client believed the entry was unused.

## delivery and reconciliation

the versioned same-origin API accepts one immutable mutation at a time and returns its durable accepted/rejected receipt. the reference endpoints are `POST /sync/mutations` and `GET /sync/snapshot`; wire fields and validation are in [the codec](../research/storage/codec.ts). snapshots include current records and retained tombstones, their server revisions, and the responsible operation/device identities. the snapshot is one consistent database read.

send pending operations in device queue order. retain acknowledged operations until a complete snapshot covers their accepted revision; this avoids losing optimistic state between receipt and snapshot. when a receipt is lost, resend the same intent. a replayed old receipt must not turn into a new write or roll back a later snapshot.

apply a new snapshot and retire covered operations in one local transaction. never replace a newer checkpoint or record revision with an older one. a new full snapshot cannot omit a previously known identity; deletions require tombstones. an unknown or invalid snapshot leaves local drafts, queue and checkpoint intact.

an incoming winning record from another device replaces the active draft for that entry. a receipt confirming this device's own prior save preserves edits made after that save. those are confirmations of an existing intent, not competing edits from another device. a winning deletion removes the active deleted entry. no merge or conflict-resolution interface is introduced.

request delivery after a durable explicit save, on reconnection/startup and when returning to the app. the research adapter also polls while foregrounded and coalesces triggers during an in-flight attempt. transport failure retains the intent and reports failure; rejected intents are not automatically resent with new identities.

## app shell and service worker

startup requests persistent browser storage without waiting for the browser's decision.

each build precaches its html shell, public files and emitted assets under the package version and a content hash. font precaching uses woff2. the active worker serves its own cached shell for client routes, keeping html and assets on the same build. sync, api, agent and mcp requests always go to the server.

new workers install in the background. an update activates after all tabs controlled by the previous worker close and is used on the next launch. activation removes older furl shell caches. on an initial visit the worker starts controlling the page on the next navigation.

vite dev serves a worker that clears caches and unregisters itself so subsequent reloads use the dev server.

## backup and deployment boundary

homelab backups cover committed records, tombstones and processed-operation receipts together. preserving receipts is necessary so a restored server does not reapply an old transport retry as a new winning save. device-only drafts and unreceived saves are not part of the homelab backup.

operational steps are in [deploy](runbooks/deploy.md), [backup](runbooks/backup.md) and [restore](runbooks/restore.md).

use a database-aware consistent snapshot, not an uncoordinated copy of the main SQLite file while WAL writes are active. the experiment verifies `VACUUM INTO` and restoration, including receipt replay after restoration. deployment must finish and verify a snapshot before making it available to the actual backup system.

retention, schedule, tailnet/TLS routing, filesystem location and deployment packaging remain integration work. no real backup job or homelab service has been configured. the reference endpoints run only on loopback with temporary test data; they do not establish deployed authentication or operational durability.

stored data (the local library, outbox and draft, and snapshots from the server) may name a puzzle this build no longer ships. such records are kept but not shown, so removing a puzzle never makes the library unreadable; new writes must still name a known puzzle.
