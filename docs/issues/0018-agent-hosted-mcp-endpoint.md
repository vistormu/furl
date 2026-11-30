# agents need a code and a local process to reach live workspaces

status: done locally (merged to main, unpushed)

wanted: the [hosted endpoint decision](../decisions/0004-agent-api.md#live-access-over-a-hosted-endpoint-owner-2026-11-30). the owner registers one url and token with their agent client and the agent reaches their live workspaces with the access they chose, with no per-launch code, no local process and no dependence on the hosting stack. builds on [0016](0016-agent-live-access-observe.md) and [0017](0017-agent-live-access-write.md); the tools, wire commands, revisions and receipts do not change.

## shape

- server: a streamable-http mcp endpoint at `/mcp` built with the pinned official sdk, authorized by `Authorization: Bearer <token>`. each token maps to a device and an access level (observe or edit), is stored only as a hash in the sqlite store, and can be revoked. the endpoint exposes the live tools from 0016 and 0017 and calls the relay in-process instead of over the `/agent/link` websocket.
- browser: the pairing panel becomes a connections panel: create a connection (access level), show once the ready-to-paste `claude mcp add --transport http ...` command and the token, list connections with state, revoke. existing styles, no figma, no new visual language.
- removed from the live path: the 8-character code, `FURL_PAIRING_CODE` and the `/agent/link` agent websocket. `src/mcp/live.ts` is deleted or reduced to what the stdio private server still needs. the stdio private-session server stays unchanged.
- limits: constant-time token comparison, a rate limit on failed tokens, tokens never in logs or tool output, origin and host handling like the relay today, https required outside loopback by documentation and a startup warning.

## batch (planned 2026-11-30)

base: the commit that adds this plan, on `main`. commits on task branches only (owner identity, no agent attribution, no push, no merge). unguarded by owner decision. the contract slot may change the 0016 and 0017 frozen files named below; after it ends they are frozen again.

| slot | provider | branch | writes |
| --- | --- | --- | --- |
| contract | `claude/claude-sonnet-5-5` medium | `furl-0018-contract` | `docs/agent-http.md` (endpoint, token format and lifecycle, sqlite schema, in-process relay interface, panel states and copy, errors, what is removed, how each side is tested alone), `src/agent/wire.ts` and `tests/unit/agentWire.test.ts` only for the browser-facing frames the panel needs (create, list and revoke connections) |
| server | `codex/gpt-6.1-sol` medium | `furl-0018-server` | `server/mcpHttp.ts`, `server/relay.ts`, `server/store.ts`, a small hook in `server/index.ts`, `src/mcp/*` as needed, tests `tests/unit/mcpHttp*.test.ts`, `tests/unit/relay*.test.ts`, `tests/unit/mcpLive*.test.ts`, `docs/agent-api.md` |
| panel | `codex/gpt-6.1-sol` medium | `furl-0018-panel` | `src/agent/panel.ts`, `src/agent/bridge.ts` (connection frames only), minimal hooks in `src/ui/settings.ts`, tests `tests/unit/bridge*.test.ts`, `tests/e2e/agent.ts` |
| review | `claude/claude-sonnet-5-5` medium | read only | nothing |
| correction, only if the review finds problems | `codex/gpt-6.1-sol` medium | the named branch | what the findings name |

order: contract, then server and panel in parallel, then review, then at most one correction, then integration (contract, server, panel) and the gate, then a real-stack check with an sdk streamable-http client: observe token reads a workspace and is refused every write, edit token writes, a revoked token fails at once, a wrong token is rate limited, a restart of the server keeps tokens valid.

acceptance: the checks above, plus the 0016 and 0017 acceptance items still pass through the new endpoint; two devices cannot reach each other's workspaces with each other's tokens; the panel shows the token once and never again; the stdio private server is unchanged and its tests still pass.

gate: `bun install`, `bun test tests/unit`, strict tsc, the new e2e. the broad e2e failures recorded in status.md are known and not part of this gate.

time: progress at 10 minutes, hard stop at 30 per slot.

## batch record (2026-11-30)

contract slot done: `furl-0018-contract` at `ff0b53a` (workspace `wks_56604e2ae0190675`, agent `e0c4f97b`). choices: sdk `WebStandardStreamableHTTPServerTransport`, stateless json responses; token `furl_<8-char id>.<43-char secret>` (256 bits, stored as sha256, constant-time compare); table `agent_connections` without a schema version bump; revoke deletes the row and ends in-flight commands; 10 failed tokens per minute per address then 429; the relay exposes `relay.link(connection)`; a hosted connection is shown as not used yet or last used, not live. open for the owner and the reviewer: a revoked token gets the same 401 as a wrong one; furl has no accounts, so anyone who sends a device id on `/agent/browser` from furl's own origin can manage that device's connections (same trust as the old pairing panel, review must check whether a device id can leak); https outside localhost is documentation plus a startup warning only. old agent-side frames stay unused in `wire.ts` until a cleanup after integration.

writers launched from the contract commit, `codex/gpt-6.1-sol` medium, full-access mode:

| slot | workspace | agent | branch |
| --- | --- | --- | --- |
| server | `wks_438dd166e36e5439` | `8b316daa` | `furl-0018-server` |
| panel | `wks_cbfc127bd4691fa1` | `59fc618e` | `furl-0018-panel` (dev port 3104, `/tmp/furl-0018-panel`) |

## outcome (2026-11-30)

merged on `main` in order contract, server (`9015f77`), panel (`7d3ed47`). gate on the merged result: `bun test tests/unit` 558 pass, strict tsc clean. the independent review (Sonnet) found one serious problem, fixed in the single correction round: the browser's agent link used the sync device id, which `GET /sync/snapshot` publishes, so a non-browser client with a forged Origin could create tokens for another device and take over its agent commands. the browser now uses a separate random agent device id that never reaches sync (tests assert this). also fixed: a valid token is never blocked by the failed-token limiter (60 failures per minute per address for bad tokens only, `FURL_TRUST_PROXY` documented), deleted 0016/0017 coverage restored for the hosted flow, a periodic limiter sweep, narrow mobile name field.

real-stack check (throwaway script, not a committed test): production build on the bun server with a file database, chromium, the connections panel creating an observe and an edit connection, an sdk streamable-http client with each bearer token. the observe token listed the workspace, read the open tab's draft and was refused a write with `access_denied/observe_grant`; the edit token wrote `R U R' U'` and the editor in the browser showed it; a wrong token and a revoked token were refused with `access_denied/bad_token`; after a server restart the observe token still worked; revoking the edit connection in the panel took effect at once and left the observer working.

known limits: a revoked token gets the same refusal as a wrong one; the sync library and workspaces are still readable and writable by anyone through the unauthenticated `/sync/*` endpoints (existing design, now the main exposure for a public multi-user server); a forged Origin is accepted, so the secrecy of the agent device id is the only protection of the browser link; https outside localhost is a documentation rule plus a startup warning; the unused pairing frames and constants remain in `src/agent/wire.ts` and the body of `docs/agent-wire.md` until a cleanup; the broad e2e failures in status.md are unchanged and were not part of this gate.
