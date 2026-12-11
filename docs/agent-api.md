# private agent sessions

contract version 1 implements increment 1 of [the agent api](decisions/0004-agent-api.md). each stdio subprocess owns its sessions and receipts. it reads no browser workspace, library, storage or sync data.

## launch

install dependencies with `bun install`. the generated bend modules under `src/generated/bend` must already exist, as for the app. from the repository root, run `just mcp` or `bun src/mcp/server.ts`. stdout carries only mcp messages.

example client configuration (replace both absolute paths):

```json
{"mcpServers":{"furl":{"command":"/absolute/path/to/bun","args":["/absolute/path/to/furl/src/mcp/server.ts"]}}}
```

## tools

the sdk negotiates stdio and publishes input and output json schemas through `tools/list`. `src/mcp/contract.ts` defines the fields; `tests/unit/mcp.test.ts` freezes their schema fingerprint. unknown input fields are rejected. every output contains `contract_version: 1` and either `result` or `error`; errors also set mcp `isError`.

| tool | inputs | result |
| --- | --- | --- |
| list_targets | optional `kind`: `private` or `live` | `targets`, `next_cursor: null`; live targets use the hosted endpoint below; `kind` filters on the hosted endpoint too |
| describe_puzzle | optional `puzzle_id`; omit to list all | `puzzles` with ids, names, orbits, numbered slots, stable piece ids, views, legal moves, primitives and settings schema; `next_cursor: null` |
| create_session | `request_id`, `source: {puzzle_id}` | target metadata, solved with default settings |
| apply_sequence | `target`, `expected_revision`, `request_id`, `expression`, optional ordered `bindings: [{name, expression}]` | target metadata, `receipt: {request_id}`, expanded `turns` |
| inspect_cube | `target`, optional `sections`, `orbit`, `piece`, numeric `slot`, `sticker` | target metadata and requested sections; all sections by default |
| close_session | `target`, `expected_revision`, `request_id` | `target`, `closed: true`, `receipt: {request_id}` |
| evaluate_sequences | `sequences` (1 to 256 strings), and either `puzzle` with optional `setup`, or `target`; optional `filter: {okOnly?, solvedOnly?, maxMovedPieces?}` | `total`, `matched`, `results`: one entry per matching candidate, see below |

target metadata contains `target`, `workspace_id` (the private target id), `puzzle_id`, `active_entry_id: null` and opaque `revision`. discovery adds `label`, `kind: private`, `access: edit`, `connection: connected`.

### evaluate_sequences

a read-only batch search: apply many candidate sequences to one starting state in a single call and get one compact summary each, instead of one round trip and one context entry per candidate. it is available on stdio (`just mcp`) and on the hosted `/mcp` endpoint for observe and edit connections alike.

the starting state is exactly one of: `puzzle` (a puzzle id, solved), optionally followed by `setup` (a sequence applied first, for example a scramble); or `target` (an existing private session, from its current state). giving neither, both, or `setup` with `target` is `invalid_input`, as is an empty `sequences` array or more than 256 entries. a hosted target is the `private:` handle; a live workspace target gives `unknown_id`. the tool never creates, changes, touches or expires a session and records no receipt, so there is no `request_id` or `expected_revision`. every candidate starts from the same state; candidates do not build on each other.

a `setup` that does not compile or is blocked fails the whole call as `invalid_sequence` or `blocked_turn`, as in `apply_sequence`. a candidate that does not compile or is blocked never fails the call: its entry is `{index, sequence, ok: false, error}` with a one-line message. candidates are plain sequences in the puzzle's default notation (no bindings).

