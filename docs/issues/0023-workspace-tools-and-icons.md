# add workspace create/delete tools and replace placeholder vendor logos

status: done locally, merged on `main` (`f2b7cbd`), unpushed

outcome: added `create_workspace` and `delete_workspace` to `writeOps`, wire protocol, browser bridge, MCP schemas/router (15 hosted tools total), and agent docs, and swapped placeholder vendor SVGs for official monochrome brand marks (`Claude`, `Codex`, `Gemini`, `Cursor`). independently reviewed (`reviewer-claude`) and corrected (`2c7f8dc`) for unpaired router `unknown tool` error, receipt-before-navigation idempotency, doc counts (`agent-wire.md`, `agent-http.md`), and navigation + HTTP `/mcp` unit tests. verified with unit tests, `tsc --noEmit`, client/server builds, and desktop/mobile browser checks.

wanted: the [workspace lifecycle tools and official vendor icons decision](../decisions/0004-agent-api.md#workspace-lifecycle-tools-and-official-vendor-icons-owner-2026-12-01). agents with an `edit` token can already write and delete sequences, but cannot create or remove live workspaces. also replace the hand-drawn vendor icons in `/agents` with real monochrome brand SVGs.

scope:
- live write tools (`create_workspace`, `delete_workspace`):
  - add `create_workspace` and `delete_workspace` to `writeOps`, wire commands/results (`src/agent/wire.ts`), MCP schemas (`src/mcp/contract.ts`, `src/mcp/live.ts`), and `hostedTools` (15 tools total on `/mcp`).
  - `create_workspace`: input `{ puzzle_id: string, name?: string, open?: boolean, request_id?: string }`. validates `puzzle_id` against the puzzle registry (`invalid_input` if unknown), creates a new saved workspace with default settings/colors via the existing storage helpers (`putWorkspace` / `newWorkspace`), optionally navigates to it if `open: true`, and returns `{ workspace_id, target, puzzle_id, name, revision, active_entry_id }`. idempotent on `request_id`.
  - `delete_workspace`: input `{ target: string, request_id?: string }`. deletes the live workspace via the existing storage helper (`deleteWorkspace`, preserving undo/sync behavior; if the browser is currently viewing that workspace, navigates cleanly to `/collection`). returns `{ target, workspace_id, deleted: true }` (or `unknown_id` if the workspace does not exist, and idempotent replay on `request_id`).
  - access control: both are live write ops, so `observe` tokens are refused with `access_denied` (`observe_grant`).
  - docs: update `docs/agent-api.md` and `docs/agent-http.md` (tool list 13 -> 15, schemas and behavior).
- vendor SVGs (`src/agent/vendors.ts`):
  - replace placeholder paths for `claude`, `codex`, `gemini` and `cursor` with their official monochrome `currentColor` brand SVG paths (keep generic plug for `other`).
- tests:
  - unit tests in `tests/unit/agentWire.test.ts`, `tests/unit/bridge.test.ts`, `tests/unit/mcpLive.test.ts`, `tests/unit/mcpHttp.test.ts`, `tests/unit/vendors.test.ts`.
  - update `tools/list` count assertions (13 -> 15).

acceptance:
- `tools/list` on `/mcp` lists all 15 tools (including `create_workspace` and `delete_workspace`).
- `observe` token gets `access_denied` on both; `edit` token creates a real saved workspace (which appears in `list_targets` and can be inspected/edited), replays idempotently on `request_id`, and deletes it cleanly (returning `unknown_id` if missing or already deleted without matching `request_id`).
- vendor icons in `/agents` render the real brand SVGs cleanly at 16×16 on desktop and mobile.
- `bun test tests/unit`, `tsc --noEmit`, `bun run build`, and `bun build server/index.ts --target=bun` pass.
