# agents need a code and a local process to reach live workspaces

status: planned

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
