# design

furl looks like a 2000s web page, cleaned up: a centered page on a tiled background, a banner, a link bar, boxed sections, table borders, visitor counters and 88×31 badges. it is a website, not a desktop operating system, so no window chrome, title bars or menu bars.

the cleanup is frame `A5 · A, bevel and inset principles` in `brainstorming`: A's page, with its controls built the way 2000s desktop software built them. actions are raised (light top-left edge, dark bottom-right edge), inputs and readouts are sunken (the reverse), the current choice is pressed in, separators are engraved lines, and boxes keep a hard drop shadow.

control rules:

- window header banners (`.box > h2`, `.box-head`, `.changelog-header` and embed headers) never contain buttons with a background fill. the floating bottom undo notice is a toast, not a window header banner; its `undo` button is ink on paper.
- stateful buttons such as `invert` and `analytics` are raised when inactive and pressed when active.
- every dropdown and the editable category combobox share the `mirror` trigger: a 28px raised paper button with a compact caret, and an anchored bevel menu with a recessed zebra list.
- the home notation and specs tables, the library and primitives share a sunken table well, raised header cells and zebra rows. the primitives table and viewer wells are 260px tall and their control rows align on desktop.
- standalone add, delete, edit, reset and upload actions use 28px raised buttons with a compact monochrome vector icon and a label. header, row and banner icon actions stay flat. library delete and primitive remove both use a flat `×` with an accessible name.
- the sequences folder-tab `+` (`.tab-plus`) belongs to the folder tab strip.
- the `see more` and `back` changelog link lives inside the `news` window and uses the same footer link style as `support furl on GitHub »` in `visitors`.

controls share one size: buttons, fields, counters and box headers are 28px tall, and notation has a single text size. widths follow the content or the column.

figma file: `https://www.figma.com/design/4LiMuy5krWmmXFkplwKqfh/furl`. pages in order: `brainstorming` (aesthetic exploration), `foundation` (colors, fonts, components, 5-6 colors and 2-3 fonts), `app` (full screens). each page starts when the previous one is settled.

the `foundation` page is agreed: six interface colors (ink, paper, shade, white, navy, blue), the six sticker colors as a separate set, three fonts (gelasio for titles, arimo for the interface, cousine for notation), the bevel effect styles and the Button, Field and Box components. the furl wordmark is artwork, not a fourth font.

the logo is the cube after `F U R L` from solved (yellow up, blue front, red right) to the left of the "furl" wordmark; the cube alone is the favicon. both are components in `foundation`, and both the cube and the "furl" wordmark are exported svg artwork from figma rather than css-stroked text.

the outer viewport uses the tiled blue-square background, and the centered 860px column sits on a solid `navy` band narrower than the viewport so the top and bottom plain-text site info strips sit on solid `navy` (top: `Welcome to furl! | v0.2.0 | best viewed in any browser`; bottom: `furl v0.2.0 | powered by Bend & Three.js | no ads, ever`). the outer page frame uses `A5`'s 2px white top-left bevel, 3px dark bottom-right bevel and 8px hard drop shadow. inside the top of the page sit the banner with the logo, the sticker strip, the `A4`-style navy-gradient nav bar (`home`, `puzzles`, `collection`, `guides` on the left, each with its own vector icon and a yellow active tab, plus icon-only `agents` and `github` links flushed to the right; switching to another tab remembers the last visited child route for that tab, while clicking the active tab returns to its index), and the warm-tinted breadcrumb strip (`you are here: furl » ...`, with a right-aligned `settings`, `« workspace` or linked workspace link inside workspaces and guides).

