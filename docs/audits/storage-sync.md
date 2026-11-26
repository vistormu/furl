# storage and sync experiment

measured 2026-11-25. the [version-one contract](../storage.md) works in the reference IndexedDB/Bun/SQLite adapters: all five browser configurations pass offline reopening, two-device receipt ordering, rejected-save recovery and local transaction failure checks. six small bend laws pass the stronger kernel check. this is isolated research, not a deployed sync service or a complete PWA release.

## implementation and proof boundary

[the codec](../../research/storage/codec.ts) preserves expressions, local definitions and linked UUID targets in a versioned entry. drafts use the raw editor form rather than requiring valid notation or unique finished variable names. unknown versions fail without resetting data. stable UUIDs map to temporary natural IDs only when the earlier bend parser/resolver checks a candidate library.

[the bend domain module](../../research/storage/domain.bend) owns candidate updates, dependency-based deletion decisions, publication gating, rejection projection, incoming draft replacement and replay commit selection. its laws establish rejection preservation, non-committing rejection/invalid-put/protected-delete decisions, retention of a draft for an own-save confirmation, and non-committing replay selection.

the laws are deliberately conditional on correctly delivered validation and replay inputs. they do not prove that the HTTP/SQLite adapter selects the right receipt, that the complete graph is valid, or that a browser/OS has durably committed data. the [check](../../research/storage/check.ts) exercises those boundaries using actual databases and browser/network behavior. the existing parser proof gate also runs as a dependency check; its broader coverage is recorded in [the parser audit](bend-parser-renderer.md).

[the server adapter](../../research/storage/server.ts) uses real SQLite files, immediate transactions, WAL and full synchronization. operation receipts and library revisions are stored atomically. the bend parser/resolver validates every candidate definition, including private locals and unused dependencies. malformed input or a client-supplied validation flag cannot bypass that gate.

[the client adapter](../../research/storage/client.ts) stores confirmed records, the queue, active identity and draft atomically in IndexedDB. projections use the same domain gate, keeping incompatible pending values separate from the valid saved-library view. a rejected payload survives for explicit retry with a new operation identity.

## checked scenarios

- encode/decode retains identity, text and bindings; renamed targets do not break linked IDs.
- an incomplete draft, including an unfinished local row, recovers after closing a page and reopening it offline from the service-worker resource cache. recovery never creates a library entry or sends draft data to the server.
- a valid offline save remains pending through network failure and page reopening, then synchronizes when online. automatic reconnection delivery is tested separately from manually driven race scenarios.
- an acknowledgement for the device's own previous save preserves subsequent draft edits. a winning record from another device replaces that draft, following the product's simple conflict rule.
- an older offline edit received after another device's save wins. client edit clocks are not in the protocol.
- an accepted mutation whose response is lost is replayed after a newer mutation. its original receipt returns, the revision does not advance, and the newer value remains.
- two independently valid offline changes that would form a cycle together are revalidated against current server state. the conflicting save is rejected, its payload remains recoverable, and the local saved projection stays valid. after the dependency is repaired, explicit retry uses a new identity and succeeds.
- deletion of an entry with dependents is blocked locally and independently at the server, with dependent IDs returned. deleting an unreferenced entry produces a tombstone that removes it on another device. a later received valid put can recreate it under the existing receipt-order policy.
- unknown wire/local/server schema versions are rejected without discarding the stored draft, queue or library.
- a full SQLite close/reopen retains accepted state. a consistent backup restores the same state and operation receipts; replay after restore remains idempotent.

## failure injection

an exception after writing a candidate record/revision but before writing its receipt rolls back the entire SQLite transaction; retry then commits normally. an aborted IndexedDB transaction leaves the previous local envelope byte-equivalent after canonical encoding and does not report a saved operation.

a server-side post-commit 503 simulates losing the receipt while retaining the committed mutation. the subsequent retry test detects implementations that would reapply it after a newer save. Playwright's offline mode independently verifies real failed browser requests.

the initial abort test found an IndexedDB error path that rejected with `null`; the adapter now returns an explicit transaction failure. the reconnection path coalesces triggers arriving while another sync is in flight. the final automatic-delivery check observes both server state and the durable outbox, rather than relying on an asynchronous browser polling predicate alone.

## browsers and persistence

| configuration | version | result |
| --- | --- | --- |
| chromium | 159.0.8154.6 | all storage scenarios pass |
| firefox | 159.0 | all storage scenarios pass |
| webkit | 27.2 | all storage scenarios pass |
| android emulation, chromium | 159.0.8154.6 | all storage scenarios pass |
| iphone emulation, webkit | 27.2 | all storage scenarios pass |

there are two independent browser contexts per device-race scenario. every configuration closes/reopens a page offline using actual IndexedDB and a resource-only service worker. chromium additionally closes its complete persistent browser context, then reopens the same profile and recovers its device ID, pending save and incomplete draft. full browser-profile restart was not exercised on the other configurations. emulated phones are not physical-device evidence.

## environment and reproduction

macos 27.2.1 arm64; bend 2.0.40, lean 4.34.0, bun 1.4.5, playwright 1.65.1 and typescript 7.0.2. SQLite is Bun's built-in adapter; no new global tools, managed configuration, accounts or homelab service changed. test databases and browser profiles live in temporary directories.

the final warm storage proof check took about 64 ms. the unminified research browser bundle was 165,810 bytes. these are single local observations, not production performance or power-loss guarantees. fixed research capacities inherited from the parser fixture remain experimental, not adopted app limits.

from `research/storage`:

```sh
BUN_INSTALL_CACHE_DIR=/tmp/furl-bun-cache bun install --frozen-lockfile
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/private/tmp/furl-playwright-browsers BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run check.ts
```

[the entry point](../../research/storage/check.ts) regenerates required bend modules, checks proofs and strict types, runs SQLite/codec cases, and starts loopback servers for the browser cases. generated modules and measurements are ignored; the observations above retain the results independently of temporary artifacts. no public service is started.

## limits and remaining integration

the contract's browser and server adapters remain proposed production choices. IndexedDB error handling is tested by transaction abort, not by filling a device disk. no physical power cut, mobile storage eviction, real tailnet/TLS deployment, backup schedule or future migration has been exercised. the service worker is a research cache fixture, not a complete install/update design.

future app work must preserve the separation between confirmed data, pending explicit saves and drafts, carry the graph gate into the real transaction, and implement the agreed save/discard/stay interface around workspace switches. the success of this adapter must not be presented as proof of those unimplemented UI flows.

## sources

- [Bun SQLite documentation](https://bun.sh/docs/runtime/sqlite), for transactions, WAL, serialization and adapter behavior.
- [SQLite VACUUM INTO](https://www.sqlite.org/lang_vacuum.html), for consistent live database snapshots and completion semantics.
- [IndexedDB documentation](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), for transactional request lifetimes and persistent browser data.
- [Playwright browser-context API](https://playwright.dev/docs/api/class-browsercontext#browser-context-set-offline), for isolated contexts and offline emulation.
- [the agreed product](../product.md), for draft/publication separation, receipt-order conflicts, rejection recovery and reference invariants.
