# move agent connections to an agents tab and clean up multi-vendor setup

status: done locally, merged on `main` (`a1a4ee0`), unpushed

outcome: moved agent connections to top-level `/agents` tab (`src/ui/app.ts`, `src/ui/icons.ts`, removed from `src/ui/settings.ts`), stripped filler inputs/copy, renamed access options to `read` / `read and edit`, added multi-vendor setup snippets and inline SVG vendor icons (`src/agent/vendors.ts`, `src/agent/panel.ts`), and wrapped `.nav-bar` cleanly on narrow screens (`src/styles/workspace.css`). independently reviewed (`reviewer-codex`) and corrected (`3e13980`) for 320/360px nav wrapping, quoted Claude URL, and full 5-vendor + legacy-label e2e coverage. verified with 560+ unit tests, `tsc --noEmit`, production builds, chromium desktop + mobile e2e, and Playwright screenshots (0px overflow at 320/360/390/1280px).

wanted: the [agents tab and multi-vendor panel decision](../decisions/0004-agent-api.md#agents-tab-and-multi-vendor-panel-owner-2026-12-01). agent connections cover all workspaces and private sessions, so they belong in a top-level `agents` tab (`/agents`) rather than inside one workspace's settings. the create flow and list must drop filler text/inputs, use plain `read` / `read and edit` labels, work cleanly for any major vendor, and show vendor icons in the connected list.

scope:
- navigation & routing: add top-level `agents` tab (`/agents`) alongside `home`, `puzzles` and `collection` in `src/ui/app.ts` and `index.html` (plus server SPA fallback if needed); remove `mountConnectionsPanel` from `src/ui/settings.ts`.
- create controls (`src/agent/panel.ts`): vendor selector (`claude`, `codex`, `gemini`, `cursor`, `other`), access selector (`read` -> `observe`, `read and edit` -> `edit`), and `create` button. no free-text name input. store the chosen vendor key in the existing connection `label` field (no breaking wire or SQLite schema change).
- created token view: drop `"shown once"`, drop editable-looking URL/token `<input>` boxes, drop `"i have saved it"`. show the selected vendor's exact setup snippet in `<pre>` with a `copy` button and a `done` button (plus an optional format switch or `copy url` / `copy token` for `other` / GUI clients):
  - `claude`: `claude mcp add --transport http furl <url> --header "Authorization: Bearer <token>"`
  - `codex`: `[mcp_servers.furl]` TOML block with `url` and `http_headers = { Authorization = "Bearer <token>" }`
  - `gemini`: JSON `mcpServers.furl` snippet (`httpUrl` / `url` + `headers.Authorization`)
  - `cursor`: JSON `mcpServers.furl` snippet (`url` + `headers.Authorization`)
  - `other`: plain URL + Bearer header / JSON snippet with `copy` button
- connected list: each row shows an inline SVG vendor icon (fallback generic icon for `other` or legacy rows), vendor display name (or legacy custom label), `read` / `read and edit`, created date, last-used summary, and `revoke` (with 5s confirm). never show `connection <uuid>`.
- design waiver: match furl's existing tab/box styles (no new visual language, no new Figma frames), verified with live desktop and mobile Playwright screenshots.
- tests: update existing agent/UI tests (`tests/unit/*`, `tests/e2e/agent.ts`) for `/agents`, new labels, vendor icons, and multi-vendor snippets.

acceptance:
- `/agents` is reachable from the top nav even with zero workspaces; `/workspace/:id/settings` no longer renders agent connections.
- creating a connection for each vendor (`claude`, `codex`, `gemini`, `cursor`, `other`) works over the existing Bearer token flow, displays the vendor's setup snippet without filler inputs/copy, and renders the vendor's icon in the list.
- `read` / `read and edit` labels map to `observe` / `edit` on the wire.
- `bun test tests/unit`, strict `tsc --noEmit`, and `bun run build` pass.
- desktop (1280×800) and mobile (390×844) Playwright screenshots of `/agents` (empty, created-snippet, and populated list states) show clean layout with no overflow or clipping.
