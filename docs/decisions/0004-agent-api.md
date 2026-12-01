# agent access to furl

an agent can inspect the exact cube a person is viewing, edit that workspace, or conduct an experiment in a private session. the learner directs the conversation. tool results describe puzzle state and actions without imposing a tutoring policy.

## agreed scope

pair once per device for access to every existing and future workspace. experiments stay private to the agent and furl cleans them up automatically. only an explicit write to a user workspace puts work in its editor, library or sync outbox.

## stack and ownership

use the official typescript mcp sdk in a local bun subprocess launched by the agent client over stdio. publish typed tool inputs and structured outputs with json schema. negotiate the protocol through the sdk. version the furl contract independently, starting at 1. pin a tested sdk release during implementation. [official sdks](https://modelcontextprotocol.io/docs/sdk) · [stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

the subprocess runs private sessions using furl’s registered puzzle definitions, compiler, view mapping and playback rules. load the same generated bend code and typescript adapters as the app. three.js stays in the browser. keep private sessions, checkpoints and receipts in memory in the stdio subprocess. disconnect or process exit releases all scratch data. [web stack](0001-web-stack.md) · [architecture](../architecture.md)

for live access, add a relay to furl’s existing bun service. the browser opens a same-origin websocket while the paired device has furl open. the local subprocess connects outbound to that relay using a pairing code supplied by the user. use tls outside loopback, validate browser origin, exchange a single-use expiring code for a revocable device-scoped grant, and support observe or edit access. keep grant credentials outside tool outputs. the relay forwards commands and replies. the browser reads the editor and performs edits through the same actions as its ui. its local draft, selection and playback cursor are authoritative even while library sync is pending. closing the last tab makes the device unavailable until furl reopens. revoking pairing ends access across workspaces. private sessions work offline.

## targets and observations

discovery lists every workspace on the device by stable id and every open view by tab id, workspace id and focus state. the browser can read and edit a background workspace’s library and settings without navigating the user’s tab. inspecting current playback, camera or selection requires an open view. a fork from an unopened workspace starts solved with its library and settings. a private target owns a copy of one workspace, including its library, active draft and bindings, start position, current turn, notation frame and settings. forking captures these together and pauses the copy. changed settings and saved entries in that copy belong to the private session. to bring work back, read the private entry and write it to an explicitly addressed live workspace using the destination’s current revision. linked entries must resolve there.

every target read returns its id, workspace id, active entry id if any, puzzle id and opaque revision. each committed turn, edit, selection or setting change visible through the api advances the revision. a snapshot taken mid-animation describes the last completed turn and reports the pending turn separately. camera pose, notation frame and physical puzzle rotations are distinct fields. an invalid draft includes diagnostics and identifies the revision of the last valid displayed cube. [product](../product.md) · [language](../language.md)

## tool contract

tool names below are the public names. ids are opaque strings. steps count completed expanded turns, starting at zero. omitted optional fields preserve their current values on update. collection reads accept an optional cursor and limit and return a next cursor or null. cursors bind to a revision. all target writes below also require an expected revision and a request id.

| tool | inputs | result and effect |
| --- | --- | --- |
| list_targets | optional kind, live or private | accessible targets, labels, access mode, workspace, puzzle and connection state |
| describe_puzzle | registered puzzle id, optional target for workspace notation; omit both to list puzzles | supported pieces, slots, orbits, views, legal move vocabulary, primitive mappings and settings schema; state-dependent legality is checked at execution |
| create_session | request id, source as puzzle id, checkpoint id or target id with expected revision | new private target and revision; a puzzle id starts solved with default settings |
| close_session | private target | deletes that private session and its own checkpoints; forked copies remain independent |
| inspect_cube | target or checkpoint, requested sections, optional orbit, piece, slot or sticker filter | one consistent snapshot; sections are position, pieces, stickers, selection, view, playback, settings and editor. pieces report stable id, orbit, current slot and puzzle-defined orientation. stickers report label, color and location. view reports camera pose and named frame. playback reports step, length, direction, playing and pending turn |
| checkpoint | target, expected revision, request id, optional label | immutable private snapshot id and source revision, including the workspace context needed to fork or replay |
| compare_cubes | two checkpoint ids, optional orbit or piece filter | identity, piece ids with before/after slots and orientations, permutation cycles and orientation changes relative to the first checkpoint; reject incompatible puzzle definitions |
| list_sequences | target | library entry ids, names and validation status, plus the active draft identity |
| read_sequence | target, entry id or active draft | raw name, expression, ordered local and library bindings, diagnostics and notation version |
| write_sequence | target, destination as active draft, existing entry id or new entry, name, expression and ordered bindings | replaces the addressed content; returns entry identity, diagnostics, cursor and local save status. a new unnamed entry is a draft; named entries follow furl auto-save rules |
| open_sequence | target, entry id | activates that entry with the workspace’s normal tab and playback behavior |
| delete_sequence | target, saved entry id | applies normal dependency protection and returns local save status or dependent ids |
| apply_sequence | private target, expression and optional bindings | compiles in the current frame and library, uses the displayed cube as the new starting position and ends at the last turn with a replayable timeline. a blocked turn returns its index and leaves the session at its original revision |
| playback | target, action as seek(step), step(signed count), play or pause | updated cursor and play state; seek and step pause, using the active draft’s compiled timeline. private play runs the same turn schedule and can be paused or sampled |
| update_settings | target, patch grouped by workspace, editor or view | validated effective settings and persistence scope for each change. workspace includes name, background, default view and ordered primitive table. editor includes inverse, simplify, analytics and speed. view includes camera, zoom and selected piece or sticker. describe_puzzle supplies supported fields, types and ranges |

live sequence writing and playback are separate actions so an agent can type in the editor, inspect compilation and then play the sequence with the user. setting a workspace default and moving the current camera follow their respective ui behavior. changing puzzle means choosing another live target or starting a private session for that puzzle. library references use stable entry ids within the destination library. report pending sync separately from browser-local success. [storage](../storage.md)

## scratch limits

release a session and its checkpoints on close. during long connections, expire private sessions and standalone live checkpoints after one hour without a directed read or write. discovery and playback ticks do not extend the lease. sweep on a timer and before allocating. cap serialized scratch data, including receipts, at 64 mib per connection. reject writes exceeding that budget atomically with scratch_limit. expiry and quota apply only to the private store.

## conflicts and recovery

validate revisions at the owner of the target. serialize revision checks with command execution. compare the addressed workspace and editor identity before editing a live target. return a conflict with the latest revision when the user has moved or edited since inspection. the caller inspects again before deciding whether to retry. a failed multi-field patch applies no fields.

a successful write returns the resulting revision and a receipt keyed by grant or stdio connection plus request id. identical retries return the original outcome; reuse with a different payload fails. private receipts commit with the mutation. for live actions, the tab keeps receipts for its connection lifetime and checks them before revision checks. if the tab disappears after dispatch and before acknowledgement, report outcome_unknown. reconnecting under a new grant requires inspection before another write. never use a cached live snapshot as a fresh observation.

return typed tool errors with code, message and relevant fields. codes include access_denied, target_unavailable, revision_conflict, unknown_id, invalid_input, invalid_sequence, blocked_turn, incompatible_puzzle, dependency_conflict, request_id_reused and outcome_unknown. compiler errors include source spans; blocked turns include the zero-based expanded turn index, move and puzzle reason. an editable invalid draft is a successful write with diagnostics.

## implementation increments

1. private solved session, puzzle discovery, execute and inspect. check results against the same sequence in the browser, including a state-dependent blocked move.
2. checkpoints, forks, comparison and cleanup. create two private forks on one connection from a scrambled position, change one and verify the original and sibling stay identical. use two stdio clients to verify that neither can discover or address the other’s scratch. test idle expiry, the size limit and process exit. verify user libraries and the sync outbox contain no experiment data.
3. observe-only live pairing. verify discovery of unopened workspaces and workspaces added after pairing. verify that two browser tabs, an unsaved invalid draft, a selected sticker and a mid-playback read each identify the correct cube and frame.
4. shared sequence editing, playback, settings and library actions. verify a concurrent user edit causes a revision conflict, a lost reply can be retried once effectively, and revocation ends access. compare visible behavior and offline save status with the equivalent ui actions.

the first implementation assignment covers list_targets, describe_puzzle, create_session from a puzzle id, apply_sequence, inspect_cube and close_session over real stdio. connect an sdk client, discover the schemas and drive those calls end to end. deliver a reproducible local launch command. freeze the exact field schemas and error examples with contract tests as each tool lands.

before the live-access increment, settle the user-facing pairing, access-level selection and revocation flow and obtain the desktop and mobile design references required by [the workflow](../process.md). verify device-wide revocation across two tabs, rejection of edit calls under an observe grant and loss of the browser connection during a write.

each increment implements a subset of this contract. check sdk compatibility with bun and exercise the remote-browser relay on the deployed origin before treating either integration as verified.

## pairing panel without figma (owner, 2026-11-30)

the owner waived the desktop and mobile figma references for the pairing interface. build a minimal panel in the existing settings area: show the pairing code entry or confirmation, the access level (observe or edit), the connected agent state and a revoke button, using the app's existing styles and components, with no new visual language. the owner will iterate on the design once it works. every other rule of [the workflow](../process.md), including live desktop and mobile screenshots, still applies, but the reviewer compares them against the existing screens instead of figma frames.

## live access over a hosted endpoint (owner, 2026-11-30)

furl is public and has no accounts, so live access must be simple and independent of any hosting stack. this replaces the pairing code and the outbound relay connection from a local stdio process described in the stack section above, for live access only.

the furl server hosts a streamable-http mcp endpoint at `/mcp` on its own origin. the panel creates a connection for the current device: the owner picks observe or edit, and furl shows one ready-to-paste command containing the endpoint url and a bearer token. the token is long-lived, bound to that device and revocable from the panel; the server stores only its hash. the endpoint calls the relay in-process, so the browser bridge, the wire commands, revisions and receipts from [issue 0016](../issues/0016-agent-live-access-observe.md) and [issue 0017](../issues/0017-agent-live-access-write.md) stay as they are. remote use needs https, `localhost` does not. private sessions stay on the local stdio server and keep working offline. oauth consent can be added later on the same grants. the browser link stays a websocket until a proxy problem is shown.

the rest of the decision, including tool names, revisions, receipts, errors and scratch limits, is unchanged.

## private sessions on the hosted endpoint (owner, 2026-11-30)

agreed direction, to be implemented in a later session: the hosted `/mcp` endpoint also offers the private-session tools (`create_session`, `apply_sequence`, `close_session`, and `inspect_cube` and `describe_puzzle` on private targets), so one url and one token cover experiments and live access. each token owns a scratch store in server memory with the limits already defined in [scratch limits](#scratch-limits): 64 mib including receipts, one hour idle expiry and cleanup on close, with no separate cap on open sessions because the byte budget already bounds memory. nothing is persisted: a server restart wipes every scratch store, and a server run as several instances is not supported. private and live targets stay separate in `list_targets`, and a private session never touches a workspace, library or the sync outbox. the local stdio server stays as an optional offline route and is no longer the main one. plan: [issue 0021](../issues/0021-hosted-private-sessions.md).

## agents tab and multi-vendor panel (owner, 2026-12-01)

agent connections are app-wide (all workspaces plus private sessions), so the panel moves out of per-workspace settings (`/workspace/:id/settings`) into its own top-level `agents` tab (`/agents`) alongside `home`, `puzzles` and `collection`. keep the existing one-bearer-token mechanism, strip the filler controls (no free-text name field, no "shown once", no editable url/token inputs, no "connection <id>", no "i have saved it"), rename access labels to `read` and `read and edit` (wire values stay `observe` and `edit`), support vendor selection (`claude`, `codex`, `gemini`, `cursor`, `other`) with vendor-specific setup snippets, and show each vendor's icon on its connected row (generic fallback for legacy/other). the owner waived new figma frames; match furl's existing tab/box styles and verify with desktop and mobile playwright screenshots. plan: [issue 0022](../issues/0022-agents-tab.md).

## workspace lifecycle tools and official vendor icons (owner, 2026-12-01)

agents with a `read and edit` (`edit`) token may also create and delete live workspaces (`create_workspace` and `delete_workspace`) through the browser bridge, using the same `request_id` idempotency and undo/sync behavior as the other live write tools, with no extra confirmation guard for now. replace the placeholder vendor SVGs in `src/agent/vendors.ts` with the real monochrome brand marks for Claude, Codex (OpenAI), Gemini and Cursor. plan: [issue 0023](../issues/0023-workspace-tools-and-icons.md).
