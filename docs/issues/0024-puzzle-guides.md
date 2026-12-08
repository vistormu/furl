# create structured guides for a puzzle from library sequences

status: ready for implementation (contracts & figma settled)

a flat sequence library is hard to read as a solving guide or reference.

## settled design and contracts

- **navigation & index**: top-level `guides` tab in the navbar (`home`, `puzzles`, `collection`, `guides` on the left; icon-only `github` link flushed right). `/guides` displays a graphic card grid matching `collection`, with a workspace selector and `+ new guide`. multiple guides can link to the same workspace; a guide's linked workspace is fixed at creation.
- **guide view (`/guides/<id>`)**: rendered directly on the page with no outer wrapper window, using `read` (default for existing guides) and `edit` (default for new empty guides) folder tabs on a 1px baseline, and breadcrumb `you are here: furl » guides » <title>` with right-aligned `« <workspace>`.
- **markdown & embeds**: authored in a syntax-highlighted `Cousine` monospace editor with auto-saved drafts and `delete guide` (5s undo banner). the leading `# Title` heading is mandatory and defines the guide title. rendered via `marked` + `DOMPurify`. fenced `player` and `result` blocks embed furl's exact sequence language (including inline scrambles, `$name = ...` local definitions, the `---` setup separator, and slugified `$name` lookup against the linked workspace's library).
- **embed presentation**: `player` (green `Box` header, cube well, cassette transport `|◄`, `◄|`, `►`, `|►`, `►|`, step counter, speed — no raw notation strip or analytics toggle) and `result` (blue `Box` header, analytics cube well). backed by a shared offscreen renderer + pooled live WebGL contexts so long guides never exhaust browser WebGL limits.
- **storage, sync & mcp**: synced `guides` table in IndexedDB + SQLite (`/api/sync`, `furl op`), cascade-deleted with workspace (restored together on undo), plus hosted MCP tools (`list_guides`, `read_guide`, `write_guide`, `open_guide`, `delete_guide`) returning embed diagnostics.

## references

- implementation roadmap: [roadmap-guides.md](../roadmap-guides.md)
- contracts: [design.md](../design.md), [language.md](../language.md), [storage.md](../storage.md), [agent-api.md](../agent-api.md)
- approved figma frames (`app` page): `guides · desktop` (`161:145946`), `guide · read · desktop` (`161:146896`), `guide · edit · desktop` (`161:148021`), `guides · mobile` (`162:145842`), `guide · read · mobile` (`162:146036`), `guide · edit · mobile` (`162:146405`)
