# agent wire protocol 1

the contract between the mcp live client (`src/mcp/live.ts`, the agent), the relay (`server/relay.ts`) and the browser bridge (`src/agent/bridge.ts`). `src/agent/wire.ts` defines every frame and is frozen; this document gives the flow and ordering rules. it implements increment 3 of [the agent api](decisions/0004-agent-api.md): observe only. writes are [issue 0017](issues/0017-agent-live-access-write.md).

## transport

json text frames, one per websocket message, at most `maxFrameBytes` (256 KiB). two endpoints on the bun service:

- `/agent/browser`: the page's same-origin websocket. the relay closes with 4003 unless `Origin` equals the service's own origin.
- `/agent/link`: the mcp subprocess, outbound. the relay closes with 4003 if an `Origin` header is present (a web page must not reach it). use tls outside loopback.

an undecodable frame closes the connection with 4004. a frame that decodes but cannot be served gets an `error` or `reply` with a `wireError`. frames are strict: unknown fields are rejected, so a client may not add fields. `wireVersion` is 1 and appears on hello frames; a mismatch is a 4004 close.

## flow

pairing, once per grant:

1. a tab connects to `/agent/browser` and sends `hello {device_id, tab_id}` (the device id is the storage device identity). the relay answers `grants` with the device's grants and pending pairings, and repeats it to every tab of the device on any change.
2. the panel sends `pair_open {id, access}`. the relay replaces any pending pairing of that device, answers that tab with `pair_code {id, code, pairing_id, access, expires_at}` and broadcasts `grants`. the code is 8 characters from `A-HJ-NP-Z2-9`, valid `codeTtlMs` (5 minutes), single use. the code appears only in `pair_code` and is shown to the user, never logged.
3. the user gives the code to the agent. the mcp client connects to `/agent/link` and sends `hello {v, auth: {kind: 'code', code, client_name?}}`.
4. the relay checks the code atomically: it exists, is unexpired and unused, and marks it used before replying. it creates a grant with a random id and a secret of at least 32 random bytes (base64url), and answers `welcome {grant_id, access, device_id, device, secret}`. `secret` appears in this one frame and nowhere else; the relay keeps only a hash. failure is an `error` frame with `access_denied` and reason `bad_code`, `expired_code` or `used_code`, then close 4002. the relay rate limits failed codes (suggested: 5 per minute per remote address).
5. the mcp client keeps `grant_id` and `secret` in memory only. it never puts them in tool output, logs or files.

reconnecting uses `hello {auth: {kind: 'grant', grant_id, secret}}`; the relay answers `welcome` without `secret`. a wrong or revoked grant gets `access_denied` (`bad_grant` or `revoked`) and close 4002. a second connection for the same grant replaces the first (the old one closes 4005). whether grants survive a relay restart is the relay's choice; after loss the agent gets `bad_grant` and the user pairs again.

commands, per request:

1. the agent sends `{type: 'command', id, op, ...args}`. `id` is the request id, unique among that connection's in-flight commands (`invalid_input` / `duplicate_id` otherwise) and echoed in the reply.
2. the relay applies these checks in order and replies with `ok: false` at the first failure: the frame decodes; the grant is live (`access_denied`/`revoked`); `opAccess[op]` is at most the grant's access (`access_denied`/`observe_grant`); the op has a v1 schema (a reserved write op under an edit grant is `invalid_input`/`unsupported_in_v1`; an op not in `opAccess` is `invalid_input`/`unknown_op`); the device has a connected tab (`target_unavailable`/`device_offline`).
3. the relay routes and forwards `{type: 'command', id: <relay id>, request_id, grant_id, access, op, ...args}` to the browser. the relay id is unique per connection pair; the browser echoes it in `reply`.
4. the relay maps the reply back to the agent's `id` and forwards it. if no reply arrives within `commandTimeoutMs` (10 s) the relay answers `target_unavailable`/`timeout`. if the chosen tab closes first, `target_unavailable`/`tab_closed`. the observe ops never answer `outcome_unknown`; that code is for write ops whose effect may have happened.
5. after the reply the relay forgets the command. late replies are dropped.