the site has five top-level views sharing that chrome: `home` (a classic 2000s portal with a full-width hero and static 3d analytics preview, a left sidebar with `news` — sourced from the latest `docs/changelog/vX-Y-Z.md` with a `see more` link in its footer that swaps the main column in place for a `changelog` window grouping each release under `added`, `improved`, `changed`, `fixed`, with `#changelog` hash support; the news link changes to `back` while open and the changelog banner has no back button — `specs` and `visitors`, and a right main column with `what furl does` and `sequence notation`, stacking main content before sidebar on phone), `puzzles` (one window per category, with no enclosing `puzzles` box, each with its own title banner: `nxnxn` navy, `cuboids` green, `3x3x3 modifications` orange, `bandaged` red, in that order, empty categories hidden; every window collapses through the same flat chevron toggle as the guide viewers, starts expanded and remembers collapsed windows in `localStorage`; each window holds a 3-column desktop / 2-column phone grid of tiles showing only a sunken thumbnail well and puzzle name with no filler text), `collection` (collapsible windows like `puzzles`, holding a grid of the user's saved named puzzle workspaces, each reflecting its chosen well background color and puzzle-type tag, plus `+ new puzzle`), `guides` (a graphic card grid matching `collection` where each guide card shows a sunken 3d thumbnail in its linked workspace's color, the guide title and its workspace tag, with a workspace selector and `+ new guide` action row; opening a guide renders directly on the page with no enclosing window, `read` and `edit` folder tabs flush on a 1px baseline, breadcrumb `you are here: furl » guides » <title>` with right-aligned `« <workspace>`, mandatory `# Title` heading in markdown, inline `$...$` and display `$$...$$` LaTeX math typeset offline with KaTeX (never inside code, `player`/`result` or `::scratchpad`), `player`, `result`, and `::scratchpad` embeds reusing furl's `Box` with colored header bars and one unified workspace-style collapsible 3d viewer (unclipped cube well with d-pad + central reset-view button, cassette transport controls `|◄`, `◄|`, `►`, `|►`, `►|`, step counter, speed, `analytics` toggle, and ephemeral `invert` / `mirror` / `simplify` controls): both `player` and `result` render with the workspace's green `cube view` header (`player` starts at step `0` with `analytics` off; `result` starts at the end with `analytics` on); `::scratchpad` renders with a burnt-orange `scratchpad` header, starts at step `0` with `analytics` off, and always displays a clean sequence input (no placeholder filler) for `x` (compiled as `x' --- x`) above the turn strip — all collapsed by default to show their resulting expanded move sequence (not the raw furl-lang source) with a compact icon-only header toggle to expand/collapse the 3d viewer above the sequence, and a syntax-highlighted `Cousine` markdown editor in `edit` with `$ref` autocomplete inside embed blocks, `upload image` button plus drag-and-drop and clipboard paste inserting `![alt](asset:<id>)` (rendered as `<img>` blob urls), auto-save and `delete guide`), and the unified `setup` / `workspace settings` screen. both `setup` and `workspace settings` share one layout: a `workspace` box (`name` field, `background` color trigger opening an `A5` 2000s color picker with a sunken 2d saturation/value square, vertical hue slider, live swatch and 4×2 presets, `default view` selector that also orients the workspace's primitive faces, and a bottom right-aligned action row with `create workspace »` on setup or `reset defaults` and `delete workspace` on settings) above a puzzle-agnostic `primitives` box (3d preview well with d-pad and `►` playback readout on the left that animates and holds the moved state, sunken 2-column `symbol` / `move` table preloaded with that puzzle's sane defaults where every row can be edited inline or removed, and an inline `symbol` + `select legal move` + `+ add` bar on the right). destructive actions (deleting a sequence, removing a primitive, resetting defaults, deleting a workspace or guide) execute immediately and show a navy, yellow-bordered undo banner for ~5 s with an ink-on-paper `undo` button ([web](/Users/vistor/piwa/hall/rulebooks/web.md)).

the workspace has no page title and no save or discard buttons. it consists of three boxed sections: `sequences` (blue header), `cube view` (green header), and `flat view` (orange header, always visible below `cube view`). interface text says only what the user needs: no subtitles, counts or status lines that restate what is visible.

`sequences` uses real `paper` folder tabs sitting directly inside the box body on a 1px baseline rule (the active tab merges into the box background; inactive tabs sit slightly lower in a light warm tint, with no nested inner frame). each open sequence is a closable tab and `+` opens a new tab showing the library: a sunken `list well` in `A5`'s style (raised-bevel `name` and `notation` headers, alternating zebra rows, `navy` selected row) plus a `new sequence` action. the sequence editor uses `Cousine` monospace with syntax highlighting (green bold local names, underlined blue bold linked library references, ink face turns, red bold modifiers). typing `$` opens a text-editor completion list anchored below the cursor (`A5` raised box, sunken list well, `navy` selected row, no hint footer; `Tab` or arrow keys navigate, `Enter` accepts and binds by identity, `Esc` dismisses). invalid or undefined notation highlights the offending token in red, shows a short Helix-style red diagnostic right-aligned on the same editor line (no extra error box or filler), disables `invert`/`simplify`, playback and `analytics` controls, mutes the turn strip, and dims the cube well in place so nothing shifts vertically. non-editable readouts (the expanded turn strip below the editor and the playback step counter) use the warm recessed tint (`#EDE5CE`) with `bevel/engraved` and `ink` text so they clearly read as results rather than editable fields; toggling `simplify` dims the original turn strip and places the simplified turn strip directly beneath it in control of playback and analytics (no rewrite explanation panel or new-tab button).

