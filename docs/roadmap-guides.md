# guides implementation roadmap

self-contained execution plan for [issue 0024](issues/0024-puzzle-guides.md). a fresh session can execute tasks G1 through G6 directly from this file and the linked contracts without prior conversation context.

## settled contracts

- UI & Figma frames: [design.md](design.md) (`161:145946`, `161:146896`, `161:148021`, `162:145842`, `162:146036`, `162:146405`)
- sequence language (`---` setup separator + slugified library lookup): [language.md](language.md)
- persistence, unified sync & `furl op`: [storage.md](storage.md)
- hosted MCP tools: [agent-api.md](agent-api.md)
- workflow & isolation: [process.md](process.md)

## stack additions

- `marked` — GFM markdown parser with custom fenced-block handling for `player` and `result`.
- `dompurify` (and `@types/dompurify` in `devDependencies`) — sanitize rendered HTML before mounting embed containers.
- zero UI framework; plain TypeScript/DOM + plain CSS + Three.js, offline-first PWA.

## dependency graph

```
G1 (furl-lang `---`) ──────────────────────┐
                                           ├──► G4 (guide read/edit + 3D embed pool) ──► G5 (MCP tools) ──► G6 (e2e + visual QA)
G2 (guides storage/sync) ──► G3 (nav & /guides) ┘
```

G1 and G2 have disjoint file ownership and can run in parallel. G3 depends on G2. G4 depends on G1, G2 and G3. G5 depends on G2 and G4 (embed validator reuse). G6 is the final integrated verification pass.

---

## tasks

### G1 · `---` setup separator in furl-lang

- **goal**: support at most one `---` separator line in furl sequences splitting setup (above) from main (below), unified across the workspace editor and guide embeds.
- **ownership**: `bend/sequence/**`, `src/generated/bend/**`, `src/domain/**`, `src/ui/workspace.ts`, `tests/unit/sequence*.test.ts`.
- **requirements**:
  - `$name = expr` local bindings above `---` stay in scope below `---`.
  - more than one `---` line produces a syntax diagnostic.
  - playback starts at step `0` = post-setup state (`|◄` resets to post-setup); turn strip and step counter cover only the main section.
  - analytics computes piece cycles and center orientations for the main section only, rendered on top of the post-setup state.
  - library `$ref` expansion uses only the referenced entry's main section (not its setup).
  - `invert`, `simplify`, and `mirror` transform only the main section while preserving setup.
  - add a shared helper `resolveLibrarySlug(entries, refName)` (exact match first, then lowercase alphanumeric `-` slug; returns ambiguity diagnostic on collision) for guide embeds.
- **toolchain note**: `docs/status.md` notes `bend` is not installed locally on this machine; verify whether `bend` is available in the execution environment before modifying `bend/sequence/` and regenerating `src/generated/bend/`. if `bend` is unavailable, pause and report or run on a host with `bend` installed rather than hand-editing generated Bend output.
- **pass criteria**: `bun test tests/unit/` passes with unit tests covering setup+main parsing, scope sharing, duplicate `---` rejection, playback start/reset, analytics-on-post-setup, `$ref` exclusion of setup, `invert`/`simplify`/`mirror`, and slug resolution + collision.

### G2 · `guides` storage, unified sync, and `furl op`

- **goal**: persist and sync `guides` alongside `records` and `workspaces` in IndexedDB and SQLite.
- **ownership**: `src/storage/**`, `server/**`, `tests/unit/sync*.test.ts`, `tests/e2e/storage.spec.ts`.
- **requirements**:
  - schema: `GuideRecord = { id: string; workspaceId: string; body: string; updatedAt: number }`. title is derived from the mandatory leading `# Title` heading in `body`.
  - IndexedDB upgrade adds confirmed `guides` store + guide drafts; outbox accepts `table: 'guides'`.
  - SQLite migration adds `guides` table sharing `meta.revision` (non-destructive upgrade preserving existing `records`, `workspaces`, tombstones, receipts, visitors, and agent connections).
  - `POST /api/sync` validates `guides` puts (`workspaceId` must exist and is immutable after creation; `body` must be a string) and deletes (writes tombstone).
  - deleting a workspace cascade-deletes its linked guides in the same logical action; 5s undo restores the workspace and its guides together.
  - `furl op` supports `list guides`, `get guides <id>`, `put guides <id> <json|->`, `del guides <id>`.
- **pass criteria**: unit + `fast-check` sync property tests cover `guides` put/del/tombstone/reset/cascade-delete, and `tests/e2e/storage.spec.ts` passes.

### G3 · navbar update and `/guides` index screen