each successful entry has `index` (position in `sequences`), `sequence`, `ok: true`, `turns` (expanded turns), `solved` (the resulting state is solved), and the effect of the resulting state against the solved puzzle: `movedPieces` (pieces away from their solved slot or orientation), `cycles` (per orbit, the lengths of its closed piece cycles, longest first), `paths` (per orbit, the number of pieces on each open path, longest first: a path ends on cubies that are no single piece's home, as on shape-shifting cuboids and bandaged blocks), `twists`, `flips` and `centerRotations` (counts of pieces whose orientation differs) and `blockRotations` (bandaged blocks turned in place). from a scrambled start, `solved` tells whether the candidate solves it; the other counts describe the resulting position, not the change the candidate made.

`filter` keeps only matching entries, so searching many candidates returns few: `okOnly` drops failed candidates, `solvedOnly` keeps candidates that leave the puzzle solved, `maxMovedPieces` keeps successful candidates with at most that many moved pieces. all given conditions must hold. `total` is always the number of candidates evaluated and `matched` the number of entries returned.

inspection sections are `position`, `pieces`, `stickers`, `selection`, `view`, `playback`, `settings` and `editor`. position includes `solved` and domain orbit arrays: `pieces[slot]` is the stable piece index and `orientation[slot]` its puzzle-defined orientation. piece records expose `id`, `orbit`, `slot`, `orientation`. sticker records expose `id`, `piece_id`, `label`, `color`, and `location` with slot, orientation and original face. the slot and orientation together identify its current location. filters apply to piece and sticker records; position always reports the full state.

a whole-cube rotation (`x`, `y`, `z`) changes the puzzle state, so `solved` stays false until the cube is rotated back.

private playback is paused at the last expanded turn after applying a sequence. its timeline starts at the previously displayed state. inspection exposes step, length, direction, playing and pending turn. view distinguishes the default camera direction from the notation frame; physical rotation is encoded by puzzle state and the separate physical_rotation field is null. selection is empty. settings report the defaults used by this increment. editor reports the last successful expression and bindings, no diagnostics and its displayed revision.

identical successful writes retry to their original result, before revision checks. request ids belong to the connection, including after a session closes. different payloads with the same id fail. blocked or invalid sequences change no state or revision. idle sessions expire after one hour; directed reads and writes renew the lease, discovery does not. serialized sessions and receipts share a 64 mib budget. process exit releases all data.

## errors

these envelopes accompany `isError: true`:

```json
{"contract_version":1,"error":{"code":"unknown_id","message":"unknown private target"}}
{"contract_version":1,"error":{"code":"invalid_input","message":"input does not match tool schema"}}
{"contract_version":1,"error":{"code":"request_id_reused","message":"request id has a different payload"}}
{"contract_version":1,"error":{"code":"revision_conflict","message":"target revision changed","revision":"current-opaque-revision"}}
{"contract_version":1,"error":{"code":"scratch_limit","message":"connection scratch budget exceeded"}}
```

`invalid_sequence` includes `diagnostics` from the domain compiler: code, category, message, owner and half-open utf-16 `start`/`end` spans, plus `incomplete`. owner is the private target id. `blocked_turn` includes the zero-based expanded `index`, physical `move: {family, amount, reversed}`, and the puzzle's `reason`. state-dependent legality is checked against the entire candidate timeline before committing it.

for `?` on a 3×3×3, the diagnostic is `bad-character`, category `syntax`, message `unexpected character`, span `[0,1)`, and `incomplete: false`. for `m s` on a solved mixup, the blocked index is 1, move is `{family:14, amount:1, reversed:false}`, and reason is `the UB edge stands in the U centre across the standing slice`. the contract tests freeze both examples.

## live mode

`just dev` supports live access through vite: `/agent/browser` proxies websocket upgrades and `/mcp` proxies hosted requests to the bun server.

in furl settings, create an agent connection with observe or edit access. copy the command while it is shown; the token is shown only once. register the hosted endpoint with your client:

```sh
claude mcp add --transport http furl https://your-furl-host/mcp --header "Authorization: Bearer <token>"
```

replace the host and token with those shown in settings. use https outside loopback; localhost may use http. behind a trusted proxy, set `FURL_TRUST_PROXY=1` to use the last `X-Forwarded-For` address for failed-token rate limiting; otherwise furl uses the socket address. only enable this when the proxy appends that header. keep the token private. the server stores only its hash, and it remains valid after a restart. revoke it from settings to stop access immediately across all workspaces of that device. create another connection if the token is lost.

the hosted endpoint exposes live discovery, puzzle description, inspection, sequence reads, the seven write tools below and the private session tools. observe connections may read live targets only; edit connections may also write them. both may use private sessions. the hosted endpoint also serves the six private tools above, with the same inputs, outputs and errors as stdio. see private sessions below. closing the last furl tab makes live workspaces unavailable until a tab reopens. see [the hosted contract](agent-http.md) for authentication and [the wire contract](agent-wire.md) for commands, revisions and receipts.

## hosted private sessions

`tools/list` on `/mcp` returns the live tools and the private tools together. `list_targets` with `kind` `all` (default), `private` or `live` keeps private and live targets separate.

each connection has its own scratch store in server memory, with the limits of the stdio server: 64 mib of sessions and receipts per connection (`scratch_limit`, the write changes nothing), one hour idle expiry, cleanup on `close_session`, and request-id receipts. there is no cap on the number of open sessions; the byte budget bounds memory.

hosted scratch target handles start with `private:`. expired handles and handles from an earlier server instance return `unknown_id` even with no browser connected. request-id receipts count toward the connection’s 64 MiB budget until revocation or server restart.

two connections cannot see or address each other's sessions: another connection's session id gives `unknown_id`. both observe and edit connections may use private sessions, because they never touch a workspace, library or sync. revoking a connection deletes its sessions at once. nothing is saved to disk, and a server restart ends every private session, so old ids give `unknown_id`. run one furl instance; scratch stores are not shared. the local stdio server (`just mcp`) remains available offline.

## live writes

the hosted endpoint exposes `write_sequence`, `open_sequence`, `delete_sequence`, `playback` and `update_settings` for live targets with edit access. each takes `target`, `expected_revision` from the last read and a caller-chosen `request_id`; the other fields follow the [wire write contract](agent-wire.md#writes). camera pose writes are not supported yet; the settings tool accepts view selection only. private-session tools keep their existing inputs and behavior on both stdio and `/mcp`.

retry an uncertain write with the same request id and body. the mcp client uses that id as the command id, and the relay sends the retry to the original tab while it remains connected so the browser can replay its receipt. a timeout or tab loss after dispatch returns `outcome_unknown`; it does not mean the write failed. a revision conflict carries the latest revision. observe connections receive `access_denied` for writes without losing the connection. write results preserve the browser's receipt and report local save separately from pending sync.

the hosted endpoint publishes twenty-one tools. these include seventeen live tools (five for guides), plus `create_session`, `apply_sequence`, `close_session` and `evaluate_sequences`.

`create_workspace({ puzzle_id, name?, open?, request_id? })` saves a workspace with puzzle defaults and optionally opens it. blank names use the puzzle default. the result includes `workspace_id`, `target`, `puzzle_id`, `name`, `revision` and `active_entry_id`. unknown puzzles return `invalid_input`. `delete_workspace({ target, request_id? })` deletes a saved workspace and returns `workspace_id`, `target` and `deleted: true`. deleting the workspace currently displayed returns the tab to the collection. unknown and private targets return `unknown_id`. both tools require edit access and replay the original result for the same request id and inputs.

## live guides

the hosted `/mcp` endpoint exposes five guide tools (observe access for reads, edit access for writes, with `request_id` idempotency and `expected_revision` optimistic concurrency):

| tool | inputs | result |
| --- | --- | --- |
| list_guides | optional `target` (live workspace handle) | `guides`: `[{guide_id, workspace_id, title, revision, updated_at}]`, `next_cursor: null` |
| read_guide | `guide_id` | `guide_id`, `workspace_id`, `title`, `body`, `revision`, `updated_at`, `embeds`: `[{index, kind, ok, diagnostics}]` |
| write_guide | `target` (required on create), optional `guide_id`, `body`, optional `expected_revision`, `request_id`, optional `open` | `guide_id`, `workspace_id`, `title`, `revision`, `receipt`, `embeds`: `[{index, kind, ok, diagnostics}]` |
| open_guide | `guide_id`, optional `mode` (`read` or `edit`, default `read`) | `guide_id`, `mode`, `opened: true` |
| delete_guide | `guide_id`, optional `expected_revision`, `request_id` | `guide_id`, `deleted: true`, `receipt` |

`write_guide` validates that `body` contains a non-empty `# Title` heading (returning `invalid_input` if missing) and compiles every `player` and `result` embed against the linked workspace's puzzle, primitives and slugified library so agents receive immediate embed diagnostics on write. deleting a guide currently displayed in the connected tab navigates back to `/guides`.