`cube view` merges playback and analytics into one view with no folder tabs. inside the sunken cube well, a raised-bevel 3×3 d-pad (`▲`, `◄`, center reset-view icon button, `►`, `▼`) sits in the bottom-right corner to step the camera between canonical angles and reset to the workspace's default view; free drag snaps on release to the nearest canonical angle. below the cube well, all controls share a single 28px row on both desktop and phone: cassette transport icons (`|◄` reset to start, `◄|` previous turn, `►` play / `❚❚` pause, `|►` next turn, `►|` go to end), the recessed step counter (`07/14`), the compact speed selector (`1× ▾`), a flexible spacer, the single-sticker swatch and label input (no filler `label` or `speed` text), and the `analytics` toggle button (default raised `Button`, pressed when active). visible center stickers carry a subtle orientation tick on the 3d cube; labelled stickers show a physical paper adhesive patch (`#F7F2E4` with dark border and `Cousine` ink glyph) fixed at the dead center of that sticker in 3d. in `analytics`, focusing a cycle or piece fades the rest of the cube (stickers and grid lines together) uniformly to `0.26` opacity while keeping focused stickers vivid; cycle paths are smooth elevated arcs with white halo and sharp arrowheads (`#4E6294` core dimmed, `#1A1A2E` core focused): cycles of three or more pieces use single-headed arrows with an origin dot whose start and end attach to distinct orthogonal offset points around each sticker center (the four cardinal directions in the sticker's local plane) so incoming and outgoing arrows never collide, while 2-cycles (swaps of two pieces) use a single double-headed arrow between the two stickers; center orientation changes are drawn as isometric curved rotation arcs projected onto the face plane (single 90° arc for quarter turns, twin symmetric arcs for 180° half turns) in the same halo-and-core style. avoid floating popups/modals outside editor completion; everything else sits in the box layout.

`flat view` sits directly below `cube view` in an orange-header `A5` box with a sunken well matching the workspace background color. it is read-only (no pointer or keyboard interaction), dims in place alongside `cube view` when notation is invalid, and renders all six faces in canonical orientation (`U` top, `L F R B` middle row, `D` bottom) as a shared-scale 6-view orthographic projection from the puzzle's 3d geometry (preserving bandaged fused stickers, super center circles/wedges, and shape-shifted overhangs/45° slices). it stays live-synced with `cube view` for playback, sticker labels, and `analytics` (matching focus/unaffected dimming, per-face orientation arcs, and a single shared cross-face 2d overlay for cycle arrows and open paths).

`/settings` opens with a green `cube palette` box above `agents`: a `preset` dropdown (`classic`, `furl`, `pastel`, `high contrast`, `japanese`, `retro`) and a read-only row of six raised face swatches lettered `U D F B R L`, shared with workspace settings. a choice applies at once, with no save button, and syncs across devices. the preset colours every face a workspace has not customized (cube view, flat view, thumbnails, guide embeds, setup preview, agent inspect), the top sticker strip, and every window banner through the `--palette-*` and `--banner-*` tokens. `classic` is the original palette and `japanese` rearranges it; the other presets keep banner text at 4.5:1 or better with white text.

`collection` category windows cycle their banners through the palette's tones in alphabetical order: green, navy, burnt orange, blue, red, with `uncategorized` taking the next tone.

the workspace box in setup and settings shares the global settings swatch layout and turns each swatch into a picker trigger. a swatch opens the shared hsv picker with sticker presets, and changes immediately recolor the primitive preview. reset defaults restores the puzzle palette.

## responsive layout

phone (`390px` reference) keeps the same 2000s chrome and stacked `sequences` / `cube view` / `flat view` boxes with an 8px navy margin around the outer `A5` page frame, a compact banner, horizontally scrollable tabs and turn strip, the compact d-pad in the cube well, the single-row control bar (`|◄`, `◄|`, `►`, `|►`, `07/14`, `1× ▾`, sticker swatch, label field, `analytics`), and the three 88×31 footer badges.

## interaction and accessibility