- **goal**: update global navigation and implement `/guides` matching approved Figma frames (`161:145946`, `162:145842`).
- **ownership**: `src/ui/app.ts`, `src/ui/pages.ts`, `src/ui/icons.ts`, `src/styles/**`.
- **requirements**:
  - navbar: `home`, `puzzles`, `collection`, `guides` (with open-book vector icon) on the left; icon-only `github` link (`aria-label="GitHub"`) flushed right via flex spacer.
  - routes: `/guides` and `/guides/<id>` (offline SPA shell supported in `src/sw.ts` if route matching is needed).
  - `/guides` layout: `Box` titled `guides` containing a graphic card grid matching `collection` (3 columns desktop / 2 columns mobile; each card shows a sunken 3D thumbnail in its linked workspace's background color, guide title, and workspace tag — stacked vertically on mobile so nothing clips; no middle-dot separators or em-dashes).
  - action row: workspace selector dropdown + `+ new guide` primary button. creating a guide seeds `# untitled\n\n` linked to the chosen workspace and navigates to `/guides/<id>` in `edit` mode.
  - empty states: no workspaces yet → prompt with link to `puzzles`; workspaces exist but no guides → empty state with workspace selector + `+ new guide`.
- **pass criteria**: `tsc --noEmit`, `bun run build`, and Playwright desktop + mobile screenshots match `161:145946` and `162:145842`.

### G4 · guide view (`/guides/<id>`), syntax-highlighted editor, and 3D embed pool

- **goal**: implement `read` and `edit` modes matching approved Figma frames (`161:146896`, `161:148021`, `162:146036`, `162:146405`).
- **ownership**: `package.json`, `bun.lock`, `src/ui/guides.ts`, `src/ui/guide-embeds.ts`, `src/ui/guide-editor.ts`, `src/renderer/**`, `src/styles/**`.
- **requirements**:
  - install `marked` and `dompurify` (`@types/dompurify` in `devDependencies`).
  - page structure: NO outer wrapper window; `read` and `edit` `paper` folder tabs sit flush on a 1px baseline directly inside `content`; breadcrumb `you are here: furl » guides » <title>` with right-aligned `« <workspace>`.
  - default tab: `read` for existing guides, `edit` for newly created empty guides.
  - **`read` view**:
    - render GFM markdown (`Gelasio` headings, `Arimo` body, `Cousine` inline code/blocks, 2000s bordered tables) sanitized via `DOMPurify`.
    - intercept ```` ```player ```` and ```` ```result ```` fenced blocks and mount furl `Box` embeds:
      - `player`: green `Box` header (`player`), full unclipped 3D cube well (inheriting linked workspace background color, default view, and primitives, with d-pad & drag), and single 28px cassette transport bar (`|◄`, `◄|`, `►`, `|►`, `►|`, step counter, speed). no raw furl-lang header, no turn strip, no sticker controls or analytics toggle.
      - `result`: blue `Box` header (`result`), full unclipped 3D cube well in final state with analytics overlay active (rotatable, hover/click to focus cycles & centers). no controls bar, no raw notation header.
    - invalid embed (syntax error, unresolved or ambiguous `$slug`, cycle, blocked turn): show Helix-style red diagnostic inside that embed box without breaking the rest of the guide.
    - **WebGL budget**: render idle/offscreen embeds as static snapshots via a shared offscreen Three.js renderer (extending `src/ui/thumbs.ts` pattern) and promote visible/interacted embeds to a bounded live WebGL pool (e.g. max 4 active contexts, LRU eviction back to snapshot) so guides with 20+ embeds never lose WebGL contexts.
  - **`edit` view**:
    - no separate title field and no `workspace:` filler text.
    - syntax-highlighted `Cousine` monospace markdown editor (overlay/backdrop pattern matching `src/ui/workspace.ts`): highlights `#` headings (bold navy), ```` ```player ````/```` ```result ```` fences (bold green), `---` separator (bold muted), `$ref` inside furl blocks (underlined bold blue), modifiers `'`/`2` (bold red), and inline code.
    - mandatory `# Title` H1 validation: if missing/empty, show inline red diagnostic while still auto-saving draft locally; title falls back to `untitled` in index/breadcrumb until fixed.
    - auto-save drafts on edit (debounced sync via `/api/sync`, no save button).
    - bottom-right `delete guide` button (executes immediately, navigates to `/guides`, shows 5s undo banner).
- **pass criteria**: `tsc --noEmit`, unit tests for markdown/embed extraction, H1 title parsing, and WebGL pool eviction, plus Playwright desktop + mobile visual comparison against `161:146896`, `161:148021`, `162:146036`, `162:146405`.

### G5 · hosted MCP guide tools

- **goal**: expose guide read/write/open/delete tools on `/mcp` so agents can author and validate guides alongside workspace libraries.
- **ownership**: `src/mcp/**`, `src/agent/**`, `server/**`, `tests/unit/mcp.test.ts`, `tests/e2e/agent.spec.ts`.
- **requirements**:
  - implement `list_guides`, `read_guide`, `write_guide`, `open_guide`, `delete_guide` per [agent-api.md](agent-api.md#live-guides).
  - `read_guide` and `write_guide` compile all `player` and `result` blocks against the linked workspace's puzzle, primitives, and slugified library and return `embeds: [{ index, kind, ok, diagnostics }]`.
  - `write_guide` rejects missing `# Title` with `invalid_input`; enforces edit access, `request_id` replay, and `expected_revision` conflict handling.
  - update schema fingerprint in `tests/unit/mcp.test.ts`.
- **pass criteria**: `tests/unit/mcp.test.ts` and `tests/e2e/agent.spec.ts` pass covering observe vs edit permissions, embed diagnostics, idempotency, and revision conflicts.

### G6 · end-to-end, accessibility, offline, and visual verification

- **goal**: full integrated verification across all 5 Playwright browser configurations.
- **ownership**: `tests/e2e/guides.spec.ts`, `tests/e2e/a11y.spec.ts`, `tests/e2e/offline.spec.ts`, `docs/status.md`.
- **requirements**:
  - `tests/e2e/guides.spec.ts`: create workspace + saved sequence → create guide → write markdown with `player` (`$sune'\n---\n$sune`) and `result` (`$sune`) → switch to `read` → step playback & focus analytics cycle → reload & verify persistence/sync → delete guide & undo → delete workspace & verify cascade-delete + undo restore.
  - stress test a guide with 16+ embeds to confirm zero WebGL context loss.
  - keyboard navigation & screen-reader labels pass in `tests/e2e/a11y.spec.ts`.
  - offline read & edit pass in `tests/e2e/offline.spec.ts`.
  - run full `bun run check` gate across `chromium`, `firefox`, `webkit`, `android-emulation`, and `iphone-emulation`.
  - update `docs/status.md` and close `docs/issues/0024-puzzle-guides.md` on completion.
