# hosted mcp endpoint

the contract for [issue 0018](issues/0018-agent-hosted-mcp-endpoint.md), amended by [issue 0021](issues/0021-hosted-private-sessions.md) for private sessions, and the [hosted endpoint decision](decisions/0004-agent-api.md#live-access-over-a-hosted-endpoint-owner-2026-11-30). two implementers work from this alone: the server (`server/mcpHttp.ts`, `server/relay.ts`, `server/store.ts`, `server/index.ts`, `src/mcp/*`) and the panel (`src/agent/panel.ts`, `src/agent/bridge.ts`, `src/ui/settings.ts`). they meet at the browser frames in `src/agent/wire.ts`, which is the only shared code. the tools, wire commands, revisions, receipts, access checks and retry pinning of [0016](issues/0016-agent-live-access-observe.md) and [0017](issues/0017-agent-live-access-write.md) do not change; [agent-wire.md](agent-wire.md) still defines them. this document replaces its `/agent/link` transport, its pairing flow and its revocation section.

## shape

```
agent client --https POST /mcp, Authorization: Bearer <token>--> server/mcpHttp.ts
                                                                     | in-process: relay.link(connection).call(...)
                                                                     v
                                       server/relay.ts --/agent/browser websocket--> tabs of that device
```

the browser websocket (`/agent/browser`) stays as it is. the agent websocket (`/agent/link`) is gone from the live path. a connection is a token bound to one device and one access level.

## endpoint

- url: `/mcp` on furl's own origin, served by the same `Bun.serve` as everything else. `server/index.ts` routes `/mcp` to `mcpHttp.handle(request, address)` before the static fallback and before the `/api` and `/sync` branches. `address` is `server.requestIP(request)?.address`.
- sdk: `@modelcontextprotocol/sdk` 1.32.2 (pinned). it ships `WebStandardStreamableHTTPServerTransport` in `@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js`. it takes a web `Request` and returns a web `Response`, uses no node `http` objects, and so works with `Bun.serve` directly. use it with the low level `Server` from `server/index.js`, as `src/mcp/server.ts` does. do not use `StreamableHTTPServerTransport` (the node `IncomingMessage` wrapper).
- mode: stateless, json responses. each request builds a fresh `Server` and a fresh `WebStandardStreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true})`, calls `server.connect(transport)`, then `await transport.handleRequest(request, {parsedBody})`, then `await server.close()`. the sdk forbids reusing a stateless transport, so never share one. reasons: every furl tool is request and response with no server push; the bearer token already carries identity and access, so a session id would add nothing to authorize; stateless survives a server restart, a proxy and a second instance with no session store; a leaked or stale session cannot outlive revocation because nothing is cached. consequence: no resumability, no server initiated messages, no `Mcp-Session-Id` header.
- methods: only `POST`. `GET`, `DELETE`, `OPTIONS` and everything else answer 405 with `Allow: POST` before authentication (a stateless server has no stream to open or session to delete). no cors headers, ever.
- body: read it yourself with a cap of 1 MiB (`content-length` over the cap, or a body that grows past it, is 413), `JSON.parse` it (failure is 400), and hand it to the transport as `parsedBody`. the transport checks `Content-Type` and `Accept` itself (415 and 406).
- the mcp `initialize` handshake and `notifications/initialized` work statelessly. server info: `{name: 'furl', version: '1'}`, capabilities `{tools: {}}`.

## tools

hosted tools are the twelve live tools plus the private session tools and the read-only batch tool `evaluate_sequences`. live: `list_targets`, `describe_puzzle`, `inspect_cube`, `list_sequences`, `read_sequence` (observe) and `write_sequence`, `open_sequence`, `delete_sequence`, `playback`, `update_settings`, `create_workspace`, `delete_workspace` (edit). private: `create_session`, `apply_sequence`, `close_session` and `evaluate_sequences`, with `list_targets`, `describe_puzzle` and `inspect_cube` shared. the seven private tools (`describe_puzzle`, `list_targets`, `create_session`, `apply_sequence`, `inspect_cube`, `close_session`, `evaluate_sequences`) have the same inputs, outputs and errors as the stdio server. `checkpoint` is not published and is refused as `invalid_input` `unknown tool`. every token sees all sixteen names in `tools/list` (the twelve live names plus `create_session`, `apply_sequence`, `close_session` and `evaluate_sequences`), with the schemas from `src/mcp/live.ts` for live use, unchanged, and those of `src/mcp/contract.ts` for private use. an observe token is refused live writes at call time, which keeps the tool list identical for every client; `hostedTools` in `live.ts` lists the published names.

`create_workspace({ puzzle_id, name?, open?, request_id? })` saves a workspace with puzzle defaults and optionally opens it. blank names use the puzzle default. the result includes `workspace_id`, `target`, `puzzle_id`, `name`, `revision` and `active_entry_id`. unknown puzzles return `invalid_input`. `delete_workspace({ target, request_id? })` deletes a saved workspace and returns `workspace_id`, `target` and `deleted: true`. deleting the workspace currently displayed returns the tab to the collection. unknown and private targets return `unknown_id`. both tools require edit access and replay the original result for the same request id and inputs.

`tools/call` flow, per request:

1. resolve the tool name; unknown names, and `checkpoint`, give `{contract_version: 1, error: {code: 'invalid_input', message: 'unknown tool'}}`.
2. access first: a live write tool with an observe token gives `access_denied` with reason `observe_grant`, before the input schema is checked. the relay checks again with `admitCommand` (defense in depth).
3. validate input with `liveInputs[name]`; failure is `invalid_input`, as today.
4. route through `ToolRouter` built as `new ToolRouter(scratch.for(connection.id), link)`, where `link` is the relay link of the authenticated connection and the store is that connection's scratch store (see private sessions). the same router serves private and live targets, so `list_targets` merges them and keeps `kind` filtering (`all`, `private`, `live`) and `describe_puzzle` and `inspect_cube` work on both.
5. the result is the same envelope as stdio: `content: [{type: 'text', text: JSON.stringify(result)}]`, `structuredContent: result`, and `isError: true` when `result.error` is set. tool errors keep the `{contract_version: 1, error: {code, message, reason?, ...}}` shape with the codes of the decision; compiler errors, blocked turns and conflicts are untouched.

`src/mcp/live.ts` changes:

- delete `LiveClient`, the pairing and grant credential handling, and the websocket code.
- keep `ToolRouter`, `liveInputs` and `liveOutputs`. change the second constructor parameter from `LiveClient` to the structural type below, exported from `live.ts`:

```ts
export type LiveLink = {
  readonly access: Access;                         // from the token
  readonly connection: 'connected' | 'disconnected'; // 'connected' while at least one tab of the device is online
  call(command: Command, requestId?: string): Promise<LinkReply>; // never rejects
};
export type LinkReply = {ok: true; op: string; result: unknown} | {ok: false; error: WireError};
```

- `LinkReply` is the existing reply frame without `type` and `id`; `ToolRouter` already reads `r.ok`, `r.result` and `r.error`, so its routing code does not change.
- `src/mcp/server.ts` (stdio) drops `--pairing-code`, `FURL_PAIRING_CODE`, `FURL_RELAY_URL` and the `LiveClient`; it always serves the private tools from `inputs` and `outputs`. its tool list, schemas and behaviour for unpaired launches are unchanged, and its tests must still pass. add `export const hostedTools: readonly string[]` to `live.ts` (the sixteen names above).

## private sessions

a token may also run private scratch sessions, as the stdio server does. they never touch a workspace, library or sync outbox, so both `observe` and `edit` tokens may use all seven private tools, including the read-only `evaluate_sequences` (see [the agent api](agent-api.md#evaluate_sequences)).

hosted scratch target handles start with `private:`. expired handles and handles from an earlier server instance return `unknown_id` even with no browser connected. request-id receipts count toward the connection’s 64 MiB budget until revocation or server restart.

- store: one `PrivateStore` (from `src/mcp/store.ts`, unchanged) per connection id, held in a process memory map in `server/mcpHttp.ts`, created on first use. session ids and request-id receipts live in it.
- isolation: a token reaches only its own store. another token's session id returns `unknown_id` (`unknown private target`), the same as an id that never existed. the store is chosen from the row `authenticate` returned, never from the request body.
- `list_targets`: private targets come from the token's own store only. `kind: private` returns them, `kind: live` returns live targets only, and the default merges both. private targets keep `kind: private`, `access: edit`, `connection: connected` even for an observe token.
- limits, as the stdio server: serialized sessions and receipts of one token share 64 MiB; a write that would exceed it is rejected whole with `scratch_limit` and changes nothing. sessions idle for one hour expire; directed reads and writes renew the lease, discovery does not. `close_session` deletes the session. request-id receipts and retry rules are unchanged. there is no separate cap on open sessions: the byte budget bounds memory.
- lifecycle: revoking a connection deletes its store at once. the revoke path (`relay.revokeConnection`) must notify `mcpHttp`, for example through an `onRevoke(connection_id)` callback passed to `createRelay`, so browser revokes clear it too. nothing is written to sqlite or disk. a server restart wipes every store, so old session ids return `unknown_id`. several server instances are not supported: a token's scratch store lives in one process.
- retry across requests: the endpoint is stateless, so retries rely on the store and its receipts, not on any http session.
- stdio: `just mcp` (`src/mcp/server.ts`) stays as an optional offline route, with its tools, schemas and tests unchanged.

## connections and tokens

a connection is `{id, device_id, access, label, token_hash, created_at, last_used_at}`.

token format: `furl_<id>.<secret>`.

- prefix `furl_` makes the token recognizable for secret scanners.
- `id`: 8 characters of base64url (6 random bytes), public, unique, used as `connection_id` in the panel, the list and revocation. on a collision draw again.
- `secret`: 43 characters of base64url (32 bytes from `crypto.getRandomValues`), 256 bits of entropy.
- total length 57. regex `^furl_[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]{43}$` (exported as `connectionToken` in `wire.ts`).

hashing and comparison: the store keeps `token_hash = sha256(secret)` as lowercase hex (the secret is high entropy, so a fast hash is enough and no salt or slow kdf is needed). authentication looks the row up by the public `id`, hashes the presented secret, and compares the two digests with `crypto.timingSafeEqual` on equal length buffers. an unknown `id` still performs one `timingSafeEqual` against a dummy digest, so unknown id and wrong secret take the same path. the secret is never used as a lookup key, never logged and never stored.

lifecycle:

- create: the browser sends `connection_create`; the relay calls the store, which generates the token and stores the row, and answers `connection_created` to that tab with the token. this is the only place the token exists in plaintext after generation. it is not returned again and cannot be recovered; the owner creates a new connection if it is lost.
- limits: at most `maxConnectionsPerDevice` (10) per device. beyond that the relay answers an `error` frame (`invalid_input`, reason `connection_limit`, `id` set) and creates nothing. labels are 1 to 60 characters, or absent.
- list: `connections` frames, see below. they hold id, access, label, `created_at` and `last_used_at`, never the token or its hash.
- revoke: immediate and permanent. the store deletes the row; the relay then drops that connection's in-flight commands (see relay) and broadcasts `connections`. the next request with the token finds no row and is a failed token. there is no soft revoke and no undo. the connection's private scratch store is deleted at the same time. revoking affects every workspace of the device.
- restart: rows live in sqlite, so tokens stay valid across a server restart. in-flight commands, receipts held by tabs, rate limit counters and private scratch stores are memory only and are lost, which the existing `outcome_unknown` rules already cover.
- `last_used_at`: set (unix ms) by a successful authentication, written at most once per minute per connection. when it is written the server calls `relay.connectionsChanged(device_id)` so open panels refresh.
- the browser agent device id is a bearer secret distinct from the sync device id. it is a bearer for managing its own connections over `/agent/browser`: tabs must keep generating it with `crypto.randomUUID()`, and the relay never logs it. the origin check on `/agent/browser` stays. a non-browser client can forge an accepted Origin header; secrecy of the agent device id is the only protection against such a client managing connections for that device.

## sqlite

additive, no version bump. `meta.version` stays 1: an older server simply ignores the table, a newer one creates it. add to the `CREATE TABLE IF NOT EXISTS` batch in the `Store` constructor in `server/store.ts`:

```sql
CREATE TABLE IF NOT EXISTS agent_connections(
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  access TEXT NOT NULL CHECK(access IN ('observe','edit')),
  label TEXT,
  token_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS agent_connections_device ON agent_connections(device_id);
```

store methods (the relay depends on the `ConnectionStore` interface so its tests can pass a fake):

```ts
export type ConnectionRow = {id: string; device_id: string; access: Access; label: string | null; created_at: number; last_used_at: number | null};
export interface ConnectionStore {
  createConnection(device_id: string, access: Access, label: string | null, now: number): {row: ConnectionRow; token: string}; // throws ConnectionLimitError at 10
  listConnections(device_id: string): ConnectionRow[];           // ordered by created_at, then id
  revokeConnection(device_id: string, id: string): boolean;      // false when the row is absent or belongs to another device
  authenticate(token: string, now: number): ConnectionRow | null; // regex, lookup by id, constant-time compare; updates last_used_at at most once a minute
}
```

backups made with `VACUUM INTO` include the table; it holds hashes only.

## rate limiting

only presented-but-wrong tokens count as failures: a malformed header value, a token that fails the regex, an unknown id and a wrong secret. a missing `Authorization` header is a 401 that does not count.

- key: the remote address. behind a proxy, set `FURL_TRUST_PROXY=1` and use the last entry of `X-Forwarded-For` (the one the trusted proxy appended); enable this only when that proxy appends the header. otherwise ignore the header. a missing address uses the key `unknown`.
- limit: 60 failures per address in a sliding 60 s window. after 60 failures, further wrong or revoked tokens from that address receive 429 with `Retry-After` (seconds until the oldest failure leaves the window). valid tokens always authenticate, even from a limited address. requests refused by the limiter do not add failures.
- authentication runs before the limiter; only failed authentication with a presented header reaches it. successes never count and never reset the window.
- memory: a map of address to timestamps, swept once per minute on the next request, capped at 10 000 addresses (drop the oldest). injected `now` for tests.

## errors before mcp

all are json `{contract_version: 1, error: {code, reason?, message}}`, never echo the token or the header, and carry `cache-control: no-store`.

| status | when | error |
| --- | --- | --- |
| 401 | no header, not `Bearer <one token>`, wrong or revoked token | `access_denied`, reason `bad_token`, message `invalid or missing token`; header `WWW-Authenticate: Bearer realm="furl"` |
| 403 | the request has an `Origin` header (a web page must not reach the endpoint) | `access_denied`, reason `origin`, message `browser origins are not accepted` |
| 405 | method is not POST | `invalid_input`, reason `bad_frame`, message `use POST`; header `Allow: POST` |
| 413 | body over 1 MiB | `invalid_input`, reason `bad_frame`, message `request too large` |
| 400 | body is not json | `invalid_input`, reason `bad_frame`, message `body is not json` |
| 429 | wrong token after 60 failed tokens in 60 s | `access_denied`, reason `rate_limited`, message `too many failed tokens`; header `Retry-After` |

order of checks: method, origin, token (then failed-token rate limit), body size, json, transport. a wrong and a revoked token are indistinguishable by design. `bad_token` and `rate_limited` are new `errorReasons` in `wire.ts`. protocol level errors (bad json-rpc, unsupported content type) are the sdk's own responses. tool errors travel inside a 200 mcp response as today.

## relay in-process interface

`server/relay.ts` keeps the browser side exactly as today (`/agent/browser` hello, presence, routing, `list_targets` merging, reply handling, timeouts, tab close handling) and loses the agent side: the `/agent/link` upgrade, codes, grants, secrets, `welcome`, `device` and `revoked` frames and the failed-code limiter. the websocket `upgrade` now matches `w.browserPath` only (`/agent/link` is not upgraded; it falls through and is a 404 like any unknown path).

```ts
export function createRelay(options: {now?: () => number; timeoutMs?: number; connections: ConnectionStore}) {
  return {
    sweep(): void,
    upgrade(request, server): Response | undefined | null,      // /agent/browser only
    websocket: {open, message, close},                            // browser peers only
    link(connection: ConnectionRow): LiveLink,                    // used by mcpHttp after authenticate
    connectionsChanged(device_id: string): void,                  // broadcast `connections` to every tab of the device
    revokeConnection(connection_id: string): void,                // see below; the relay also calls it for browser revokes
  };
}
```

`link(connection).call(command, requestId?)` is `command()` of today's relay with the agent socket replaced by a promise:

- `access` is `connection.access`. `connection` is `'connected'` when at least one browser tab of the device is online, else `'disconnected'`.
- `requestId` defaults to `crypto.randomUUID()`. it is the agent's id in the wire doc: it is what the tab's receipt table and the write routing pin are keyed by, together with the connection id.
- admission, in order: `w.admitCommand(command, access)` (`unknown_op`, `observe_grant`, `bad_frame`; returned as `{ok: false, error}`), duplicate in-flight id for this connection (`invalid_input`/`duplicate_id`), device has a tab (`target_unavailable`/`device_offline`). then routing, `list_targets` fan out and merge, forwarding of `{type: 'command', id: <relay id>, request_id: requestId, grant_id: connection.id, access, op, ...args}` to the chosen tab, and the reply mapped back. the forwarded frame keeps its current field names, so the browser bridge does not change (`grant_id` now holds the connection id; receipts are keyed `grant_id` plus `request_id` as before).
- timeouts and tab close: unchanged. observe gives `target_unavailable` (`timeout`, `tab_closed`), a dispatched write gives `outcome_unknown` with `workspace_id` and no revision. late replies are dropped.
- write routing pin: `writes: Map<requestId, tab>` per connection id, at most 1000 per connection, oldest dropped, forgotten on revocation. a retry of the same `requestId` goes to the same tab while it is connected. because the endpoint is stateless, the pin is what makes a retry from a new http request find the original receipt.
- the returned promise always resolves with `{ok: true, op, result}` or `{ok: false, error}`; it never rejects and never throws, including when the relay is torn down.
- `revokeConnection(id)`: forget the pin map of `id`; every in-flight command of that connection resolves at once: observe ops with `access_denied`/`revoked`, dispatched writes with `outcome_unknown` (message `connection revoked`, `workspace_id` set); later replies from tabs are dropped. a `link` object obtained before revocation fails its next `call` with `access_denied`/`revoked` (the relay keeps a set of revoked ids for the life of the process, bounded to the last 1000, and each `call` checks it).
- browser frames the relay serves, all strict:
  - after `hello`: `connections` to the sender, listing the device's rows.
  - `connection_create {id, access, label?}`: `createConnection`, answer that tab with `connection_created {id, token, connection_id, access, label, created_at, last_used_at: null}`, then broadcast `connections` to all tabs of the device. the token goes to the requesting socket only and is not kept by the relay.
  - `connection_revoke {id, connection_id}`: `revokeConnection` in the store scoped to the tab's device; if true call `relay.revokeConnection`; always answer `ack {id}` (revoking an unknown id is a no-op ack); broadcast `connections`.
  - failures answer `error {id, error}`; the relay never logs frames that contain a token.
- `mcpHttp` is the only caller of `link`. it must build the link from the row `authenticate` returned for that request, never from anything in the request body.

## browser frames

defined in `src/agent/wire.ts`, tested in `tests/unit/agentWire.test.ts`. every frame is strict (unknown fields rejected) and at most 256 KiB.

| direction | frame | notes |
| --- | --- | --- |
| tab to relay | `connection_create {id, access, label?}` | `id` correlates the answer; `access` is `observe` or `edit`; `label` is 1 to 60 characters |
| tab to relay | `connection_revoke {id, connection_id}` | answered by `ack {id}` |
| relay to tab | `connections {connections: [{connection_id, access, label, created_at, last_used_at}]}` | after hello and on every change, to every tab of the device. `label` and `last_used_at` are null when absent |
| relay to tab | `connection_created {id, token, connection_id, access, label, created_at, last_used_at}` | answers `connection_create` to the requesting tab only. the only frame that carries `token` |
| relay to tab | `ack {id}`, `error {id?, error}` | unchanged shapes |

removed from the browser side: `pair_open`, `pair_code`, `revoke`, `grants` (and with them `grantInfo` and the pairing info). the agent-side frames and constants of the retired pairing flow (`agentToRelay`, `relayToAgent`, `decodeAgentFrame`, `decodeRelayToAgent`, `decodeAgentEnvelope`, `hello` with `auth`, `pairingCode`, `grantSecret`, `codeTtlMs`, `agentPath`, the 4001, 4002 and 4005 close codes and the code and grant error reasons) were deleted from `wire.ts` in [issue 0037](issues/0037-unused-agent-pairing-wire.md). new constants: `mcpPath = '/mcp'`, `maxConnectionsPerDevice = 10`, `maxLabelLength = 60`, `connectionToken`, `connectionInfo`. new error reasons: `bad_token`, `rate_limited`, `connection_limit`.

## panel

`src/agent/panel.ts` keeps its export `mountPairingPanel(root)` (rename to `mountConnectionsPanel` and update `src/ui/settings.ts` line 1 and 363 only). it renders one `section.box` with `aria-label="agent connections"`, built from the classes the current panel uses (`box`, `box-body`, `field-row`, `field-label`, `select`, `grow`) and plain `button` and `input` elements; no new css beyond what is needed for a monospace wrap on the token block (reuse an existing monospace class if one exists). all text is lowercase, no em dashes.

`src/agent/bridge.ts` replaces `PairingState` with:

```ts
export type ConnectionsState = {connected: boolean; connections: ConnectionInfo[]; created?: Extract<RelayToBrowser, {type: 'connection_created'}>; error?: string};
```

and the methods `createConnection(access, label?)`, `revokeConnection(connection_id)` and `dismissCreated()`. the bridge keeps the created token only in `state.created` in memory. it clears `created` on `dismissCreated`, when the socket closes, and when the panel unmounts. it never writes the token to storage, the url, the console or a data attribute.

layout and exact copy (all strings are literal):

- heading: `agent connections`.
- create row (`field-row`): a text input, `aria-label` `connection name`, placeholder `name`, `maxlength` 60; a `select` labelled `access` with options `observe` (text `observe: read only`) and `edit` (text `edit: read and change`); a button `create connection`.
- status line (`aria-live="polite"`), by state:
  - not connected to furl: `not connected to furl. trying again.` create and revoke buttons disabled.
  - connected, no connections, nothing just created: `no connections yet.`
  - connected with connections: no status line.
  - bridge error: the error message as sent by the relay. the connection limit message from the relay is `this device already has 10 connections. revoke one first.`
- just created (replaces the status line until dismissed):
  - `shown once`
  - a read-only `pre` holding exactly: `claude mcp add --transport http furl <origin>/mcp --header "Authorization: Bearer <token>"` where `<origin>` is `location.origin`.
  - two labelled read-only inputs: `url` with `<origin>/mcp` and `token` with the token.
  - buttons `copy command` (label becomes `copied` for 2 s after `navigator.clipboard.writeText` resolves; if it rejects, select the text and show `copy failed. select the command and copy it.`) and `i have saved it`, which calls `dismissCreated()`.
  - when `location.protocol` is not `https:` and the hostname is not `localhost`, `127.0.0.1` or `[::1]`, also show `this address is not https. only use it from this machine.`
- list: one `field-row` per connection, ordered as received, each with a `span.grow`: `<label or "connection <connection_id>">: <access>, created <date>, <usage>` and a button. `<date>` is `new Date(created_at).toLocaleDateString()`. `<usage>` is `not used yet` when `last_used_at` is null, else `last used <relative>` with `<relative>` one of `just now` (under a minute), `<n> minutes ago`, `<n> hours ago`, `<n> days ago` (singular `1 minute ago`). the list re-renders every 30 s.
- revoke: the button text is `revoke`. the first click changes it to `confirm revoke` for 5 s (then back); the second click sends `connection_revoke`. the row disappears when the next `connections` frame arrives. there is no other confirmation.

## security rules

- the token appears in exactly two places: the `connection_created` frame and the panel block above. never in logs (no request, header or frame logging anywhere on the path; error messages never include the header), tool output, error bodies, urls, storage, test snapshots or docs. the store keeps the hash only.
- tokens are compared in constant time; failed tokens are rate limited per address; a revoked token stops working on its next request and its in-flight commands end at once.
- a token reaches only its own device: the relay builds the link from the authenticated row and routes only to tabs whose `data.device` equals the row's `device_id`. add a test that a token of device a never gets a reply from a tab of device b.
- the endpoint rejects any request with an `Origin` header and sends no cors headers.
- https is required outside loopback. this is by documentation (`docs/agent-api.md` says so, with the `claude mcp add` example using `https://`) and by a startup warning in `server/index.ts` `import.meta.main` branch: when `HOST` is not `127.0.0.1`, `localhost` or `::1` and `FURL_MCP_HTTPS` is not `1`, print once `furl: /mcp bearer tokens must travel over https. terminate tls in front of furl and set FURL_MCP_HTTPS=1 to silence this. behind a trusted proxy, set FURL_TRUST_PROXY=1 to rate limit by the last X-Forwarded-For address; otherwise the socket address is used.` the server cannot see tls behind a proxy, so it does not refuse requests.
- no accounts exist: whoever holds the device id on `/agent/browser` from furl's own origin manages that device's connections, which is the same trust the pairing panel had.

## what is removed

- the 8 character code, its 5 minute expiry, `FURL_PAIRING_CODE`, `--pairing-code`, `FURL_RELAY_URL`, grants and grant secrets, and the `/agent/link` websocket, from `server/relay.ts`, `src/mcp/live.ts`, `src/mcp/server.ts`, the bridge, the panel and their tests.
- kept: the stdio private server and its tools, `ToolRouter`, `liveInputs` and `liveOutputs`, the browser websocket, all wire commands, results, errors and receipts.

## files each side updates

server (`codex/gpt-6.1-sol`): `server/mcpHttp.ts` (new), `server/relay.ts`, `server/store.ts`, `server/index.ts` (route `/mcp`, build the relay with `{connections: store}`, startup warning), `src/mcp/live.ts`, `src/mcp/server.ts`, `docs/agent-api.md` (hosted endpoint, `claude mcp add` example, https note, token lifecycle), tests `tests/unit/mcpHttp.test.ts` (new), `tests/unit/relay.test.ts`, `tests/unit/mcpLive.test.ts`. also needed, though not in the batch table: a banner in `docs/agent-wire.md` pointing here for transport, pairing and revocation (one line; the server implementer may add it).

panel (`codex/gpt-6.1-sol`): `src/agent/panel.ts`, `src/agent/bridge.ts` (connection frames and `ConnectionsState` only; `BrowserObserver` and command handling do not change), `src/ui/settings.ts` (import and mount), `tests/unit/bridge.test.ts` (the `pair_code` and `grants` cases), `tests/e2e/agent.ts` (its stub relay and pairing steps).

after the contract slot, `src/agent/wire.ts` and `tests/unit/agentWire.test.ts` are frozen again. a change needed there goes back to the owner.

`bun node_modules/typescript/bin/tsc --noEmit` fails until both sides land, only in `src/agent/bridge.ts`, `src/agent/panel.ts`, `tests/unit/bridge.test.ts` and `tests/e2e/agent.ts`, because they still use `pair_open`, `pair_code`, `grants` and `revoke`. `server/relay.ts` and its tests compile today only because they use untyped frames; they break at runtime, not at compile time, which is why the server tests must be rewritten.

## testing each side alone

server, with no browser:

- `tests/unit/mcpHttp.test.ts` starts `createServer(dist, {dbPath: ':memory:'})`. a fake browser peer is a plain `WebSocket` to `/agent/browser` with an `Origin` header equal to the server origin, that sends `hello`, `presence`, `connection_create` and reads `connection_created` for the token, then answers forwarded `command` frames with canned `reply` frames (use the examples in `tests/unit/agentWire.test.ts`). the agent is the sdk `Client` with `StreamableHTTPClientTransport` and `requestInit: {headers: {Authorization: 'Bearer ' + token}}`.
- cases: tools list contains sixteen tools (twelve live plus four private) with the frozen schemas; observe token reads and is refused all seven writes with `access_denied`/`observe_grant` even for a malformed body; edit token writes; a retry of one write `request_id` over two http requests reaches the same fake tab and returns the stored receipt; a fake tab that never replies gives `outcome_unknown` (timeout injected); revoke through the fake peer fails the next request at once and ends an in-flight one; a wrong token, a revoked token and a malformed header are 401 and the 61st failure from one address is 429 while a valid token remains accepted; `Origin` header gives 403; GET gives 405; body over 1 MiB gives 413; a token of device a cannot reach a tab of device b; the token never appears in any response body or in captured `console` output; restart: create a connection on a file db, stop and recreate the server on the same file, the token still authenticates.
- relay unit tests drive `createRelay({connections: fakeStore, now, timeoutMs})` with fake sockets (the existing `relay.test.ts` pattern) and call `relay.link(row).call(...)` directly; no http involved.
- store tests: create, list, revoke, authenticate with `:memory:`, the 10 connection limit, the wrong secret, a token of another id, hash only in the table (`SELECT token_hash` never equals the secret), `last_used_at` throttling with injected `now`.

panel, with no server:

- bridge unit tests use the existing `socketFactory` fake. feed it `connections`, `connection_created`, `ack` and `error` frames and assert `ConnectionsState`, the frames it sends (`connection_create`, `connection_revoke`) and that `created` clears on dismiss, on close and on dispose.
- the e2e (`tests/e2e/agent.ts`) replaces its stub relay with one that speaks only the new browser frames: a tiny `Bun.serve` websocket on `/agent/browser` that answers hello with `connections`, `connection_create` with `connection_created` (a fixed token) plus `connections`, and `connection_revoke` with `ack` plus `connections`. it checks every state and string above on desktop and mobile viewports, that the token text is absent after `i have saved it` and after a reload, and that nothing in `localStorage`, `sessionStorage` or `indexedDB` contains the token.

both sides meet in the real stack check from the issue (sdk streamable-http client against a real server and a real browser tab).