- keyboard and focus: every tab, button, d-pad control, table row, completion item, turn cell and input is keyboard reachable with a visible focus ring (`navy`/`ink` contrast). inside the editor, typing `$` opens completion; `Tab` and arrow keys move selection, `Enter` binds the selected library sequence by identity, and `Esc` dismisses. clicking or activating any turn in the expanded turn strip scrubs playback to that step.
- pointer and touch: every action is a visible control; no action depends on hover or special gestures. in analytics, hover previews a cycle on pointer devices and click/tap locks focus on that cycle or piece until cleared or another piece is selected.
- accessibility: controls have explicit screen-reader labels (including icon-only cassette transport buttons `|◄`, `◄|`, `►`, `|►`, `►|`, d-pad buttons `▲`, `◄`, reset view, `►`, `▼`, tab close `×` and `+`), text and controls meet contrast requirements, and states never rely on color alone (errors use `■` text diagnostics, active controls use pressed bevels, active turns use solid `navy` chips).

## authority and approved frames

[product.md](product.md), [language.md](language.md), [storage.md](storage.md) and [acceptance.md](acceptance.md) are authoritative for behavior, state transitions and data contracts. figma (`4LiMuy5krWmmXFkplwKqfh`) is authoritative for the foundation and major new screens; incremental UI additions and polish (including the go-to-end button and confirmed category banners: `nxnxn` navy, `cuboids` green, `3x3x3 modifications` orange, `bandaged` red) are governed by this file, live code and playwright screenshots.

approved frames on `app` (`https://www.figma.com/design/4LiMuy5krWmmXFkplwKqfh/furl`):

- `foundation`: `?node-id=1-2`
- `workspace · desktop`: `?node-id=33-20392`
- `workspace · analytics`: `?node-id=61-35863`
- `workspace · analytics · focused cycle`: `?node-id=61-43707`
- `workspace · analytics · focused centre`: `?node-id=64-49435`
- `workspace · library`: `?node-id=71-42649`
- `workspace · completion`: `?node-id=100-49419`
- `workspace · invalid`: `?node-id=100-57117`
- `workspace · simplify`: `?node-id=104-62993`
- `workspace · library · empty`: `?node-id=108-69780`
- `workspace · library · states`: `?node-id=108-70678`
- `workspace · mobile`: `?node-id=114-84432`
- `workspace · mobile · analytics`: `?node-id=114-84604`
- `workspace · mobile · library`: `?node-id=114-84813`
- `home · desktop`: `?node-id=137-84622`
- `home · mobile`: `?node-id=138-91403`
- `puzzles · desktop`: `?node-id=142-91456`
- `puzzles · mobile`: `?node-id=142-99260`
- `collection · desktop`: `?node-id=142-99542`
- `collection · mobile`: `?node-id=142-107417`
- `setup · desktop`: `?node-id=144-105052`
- `setup · mobile`: `?node-id=144-106040`
- `workspace · settings · desktop`: `?node-id=145-111874`
- `workspace · settings · mobile`: `?node-id=145-112842`
- `workspace · settings · color picker`: `?node-id=149-118712`
- `guides · desktop`: `?node-id=161-145946`
- `guide · read · desktop`: `?node-id=161-146896`
- `guide · edit · desktop`: `?node-id=161-148021`
- `guides · mobile`: `?node-id=162-145842`
- `guide · read · mobile`: `?node-id=162-146036`
- `guide · edit · mobile`: `?node-id=162-146405`

## navigation and view labels

.nav-bar and .breadcrumb stick to the top of the viewport while .banner scrolls away so tab switching stays reachable from anywhere on long pages. route navigation prepares the next view before swapping #view and restores per-route scroll position without clearing the page first or looping scroll frames, avoiding flashes on tab switches. link navigation and the homepage changelog toggle preserve scroll position where page height allows; programmatic navigation starts at the top.

transient workspace UI state (per-tab playback cursor, `invert`, `mirror`, `simplify`, `analytics`, `speed`, `selected` sticker, and camera orientation) persists in memory per workspace across tab switches during the session and resets on full reload.

in sequence viewers (workspace turn strip and guide embeds), the compact flat copy icon copies the currently displayed sequence (respecting active `invert`, `mirror`, and `simplify`) to the clipboard with brief feedback.

library entries may share names; rows whose non-empty trimmed name collides with another entry in the same workspace show a yellow warning icon with an accessible label next to the row's `×` delete button.

default view choices use corner or face notation (`UFR`, `UBR`, `F`).