routing. tabs send `presence {focused, open_workspaces, active_workspace_id}` after hello and on every change (a view opened, closed or focused, a tab focus change). for a command naming `workspace_id`, the relay picks, in this order: a tab with that workspace open and focused, any tab with it open (most recent presence first), the focused tab, the most recent tab. any tab can answer for a workspace that is not open there, from storage. `list_targets` is sent to every connected tab; the relay merges the replies: `workspaces` union by `workspace_id` (replies ordered focused tab first, then most recent presence; first entry wins), `views` concatenated, `next_cursor` null. the relay waits for all tabs or the timeout and merges what arrived; if none replied it answers `target_unavailable`. a tab that cannot see the others needs no other coordination.

device state. the relay sends `device {state}` to the agent when the first tab connects (`online`) and when the last tab closes (`offline`); `welcome.device` carries the current state. while offline every command is `target_unavailable`/`device_offline`. reopening furl restores access with no new pairing. the mcp client reports connection state from these frames.

revocation. the panel sends `revoke {id, grant_id}` from any tab. the relay deletes the grant, answers `ack {id}`, sends `revoked {grant_id}` to the agent and closes it with 4001, drops its in-flight commands, and broadcasts `grants`. revocation is device wide: every tab sees it and no workspace stays reachable. the bridge treats `grants` as the only source of grant state; it holds none of its own.

## commands and results

access: `list_targets`, `describe_puzzle`, `inspect_cube`, `list_sequences`, `read_sequence` need `observe`. `write_sequence`, `open_sequence`, `delete_sequence`, `playback`, `update_settings` are reserved, need `edit`, and have no schema in v1. the workspace id is the live target id the mcp client shows (kind `live`, access from the grant, connection from `device`); the mcp client adds `label`, `kind`, `access` and `connection` itself.

| op | args | result |
| --- | --- | --- |
| `list_targets` | none | every saved workspace on the device (`workspace_id`, `name`, `puzzle_id`, `active_entry_id`), including unopened ones and ones added after pairing, and every open view (`tab_id`, `workspace_id`, `focused`) |
| `describe_puzzle` | `workspace_id` | `puzzle_id`, `notation_version`, `revision`, and `settings` with the workspace's ordered primitive table. the mcp client merges this with its own puzzle definitions for the registered-puzzle fields; the browser sends only what is workspace specific |
| `inspect_cube` | `workspace_id`, optional `sections`, `orbit`, `piece`, `slot`, `sticker` | one consistent snapshot, see below |
| `list_sequences` | `workspace_id`, optional `cursor`, `limit` (default 100, max 500) | `active {entry_id, is_draft}`, entries (`id`, `name`, `status` valid or invalid, `sync` saved, pending, blocked or rejected), `next_cursor` |
| `read_sequence` | `workspace_id`, `entry` as `{kind: 'entry', id}` or `{kind: 'draft'}` | `entry_id` (null for an unnamed draft), `is_draft`, `name`, `expression`, ordered `bindings` (`local` name and expression, or `library` alias and `entry_id`), `diagnostics`, `notation_version`, `sync` |

every result except `list_targets` carries `workspace_id`, `puzzle_id` and `revision`. `list_targets` has no revision: it is discovery, and a client reads the revision with `inspect_cube` before any later write.

`inspect_cube`. sections default to all that apply. results hold the same fields as the private `inspect_cube` plus `active_entry_id` and `tab_id` (the tab that answered, null when answered from storage). the answering tab is authoritative: its editor draft, selection and playback cursor win over library sync. the snapshot is taken in one synchronous step, so all sections describe one moment. rules:

- an unopened workspace has no view: position, pieces, stickers, settings and editor come from storage (solved cube, no active draft); `selection`, `view` and `playback` need an open view. with `sections` omitted they are left out and named in `unavailable_sections`; if requested explicitly the reply is `target_unavailable`/`no_open_view` with the workspace id.
- `playback.step` counts completed expanded turns. mid animation it is the last completed turn and `pending_turn {index, move}` is the turn in flight; otherwise null. `direction` is 1 or -1.
- `view` keeps `camera_pose`, `notation_frame` and `physical_rotation` (the whole-cube rotations applied, as moves, possibly empty) separate.
- an unsaved invalid draft: `editor` has the raw `expression` and `bindings`, `valid: false`, `diagnostics` with spans (half open utf-16, owner is the workspace id), and `displayed_revision`, the revision of the last valid cube still shown. position, pieces and stickers describe that cube.
- filters apply to `pieces` and `stickers`; `position` is always complete.

errors use `wireError {code, message, reason?, workspace_id?, entry_id?, revision?}`. observe uses `access_denied`, `target_unavailable`, `unknown_id` (a workspace or entry that does not exist; a workspace deleted after discovery is `unknown_id`), `invalid_input` and, in the relay, the reasons listed in `errorReasons`. `revision_conflict`, `request_id_reused`, `invalid_sequence`, `blocked_turn`, `incompatible_puzzle`, `dependency_conflict` and `outcome_unknown` are in the enum for writes. the mcp client turns a `wireError` into the existing tool error envelope with the same `code` and `message`; it adds nothing from the grant.

## revisions

a revision is an opaque string made by the browser, compared for equality only; the relay and client never parse it. it is per workspace. the bridge must change it on every visible change: a committed turn, an edit to the draft or a library entry, a selection, a setting, a playback step or play state change, and the saved library or its sync status changing. equal revisions from the same tab mean equal observable state; two tabs may report different revisions for the same workspace, because their drafts and cursors differ. a pending animation does not change it until the turn completes. a cursor binds to the revision of its first page: a later page with another revision is `invalid_input`/`stale_cursor` and the caller restarts. a cached result is never a fresh observation: the client must not answer a read from an earlier result.

## the relay may and may not see

may: frame envelopes, `op`, workspace and entry ids, request ids, grant ids, access levels, tab presence ids and the fact of replies. it passes `result` and `error` through undecoded (`replyEnvelope`). it holds code and grant state in memory or in a store of its own.

may not: store or log results, pairing codes after expiry or use, or any secret in any form but a hash. the grant secret leaves the relay once, in `welcome`. it never forwards `secret` to the browser (the browser schemas cannot carry it) and never echoes it in `error` frames. log lines hold only grant ids, tab ids, ops and codes. it applies the access check from its own grant record, never from a field in the frame.

the bridge repeats the access check on every forwarded command (`access` must cover `opAccess[op]`, else `access_denied`/`observe_grant`) and rejects any op without a v1 schema. an observe grant therefore reaches no write path at either layer, and in v1 no write path exists.

## testing each side alone

`wire.ts` is the shared fixture: build frames with `encodeFrame` and check frames with the `decode*` functions.

relay (`tests/unit/relay*.test.ts`): open real websockets against the relay on an ephemeral port with a fake browser (hello, presence, pair_open, replies built by the test) and a fake agent. cover single-use and expiry of codes (inject the clock), wrong origin (4003), an `Origin` on `/agent/link`, access check ordering, routing choices from presence, `list_targets` merge, timeouts, last tab closing and reopening, revocation across two tabs, a grant that never appears in browser frames or logs, and that `result` passes through byte for byte. every frame it sends must decode with the matching `decodeRelayTo*`.

bridge (`tests/unit/bridge*.test.ts`): feed forwarded `command` frames into the bridge's handler and check the `reply` it returns with `decodeReply`, with no websocket and no relay. cover two open workspaces and a not-open one, an unsaved invalid draft, a selected sticker, a mid animation read with a pending turn, a workspace added after the first `list_targets`, a command with `access: 'observe'` for each reserved write op and the `access` check, and revision change after each visible change. the relay-facing half (hello, presence on view changes, `grants` applied to the panel) is tested with a fake socket that records sent frames and decodes them with `decodeBrowserFrame`.

mcp live client: connect to a fake relay speaking `relayToAgent` frames; check the secret stays out of tool results and `decodeReply` runs on every reply.
