import {actionIcon} from "./action-icon.ts";
import {bindSequenceActions, mountSpeedDropdown, paintTurnStrip, sequenceActionsHtml} from "./sequence-controls.ts";
import {bindSequenceCopy, sequenceStripsHtml} from "./sequence-copy.ts";
import {patchWorkspace, registerAgentView} from "../agent/bridge.ts";
import * as D from "../domain/index.ts";
import {blockedMoveMessage} from "../domain/puzzles.ts";
import type {TabPosition} from "./workspace-session.ts";
import {clampCursor, clearLiveSaver, flushLiveSession, prunePositions, recallSession, setLiveSaver, rememberSession, usableCamera, validSpeedIndex} from "./workspace-session.ts";

/** Cassette transport icons: one 16x16 box, solid fills, so every glyph shares the same weight and optical size. */
const icon = (shapes: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
const TRANSPORT_ICONS = {
  reset: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M14 3v10L5.5 8z"/>'),
  previous: icon('<path d="M11 3v10L2 8z"/><rect x="11.5" y="3" width="2.5" height="10"/>'),
  play: icon('<path d="M4 2.5v11L13.5 8z"/>'),
  pause: icon('<rect x="3" y="3" width="3.5" height="10"/><rect x="9.5" y="3" width="3.5" height="10"/>'),
  next: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M5 3v10l9-5z"/>'),
  end: icon('<path d="M2 3v10L10.5 8z"/><rect x="11.5" y="3" width="2.5" height="10"/>'),
};
import { dpadHtml } from "./dpad.ts";
import type { CameraStep } from "../renderer/index.ts";
import { createFlatView } from "../renderer/flat.ts";
import { StorageClient, projection, getWorkspace, setTabState, putWorkspace, loadWorkspaces, workspaceLibraryKey, putStickerLabels, readLegacyStickerLabels, MAX_STICKER_LABEL_LENGTH, type Entry, type Workspace } from "../storage/index.ts";
import {
  completionEntries,
  diagnosticTitle,
  sameDismissedToken,
  entrySource,
  entryText,
  escapeHtml as esc,
  findLibraryEntryByAlias,
  greekLabel,
  referenceAlias,
} from "./helpers.ts";
import type { NoticeBanner } from "./undo.ts";

type Tab = { entry: Entry; text: string };

const DUPLICATE_ICON =
  '<svg class="duplicate-icon" role="img" aria-label="Duplicate sequence name" viewBox="0 0 16 16" width="16" height="16"><title>Duplicate sequence name</title><path d="M8 1.5 15 14H1z" fill="#ffd21f" stroke="#222" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 6v4" stroke="#222" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="12" r=".9" fill="#222"/></svg>';

const fresh = (puzzleKey: string): Tab => ({
  entry: {
    version: 1,
    id: crypto.randomUUID(),
    puzzle: puzzleKey,
    notation: 1,
    name: null,
    expression: "",
    bindings: [],
  },
  text: "",
});

export {blockedMoveMessage};

/**
 * The labels a workspace mounts with: the synced record's, else (until the post-sync migration moves them) the legacy
 * localStorage labels, shown as they were. `fromRecord` is false only for that legacy fallback.
 */
export function stickerLabelsOnMount(workspace: Pick<Workspace, "id" | "stickerLabels">, store?: Pick<Storage, "getItem">) {
  if (workspace.stickerLabels) return {labels: workspace.stickerLabels, fromRecord: true};
  return {labels: readLegacyStickerLabels(workspace.id, store)?.labels, fromRecord: false};
}

export type WorkspaceHooks = { setCrumb(text: string): void };

/**
 * Mounts the composer, cube view and flat view of one saved workspace into `root`; resolves to a disposer for route changes. When mounting
 * fails part way, the renderers it already allocated are released and `root` is emptied before the error propagates.
 */
export async function mountWorkspace(
  root: HTMLElement,
  storage: StorageClient,
  workspace: Workspace,
  hooks: WorkspaceHooks,
  banner: NoticeBanner,
): Promise<() => void> {
  const owned: (() => void)[] = [];
  try {
    return await mountWorkspaceParts(root, storage, workspace, hooks, banner, owned);
  } catch (error) {
    for (const release of owned.reverse()) try { release(); } catch { /* keep releasing the rest */ }
    root.replaceChildren();
    throw error;
  }
}

async function mountWorkspaceParts(
  root: HTMLElement,
  storage: StorageClient,
  workspace: Workspace,
  hooks: WorkspaceHooks,
  banner: NoticeBanner,
  /** releases for what this mount allocated, run only if it fails before handing back its disposer */
  owned: (() => void)[],
): Promise<() => void> {
  const puzzle = D.getPuzzle(workspace.puzzleId)!;
  let catalog = D.buildCatalog(puzzle, workspace.primitives);
  /** every sequence of this workspace carries this key, so two workspaces of one puzzle never share a library */
  const workspaceKey = workspaceLibraryKey(workspace);
  const scoped = (entries: readonly Entry[]) => entries.filter((e) => e.puzzle === workspaceKey);
  const label = (m: D.Move) => D.formatWorkspaceMove(workspace.primitives, m);
  const disposers: (() => void)[] = [];
  const listen = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void) => {
    document.addEventListener(type, fn);
    disposers.push(() => document.removeEventListener(type, fn));
  };
  const listenWindow = (type: string, fn: () => void) => {
    window.addEventListener(type, fn);
    disposers.push(() => window.removeEventListener(type, fn));
  };
  let local = await storage.read(),
    library = scoped((await storage.view()).library);
  let tabs: Tab[] = [],
    active = "",
    libraryOpen = true;
  let selectedLibraryId: string | null = null;
  try {
    const saved = getWorkspace(workspace.id)?.tabState as
      | { tabs?: Tab[]; active?: string; libraryOpen?: boolean }
      | undefined;
    if (saved && Array.isArray(saved.tabs)) {
      tabs = saved.tabs;
      active = saved.active ?? "";
      if (typeof saved.libraryOpen === "boolean")
        libraryOpen = saved.libraryOpen;
      else libraryOpen = tabs.length === 0;
    }
  } catch {
    /* recovery may be unavailable */
  }
  // edits and deletions that synced while the workspace was closed are already in the baseline: bring saved tabs up to date
  {
    const records = new Map(local.records.map((r) => [r.id, r]));
    tabs = tabs.flatMap((t) => {
      const rec = records.get(t.entry.id);
      if (rec?.deleted) return [];
      const incoming = library.find((e) => e.id === t.entry.id);
      const pending = local.outbox.some((o) => o.operation.kind === "put" && o.operation.entry.id === t.entry.id);
      if (incoming && rec && rec.deviceId !== local.deviceId && !pending)
        return [{ entry: structuredClone(incoming), text: entryText(incoming) }];
      return [t];
    });
  }
  // a draft belongs to the workspace that has it open; a draft no workspace has open is recovered here
  const draftOwned = (id: string) =>
    loadWorkspaces().some((w) =>
      ((w.tabState as { tabs?: Tab[] } | undefined)?.tabs ?? []).some((t) => t.entry.id === id),
    );
  if (local.draft && local.draft.entry.puzzle === workspaceKey && !draftOwned(local.draft.entry.id)) {
    const recovered = {
      entry: local.draft.entry,
      text: entryText(local.draft.entry),
    };
    const i = tabs.findIndex((t) => t.entry.id === recovered.entry.id);
    if (i < 0) {
      tabs.push(recovered);
      if (!active) active = recovered.entry.id;
      libraryOpen = false;
    }
  }
  if (!tabs.some((t) => t.entry.id === active))
    active = tabs[0]?.entry.id ?? "";
  if (!tabs.length) libraryOpen = true;

  let state = D.createPlaybackState(),
    rawLabels: string[] = [], // raw expanded turns before invert/mirror/simplify
    expanded: D.Move[] = [], // physical moves after invert + mirror (before simplify)
    expandedLabels: string[] = [], // labels of `expanded` in the workspace's own primitive symbols
    moves: D.Move[] = [], // physical moves played (the simplified list when simplify is on)
    moveLabels: string[] = [],
    inverse = false,
    mirror: string | null = null,
    simplify: D.SimplifyMode | null = null,
    error: D.SequenceError | undefined;
  // each open sequence keeps its playback position, inverse toggle and mirror plane while the user switches tabs
  flushLiveSession(workspace.id);
  const session = recallSession(workspace.id);
  const positions = prunePositions(session?.positions ?? new Map(), tabs.map((t) => t.entry.id));
  // the pose a tab of this mount is saved under, so a default view changed while mounted never tags an older camera
  let cameraView = workspace.defaultView;
  const position = (): TabPosition => ({
    // an invalid sequence keeps the cursor saved for it until a valid compile can apply it
    cursor: state.valid ? state.cursor : (positions.get(shownId)?.cursor ?? 0),
    inverse, mirror, simplify,
  });
  const pruneOpen = () => { for (const id of [...positions.keys()]) if (!tabs.some((t) => t.entry.id === id)) positions.delete(id); };
  let displayedRevision = crypto.randomUUID();
  let displayedPosition = JSON.stringify(puzzle.solvedState());
  // post-setup state: step 0 of playback (the solved state when the sequence has no `---` setup)
  let start = puzzle.solvedState();
  let lastCursor = 0, direction: 1 | -1 = 1;
  let shownId = "";
  let selected: string | null = null,
    mountedLabels = stickerLabelsOnMount(workspace),
    labels = new Map(Object.entries(mountedLabels.labels ?? {})),
    // false while only legacy labels show: an empty record must not clear them before the migration runs
    labelsFromRecord = mountedLabels.fromRecord,
    popupChoices: Entry[] = [],
    popupIndex = -1,
    popupStart = -1,
    popupQuery = "",
    dismissed = false,
    dismissedStart = -1,
    dismissedToken = "";
  let saving = Promise.resolve(),
    animation = 0;

  root.innerHTML = `    <section class="box sequences" aria-label="sequences">
      <h2>sequences</h2>
      <div class="box-body">
        <div class="tabs sequence-tabs" role="tablist" aria-label="Open sequences"></div>
        <div class="composer">
          <div class="editor-wrap">
            <pre class="highlight" aria-hidden="true"></pre>
            <textarea spellcheck="false" aria-label="Sequence notation" data-testid="sequence-editor"></textarea>
            <span id="sequence-diagnostic" class="diagnostic" role="status"></span>
            <div class="completion" role="listbox" aria-label="Sequence completion" hidden><div class="completion-list"></div></div>
          </div>
          ${sequenceActionsHtml(puzzle, workspace.defaultView)}
          ${sequenceStripsHtml(`<div class="turns" aria-label="Expanded turns" data-testid="expanded-turns"></div>
          <div class="simplified turns" aria-label="Transformed turns" data-testid="simplified-turns" hidden></div>`)}
        </div>
        <div class="library" hidden>
          <div class="list-well table-well" role="table" aria-label="Sequence library"></div>
          <button type="button" class="primary" data-action="new">${actionIcon("add")}new sequence</button>
        </div>
      </div>
    </section>
    <section class="box cube" aria-label="cube view">
      <h2>cube view</h2>
      <div class="box-body">
        <div class="cube-well" data-testid="cube-well" aria-label="Interactive cube">
          ${dpadHtml()}
        </div>
        <div class="controls">
          <button type="button" class="icon" data-action="reset" aria-label="Reset to start">${TRANSPORT_ICONS.reset}</button>
          <button type="button" class="icon" data-action="previous" aria-label="Previous turn">${TRANSPORT_ICONS.previous}</button>
          <button type="button" class="icon" data-action="play" aria-label="Play">${TRANSPORT_ICONS.play}</button>
          <button type="button" class="icon" data-action="next" aria-label="Next turn">${TRANSPORT_ICONS.next}</button>
          <button type="button" class="icon" data-action="end" aria-label="Go to end">${TRANSPORT_ICONS.end}</button>
          <output aria-label="Playback step" data-testid="step-counter">00/00</output>
          <button type="button" class="speed-btn" aria-label="Playback speed"></button>
          <span class="spacer"></span>
          <span class="sticker-swatch" data-testid="piece-swatches" role="img" aria-label="No sticker selected"></span>
          <input id="piece-label" aria-label="Sticker label" autocomplete="off" maxlength="${MAX_STICKER_LABEL_LENGTH}" disabled />
          <button type="button" class="analytics-toggle" data-action="analytics" aria-pressed="false">analytics</button>
        </div>
      </div>
    </section>
    <section class="box flat" aria-label="flat view">
      <h2>flat view</h2>
      <div class="box-body">
        <div class="flat-well" data-testid="flat-well" role="img" aria-label="All six faces unfolded"></div>
      </div>
    </section>`;

  const el = <T extends HTMLElement = HTMLElement>(s: string) =>
    root.querySelector<T>(s)!;
  const editor = el<HTMLTextAreaElement>("textarea"),
    popup = el(".completion"),
    popupList = el(".completion-list");
  const speed = mountSpeedDropdown(el<HTMLButtonElement>(".speed-btn"));
  const sequenceCopy = bindSequenceCopy(el(".seq-strips"), () => (inverse || mirror !== null || simplify !== null ? moveLabels : rawLabels).join(" "));
  disposers.push(speed.dispose);
  const current = (): Tab | undefined => tabs.find((t) => t.entry.id === active);

  function updateBreadcrumb() {
    hooks.setCrumb(
      libraryOpen ? "library" : state.tab === "analytics" ? "analytics" : "composer",
    );
  }

  function selectSticker(id: string | null) {
    selected = id;
    renderer.setSelectedSticker(id);
    const input = el<HTMLInputElement>("#piece-label");
    const swatch = el(".sticker-swatch");
    input.disabled = !id;
    input.value = id ? (labels.get(id) ?? "") : "";
    const meta = id ? puzzle.describeSticker(id) : null;
    if (id && meta) {
      swatch.dataset.pieceId = meta.pieceId;
      swatch.dataset.stickerId = id;
      swatch.style.background = D.resolveStickerColor(meta.face, meta.colorHex, workspace.stickerColors);
      swatch.setAttribute("aria-label", meta.ariaLabel);
    } else {
      delete swatch.dataset.pieceId;
      delete swatch.dataset.stickerId;
      swatch.style.background = "";
      swatch.setAttribute("aria-label", "No sticker selected");
    }
  }

  const renderer = puzzle.createRenderer({
    container: el(".cube-well"),
    stickerColors: workspace.stickerColors,
    onSelectSticker: selectSticker,
  });
  owned.push(() => renderer.dispose());
  // a flat view that cannot get WebGL leaves an empty well; the rest of the workspace works without it
  const flatView = createFlatView(el(".flat-well"), renderer);
  if (flatView) owned.push(() => flatView.dispose());
  el(".cube-well").style.background = workspace.background;
  el(".flat-well").style.background = workspace.background;
  el(".cube-well").dataset.view = workspace.defaultView;
  renderer.setCameraView(D.getView(puzzle, workspace.defaultView).direction);
  // the camera of the last visit comes back unless the workspace's default view changed since
  const savedCamera = usableCamera(session?.camera ?? null, workspace.defaultView);
  if (savedCamera) renderer.setCameraSnapshot?.(savedCamera);
  if (labels.size) renderer.setStickerLabels(labels);
  const labelRecord = () => labels.size ? Object.fromEntries([...labels].sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0)) : undefined;
  // renderers repaint themselves on a new palette preset; the selected sticker swatch follows
  disposers.push(D.onPaletteChanged(() => selectSticker(selected)));
  void document.fonts?.load("700 16px Cousine", "Aα").then(() => renderer.refreshPatches()).catch(() => {});

  if (session?.selected && puzzle.describeSticker(session.selected)) selectSticker(session.selected);
  el<HTMLInputElement>("#piece-label").oninput = (e) => {
    const input = e.target as HTMLInputElement;
    input.value = greekLabel(input.value);
    if (selected) {
      if (input.value) labels.set(selected, input.value);
      else labels.delete(selected);
      renderer.setStickerLabels(labels);
      // every edit goes to IndexedDB right away (only the network delivery is batched), so a reload never loses one
      labelsFromRecord = true;
      workspace.stickerLabels = labelRecord();
      void putStickerLabels(workspace.id, workspace.stickerLabels).catch(fail);
    }
  };

  root.querySelectorAll<HTMLElement>("[data-step]").forEach(
    (b) => (b.onclick = () => renderer.stepCamera(b.dataset.step as CameraStep)),
  );
  el("[data-reset-view]").onclick = () => (cameraView = workspace.defaultView, renderer.setCameraView(D.getView(puzzle, workspace.defaultView).direction, true));

  let disposed = false;
  function fail(e: unknown) {
    if (disposed) return;
    banner.error(e instanceof Error ? e.message : String(e));
  }

  function recover() {
    try {
      setTabState(workspace.id, { tabs, active, libraryOpen });
    } catch (e) {
      fail(e);
    }
  }

  function serialize(tab: Tab) {
    const parsed = D.parseComposerText(tab.text);
    const localNames = new Set(parsed.definitions.map((d) => d.name));
    const refNames = new Set(
      D.tokenizeForHighlight(tab.text)
        .filter((t) => t.kind === "reference")
        .map((t) => tab.text.slice(t.start + 1, t.end)),
    );
    const savedBindings = tab.entry.bindings.filter(
      (b) =>
        b.kind === "saved" && refNames.has(b.name) && !localNames.has(b.name),
    );
    for (const name of refNames) {
      if (localNames.has(name) || savedBindings.some((b) => b.name === name))
        continue;
      const match = findLibraryEntryByAlias(library, name);
      if (match) {
        savedBindings.push({
          kind: "saved",
          name,
          targetId: match.id,
        });
      }
    }
    tab.entry = {
      ...tab.entry,
      expression: parsed.expression.trim(),
      bindings: [
        ...parsed.definitions.map((d) => ({
          kind: "local" as const,
          name: d.name,
          expression: d.expression.trim(),
        })),
        ...savedBindings,
      ],
    };
    return structuredClone(tab.entry);
  }

  async function saveTab(entry: Entry) {
    await storage.saveDraft(entry);
    if (entry.name?.trim()) await storage.saveEntry(entry);
    await refresh();
  }

  function persist() {
    recover();
    const tab = current();
    if (!tab) return;
    const entry = serialize(tab);
    saving = saving
      .then(() => saveTab(entry))
      .catch(fail);
  }

  function sources(entry: Entry) {
    return [
      ...library.filter((e) => e.id !== entry.id).map(entrySource),
      entrySource(entry),
    ];
  }

  /** The played list: the expansion, or its simplification named back in the workspace's own primitives. */
  function chooseMoves() {
    moves = simplify ? puzzle.simplifyMoves(expanded, simplify, start) : expanded;
    moveLabels = simplify
      ? moves.map((m) => D.formatPhysicalMove(puzzle, workspace.primitives, workspace.defaultView, m))
      : expandedLabels;
  }

  function compile() {
    pendingTurn = null;
    animation++;
    renderer.setState(renderer.getState());
    const tab = current();
    if (!tab) {
      error = undefined;
      start = puzzle.solvedState();
      rawLabels = [];
      expanded = [];
      expandedLabels = [];
      moves = [];
      moveLabels = [];
      state = D.editValid(state, 0);
      paint();
      highlight();
      return;
    }
    serialize(tab);
    const result = D.compileLibrary(
      [
        ...library.filter((e) => e.id !== tab.entry.id).map(entrySource),
        D.composerSource(
          tab.entry.id,
          tab.text,
          tab.entry.bindings.flatMap((b) =>
            b.kind === "saved" ? [{ alias: b.name, target: b.targetId }] : [],
          ),
        ),
      ],
      tab.entry.id,
      { catalog },
    );
    error = result.ok ? undefined : result.errors[0];
    if (result.ok) {
      // invert, mirror and simplify transform only the main section; the setup is always played as written
      const own = inverse ? D.invertMoves(result.moves) : result.moves;
      const setup = D.resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, result.setup, null);
      const resolved = D.resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, own, mirror);
      // a puzzle with bandaging blocks some turns depending on the state: check setup and main together from solved
      const checked = D.validateMoves(puzzle, [...setup, ...resolved]);
      const inSetup = !checked.ok && checked.index < setup.length;
      const blocked = checked.ok || inSetup ? checked : {...checked, index: checked.index - setup.length};
      if (blocked.ok) {
        start = puzzle.applyMoves(puzzle.solvedState(), setup);
        rawLabels = result.moves.map(label);
        expandedLabels = mirror
          ? resolved.map((m) => D.formatPhysicalMove(puzzle, workspace.primitives, workspace.defaultView, m))
          : own.map(label);
        expanded = resolved;
        chooseMoves();
        state = D.editValid(state, moves.length);
      } else {
        const faultLabel = inSetup
          ? label(result.setup[blocked.index]!)
          : mirror
          ? D.formatPhysicalMove(puzzle, workspace.primitives, workspace.defaultView, resolved[blocked.index]!)
          : label(own[blocked.index]!);
        error = {
          code: "blocked-move" as D.SequenceError["code"],
          category: "syntax",
          message: blockedMoveMessage(puzzle.id, faultLabel, blocked.index, blocked.reason),
          owner: tab.entry.id,
          start: 0,
          end: 0,
          incomplete: false,
        };
        state = D.editInvalid(state);
      }
    } else state = D.editInvalid(state);
    paint();
    highlight();
  }

  function highlight() {
    const text = editor.value;
    const cur = current();
    let out = "",
      at = 0,
      markedInvalid = false;
    for (const t of D.tokenizeForHighlight(text, catalog)) {
      out += esc(text.slice(at, t.start));
      let kind: string = t.kind;
      if (kind === "reference") {
        const alias = text.slice(t.start + 1, t.end);
        kind = cur?.entry.bindings.some(
          (b) => b.kind === "saved" && b.name === alias,
        )
          ? "linked"
          : "definition";
      }
      if (error?.owner === active && t.start < error.end && t.end > error.start) {
        kind = "invalid";
        markedInvalid = true;
      }
      // the `---` setup separator reuses the comment colour
      const classes = kind === "setup-separator" ? "token-comment token-setup-separator" : `token-${kind}`;
      out += `<span class="${classes}">${esc(text.slice(t.start, t.end))}</span>`;
      at = t.end;
    }
    const rendered = out + esc(text.slice(at));
    el(".highlight").innerHTML =
      error && !markedInvalid && text.length > 0
        ? `<span class="token-invalid">${esc(text)}</span>\n`
        : rendered + "\n";
    const diag = el(".diagnostic");
    diag.textContent = error ? `■ ${diagnosticTitle(error.code)}` : "";
    editor.parentElement!.classList.toggle("has-diagnostic", !!error);
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 27;
    const line =
      error?.owner === active
        ? text.slice(0, error.start).split("\n").length - 1
        : 0;
    // wrapped text makes logical lines differ from visual rows, so anchor to the marked span when there is one
    const mark = el(".highlight").querySelector<HTMLElement>(".token-invalid");
    diag.style.top = `${(error?.owner === active && mark ? mark.offsetTop : 4 + line * lineHeight) - editor.scrollTop}px`;
    editor.setAttribute("aria-invalid", String(!!error));
    if (error) editor.setAttribute("aria-describedby", "sequence-diagnostic");
    else editor.removeAttribute("aria-describedby");
  }

  function scrub(cursor: number) {
    state = D.scrub(state, cursor);
    stopAndPaint();
  }

  function paint() {
    const hasTransform = inverse || mirror !== null || simplify !== null;
    if (state.cursor !== lastCursor) direction = state.cursor > lastCursor ? 1 : -1;
    lastCursor = state.cursor;
    renderer.setStale(!state.valid);
    if (state.valid) {
      // analytics shows the cumulative effect of the main prefix up to the current step, drawn on the post-setup cube
      const shown = puzzle.applyMoves(start, moves.slice(0, state.cursor));
      const position = JSON.stringify(shown);
      if (position !== displayedPosition) { displayedPosition = position; displayedRevision = crypto.randomUUID(); }
      renderer.setState(shown);
      renderer.setPlaying(state.playing);
      renderer.setAnalytics(
        state.tab === "analytics"
          ? { analysis: D.analyzeMovesEffect(puzzle, moves.slice(0, state.cursor)) }
          : null,
      );
    }
    const scrubTurn = state.valid ? scrub : null;
    paintTurnStrip(el(".turns"), rawLabels, state.cursor, scrubTurn, {dim: hasTransform || !state.valid});
    el(".simplified").hidden = !hasTransform;
    if (hasTransform) paintTurnStrip(el(".simplified"), moveLabels, state.cursor, scrubTurn, {dim: !state.valid});
    sequenceCopy.paint(state.valid && (hasTransform ? moveLabels : rawLabels).length > 0);
    for (const a of ["reset", "previous", "play", "next", "end", "analytics"])
      el<HTMLButtonElement>(`[data-action="${a}"]`).disabled = !state.valid;
    sequenceActions.paint({inverse, mirror, simplify, valid: state.valid});
    el('[data-action="play"]').innerHTML = state.playing ? TRANSPORT_ICONS.pause : TRANSPORT_ICONS.play;
    el('[data-action="analytics"]').setAttribute(
      "aria-pressed",
      String(state.tab === "analytics"),
    );
    el('[data-action="play"]').ariaLabel = state.playing ? "Pause" : "Play";
    el("output").textContent =
      `${String(state.cursor).padStart(2, "0")}/${String(state.length).padStart(2, "0")}`;
    speed.value = String(state.speedIndex);
    updateBreadcrumb();
  }

  function stopAndPaint() {
    pendingTurn = null;
    animation++;
    renderer.setState(renderer.getState());
    paint();
  }

  let pendingTurn: {index:number; move:D.Move} | null = null;
  async function run() {
    const token = ++animation;
    while (
      state.playing &&
      state.cursor < moves.length &&
      token === animation
    ) {
      const version = state.editVersion,
        next = state.cursor + 1;
      direction = 1;
      pendingTurn = {index:state.cursor, move:moves[state.cursor]!};
      const done = await renderer.animateTurn(
        puzzle.applyMoves(start, moves.slice(0, state.cursor)),
        moves[state.cursor]!,
        300 / D.PLAYBACK_SPEEDS[state.speedIndex]!,
      );
      if (token === animation) pendingTurn = null;
      if (!done || token !== animation) return;
      state = D.completeStep(state, version, next);
      paint();
    }
  }

  function sizeNameInput(input: HTMLInputElement) {
    const label = input.value || input.placeholder || "New sequence";
    input.style.width = `${Math.max(4, label.length + 1)}ch`;
  }

  function showTabs(forceRebuild = false) {
    const bar = el(".sequence-tabs");
    const activeInput =
      document.activeElement instanceof HTMLInputElement &&
      document.activeElement.classList.contains("tab-name-input") &&
      bar.contains(document.activeElement)
        ? document.activeElement
        : null;
    if (!forceRebuild && activeInput && !libraryOpen) {
      const renderedIds = [
        ...bar.querySelectorAll<HTMLElement>(".seq-tab[data-tab-id]"),
      ].map((w) => w.dataset.tabId);
      const renderedActiveId =
        bar.querySelector<HTMLElement>(".seq-tab.is-active")?.dataset.tabId ??
        null;
      if (
        renderedActiveId === active &&
        renderedIds.length === tabs.length &&
        renderedIds.every((id, i) => id === tabs[i]!.entry.id)
      ) {
        // Keep the focused name input mounted so mobile keyboards and composition stay undisturbed.
        tabs.forEach((t, i) => {
          if (t.entry.id === active) return;
          const wrap = bar.children[i] as HTMLElement | undefined;
          const title = t.entry.name || "New sequence";
          const btn = wrap?.querySelector<HTMLButtonElement>(".seq-tab-btn");
          if (btn && btn.textContent !== title) btn.textContent = title;
          const closeBtn =
            wrap?.querySelector<HTMLButtonElement>(".seq-tab-close");
          if (closeBtn) closeBtn.ariaLabel = `Close ${title}`;
        });
        return;
      }
    }
    const wasNaming = activeInput !== null;
    const selStart = activeInput?.selectionStart ?? null;
    const selEnd = activeInput?.selectionEnd ?? null;
    bar.replaceChildren();
    for (const t of tabs) {
      const isCurrent = t.entry.id === active && !libraryOpen;
      const tabTitle = t.entry.name || "New sequence";
      const wrap = document.createElement("div");
      wrap.className = isCurrent ? "seq-tab is-active" : "seq-tab";
      wrap.dataset.tabId = t.entry.id;
      if (isCurrent) {
        const span = document.createElement("span");
        span.className = "seq-tab-label";
        span.role = "tab";
        span.setAttribute("aria-selected", "true");
        span.setAttribute("aria-label", tabTitle);
        const input = document.createElement("input");
        input.className = "tab-name-input";
        input.ariaLabel = "Sequence name";
        input.dataset.testid = "sequence-name";
        input.placeholder = "New sequence";
        input.value = t.entry.name ?? "";
        sizeNameInput(input);
        input.oninput = () => {
          t.entry.name = input.value.trim() || null;
          const nextTitle = t.entry.name || "New sequence";
          span.setAttribute("aria-label", nextTitle);
          close.ariaLabel = `Close ${nextTitle}`;
          sizeNameInput(input);
          persist();
        };
        input.onblur = () => {
          const normalized = t.entry.name ?? "";
          if (input.value !== normalized) {
            input.value = normalized;
            sizeNameInput(input);
          }
        };
        span.append(input);
        wrap.append(span);
      } else {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "seq-tab-btn";
        b.role = "tab";
        b.textContent = tabTitle;
        b.setAttribute("aria-selected", "false");
        b.onclick = () => {
          active = t.entry.id;
          libraryOpen = false;
          load();
        };
        wrap.append(b);
      }
      const close = document.createElement("button");
      close.type = "button";
      close.className = "seq-tab-close";
      close.textContent = "×";
      close.ariaLabel = `Close ${tabTitle}`;
      close.onclick = () => {
        tabs = tabs.filter((x) => x !== t);
        if (active === t.entry.id) active = tabs[0]?.entry.id ?? "";
        if (!tabs.length) libraryOpen = true;
        load();
      };
      wrap.append(close);
      bar.append(wrap);
    }
    if (libraryOpen) {
      const libWrap = document.createElement("div");
      libWrap.className = "seq-tab is-active";
      const libBtn = document.createElement("button");
      libBtn.type = "button";
      libBtn.className = "seq-tab-btn";
      libBtn.role = "tab";
      libBtn.textContent = "library";
      libBtn.setAttribute("aria-selected", "true");
      libWrap.append(libBtn);
      if (tabs.length > 0) {
        const libClose = document.createElement("button");
        libClose.type = "button";
        libClose.className = "seq-tab-close";
        libClose.textContent = "×";
        libClose.ariaLabel = "Close library";
        libClose.onclick = () => {
          libraryOpen = false;
          load();
        };
        libWrap.append(libClose);
      }
      bar.append(libWrap);
    }
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "tab-plus";
    plus.textContent = "+";
    plus.role = "tab";
    plus.ariaLabel = "Open library";
    plus.setAttribute("aria-selected", "false");
    plus.onclick = async () => {
      await saving;
      libraryOpen = true;
      state = D.pause(state);
      stopAndPaint();
      showTabs(true);
      renderLibrary();
      el(".composer").hidden = true;
      el(".library").hidden = false;
      recover();
      updateBreadcrumb();
    };
    bar.append(plus);
    if (wasNaming) {
      const input = bar.querySelector<HTMLInputElement>(".tab-name-input");
      if (input) {
        input.focus();
        if (selStart !== null && selEnd !== null)
          input.setSelectionRange(selStart, selEnd);
      }
    }
  }

  function load() {
    const tab = current();
    if (!tab) libraryOpen = true;
    el(".composer").hidden = libraryOpen;
    el(".library").hidden = !libraryOpen;
    editor.value = tab?.text ?? "";
    if (shownId && tabs.some((t) => t.entry.id === shownId)) positions.set(shownId, position());
    pruneOpen();
    const saved = tab ? positions.get(tab.entry.id) : undefined;
    shownId = tab?.entry.id ?? "";
    inverse = saved?.inverse ?? false;
    mirror = saved?.mirror ?? null;
    simplify = (saved?.simplify as D.SimplifyMode | null | undefined) ?? null;
    popup.hidden = true;
    dismissed = false;
    showTabs(true);
    if (libraryOpen) renderLibrary();
    compile();
    if (state.valid) {
      if (state.simplified !== (simplify !== null)) state = D.setSimplified(state, simplify !== null, moves.length);
      // the sequence may have changed while away: the cursor stays inside what is left of it
      state = D.scrub(state, clampCursor(saved?.cursor ?? 0, moves.length));
      paint();
    }
    recover();
    updateBreadcrumb();
  }

  function renderLibrary() {
    const well = el(".list-well");
    well.innerHTML =
      '<div class="library-head table-head" role="row"><span role="columnheader">name</span><span role="columnheader">notation</span></div>';
    const rejected = local.outbox
      .filter((o) => o.status === "rejected" && o.operation.kind === "put")
      .map((o) => (o.operation.kind === "put" ? o.operation.entry : null))
      .filter((e): e is Entry => !!e && e.puzzle === workspaceKey);
    const rows = [
      ...library,
      ...rejected.filter((e) => !library.some((l) => l.id === e.id)),
    ];
    if (!rows.some((e) => e.id === selectedLibraryId))
      selectedLibraryId =
        rows.find((e) => e.id === active)?.id ?? rows[0]?.id ?? null;

    function selectRow(id: string) {
      selectedLibraryId = id;
      well.querySelectorAll<HTMLElement>(".library-row").forEach((row) => {
        const isSel = row.dataset.entryId === id;
        row.classList.toggle("is-selected", isSel);
        row.setAttribute("aria-selected", String(isSel));
      });
    }

    const nameCounts = new Map<string, number>();
    for (const entry of library) {
      const name = entry.name?.trim();
      if (name) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    }

    for (const e of rows) {
      const duplicate = !!e.name?.trim() && (nameCounts.get(e.name.trim()) ?? 0) > 1;
      const row = document.createElement("div");
      row.className = "library-row table-row";
      row.dataset.entryId = e.id;
      row.classList.toggle("is-selected", e.id === selectedLibraryId);
      row.setAttribute("aria-selected", String(e.id === selectedLibraryId));
      row.role = "row";
      row.tabIndex = 0;
      const result = D.compileLibrary(sources(e), e.id, { catalog });
      const pending = local.outbox
        .filter(
          (o) => o.operation.kind === "put" && o.operation.entry.id === e.id,
        )
        .at(-1);
      const statusText = pending
        ? `${pending.status}${pending.receipt?.status === "rejected" ? `: ${pending.receipt.reason}` : ""}${pending.error ? `: ${pending.error}` : ""}`
        : "";
      row.innerHTML = `<span role="cell" class="row-name"><span class="row-name-text">${esc(e.name ?? "New sequence")}</span></span><span role="cell" class="notation">${esc(entryText(e))}</span><span class="row-meta"><span class="row-status">${esc(statusText)}</span><span class="row-error" role="cell">${result.ok ? "" : `■ ${esc(result.errors[0]!.message)}`}</span></span>`;
      const open = () => {
        selectRow(e.id);
        if (!tabs.some((t) => t.entry.id === e.id))
          tabs.push({ entry: structuredClone(e), text: entryText(e) });
        active = e.id;
        libraryOpen = false;
        load();
      };
      row.onclick = open;
      row.onfocus = () => selectRow(e.id);
      row.onkeydown = (event) => {
        if (event.target !== row) return;
        if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const index = rows.findIndex((entry) => entry.id === e.id);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? rows.length - 1
                : Math.max(
                    0,
                    Math.min(
                      rows.length - 1,
                      index + (event.key === "ArrowDown" ? 1 : -1),
                    ),
                  );
          const id = rows[next]!.id;
          selectRow(id);
          [...well.querySelectorAll<HTMLElement>(".library-row")]
            .find((r) => r.dataset.entryId === id)
            ?.focus();
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      };
      const del = document.createElement("button");
      del.type = "button";
      del.className = "row-remove";
      del.textContent = "×";
      del.ariaLabel = `delete ${e.name ?? "New sequence"}`;
      del.onclick = (event) => {
        event.stopPropagation();
        void deleteSequence(e).catch((err) => {
          const dependents = library.filter(x => x.bindings.some(b => b.kind === 'saved' && b.targetId === e.id));
          banner.error(dependents.length ? `cannot delete "${e.name ?? 'sequence'}": used by ${dependents.map(x=>x.name).join(', ')}` : String(err));
        });
      };
      const actions = document.createElement("span");
      actions.className = "row-actions";
      if (duplicate) actions.insertAdjacentHTML("beforeend", DUPLICATE_ICON);
      actions.append(del);
      row.append(actions);
      if (pending) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = "retry";
        retry.onclick = (event) => {
          event.stopPropagation();
          void (
            pending.status === "rejected"
              ? storage.retryRejected(pending.operation.id)
              : storage.sync()
          )
            .then(() => refresh())
            .catch(fail);
        };
        row.querySelector(".row-status")!.append(retry);
      }
      well.append(row);
    }
  }

  async function deleteSequence(e: Entry) {
    await storage.deleteEntry(e.id,e.puzzle);
    tabs = tabs.filter(t=>t.entry.id!==e.id);
    if (active === e.id) {
      active = tabs[0]?.entry.id??'';
      if (!tabs.length) libraryOpen = true;
      load();
    } else { showTabs(true); recover(); }
    banner.undo(`sequence "${e.name??'New sequence'}" deleted`,()=>{void storage.saveEntry(e).then(()=>refresh()).catch(fail);});
    await refresh(true);
  }

  async function refresh(preserveEditor = false) {
    if (disposed) return;
    const next = await storage.read();
    const nextLibrary = scoped(projection(next).library);
    if (disposed) return;
    const changed = JSON.stringify(nextLibrary) !== JSON.stringify(library);
    const previous = new Map(local.records.map(r => [r.id, r]));
    const changedRecords = next.records.filter(r => r.operationId !== previous.get(r.id)?.operationId);
    const reset = next.resetEpoch !== local.resetEpoch;
    const visible = new Set(nextLibrary.map(e => e.id));
    const removed = new Set(changedRecords.filter(r => r.deleted).map(r => r.id));
    if (reset) {
      for (const row of previous.values()) {
        if (!row.deleted && !visible.has(row.id) && next.draft?.entry.id !== row.id) removed.add(row.id);
      }
    }
    const savedWorkspace = getWorkspace(workspace.id);
    const colorsChanged = savedWorkspace && JSON.stringify(savedWorkspace.stickerColors) !== JSON.stringify(workspace.stickerColors);
    const workspaceChanged = savedWorkspace && (
      colorsChanged || savedWorkspace.name !== workspace.name || savedWorkspace.background !== workspace.background ||
      savedWorkspace.defaultView !== workspace.defaultView || JSON.stringify(savedWorkspace.primitives) !== JSON.stringify(workspace.primitives)
    );
    if (workspaceChanged) {
      Object.assign(workspace, savedWorkspace);
      if (colorsChanged) {
        workspace.stickerColors = savedWorkspace.stickerColors;
        renderer.setStickerColors(workspace.stickerColors);
        selectSticker(selected);
      }
      catalog = D.buildCatalog(puzzle, workspace.primitives);
      el('.cube-well').style.background = el('.flat-well').style.background = workspace.background;
    }
    // labels edited on another device (or tab), or moved in from localStorage, replace the shown ones
    if (savedWorkspace && (labelsFromRecord || savedWorkspace.stickerLabels) && JSON.stringify(savedWorkspace.stickerLabels) !== JSON.stringify(labelRecord())) {
      labelsFromRecord = true;
      labels.clear();
      for (const [id, text] of Object.entries(savedWorkspace.stickerLabels ?? {})) labels.set(id, text);
      workspace.stickerLabels = savedWorkspace.stickerLabels;
      renderer.setStickerLabels(labels);
      selectSticker(selected);
    }
    const outboxChanged =
      JSON.stringify(next.outbox) !== JSON.stringify(local.outbox);
    local = next;
    library = nextLibrary;
    if (changed || workspaceChanged || removed.size) {
      tabs = tabs.filter(t => !removed.has(t.entry.id) || visible.has(t.entry.id));
      pruneOpen();
      if (!tabs.some((t) => t.entry.id === active))
        active = tabs[0]?.entry.id ?? "";
      if (!tabs.length) {
        libraryOpen = true;
        el(".composer").hidden = true;
        el(".library").hidden = false;
      }
      let activeReplacedRemotely = false;
      for (const t of tabs) {
        const incoming = library.find((e) => e.id === t.entry.id);
        if (
          incoming &&
          !next.outbox.some(
            (o) =>
              o.operation.kind === "put" &&
              o.operation.entry.id === incoming.id,
          ) &&
          changedRecords.some(
            (r) => r.id === incoming.id && (reset || r.deviceId !== next.deviceId),
          )
        ) {
          t.entry = structuredClone(incoming);
          t.text = entryText(incoming);
          if (t.entry.id === active) activeReplacedRemotely = true;
        }
      }
      if (!libraryOpen) {
        const cur = current();
        if (cur && activeReplacedRemotely) editor.value = cur.text;
        if (!preserveEditor || activeReplacedRemotely) compile();
      }
      showTabs(activeReplacedRemotely);
      recover();
      updateBreadcrumb();
    }
    if (libraryOpen && (changed || outboxChanged || workspaceChanged)) renderLibrary();
  }

  function completions() {
    const before = editor.value.slice(0, editor.selectionStart);
    const match = /\$([\p{L}\p{Nd}_-]*)$/u.exec(before);
    if (!match) {
      dismissed = false;
      popup.hidden = true;
      return;
    }
    const start = editor.selectionStart - match[0].length;
    if (dismissed && sameDismissedToken(start, match[0], dismissedStart, dismissedToken)) { popup.hidden = true; return; }
    dismissed = false;
    popupStart = start;
    popupQuery = match[1]!;
    const choices = completionEntries(library, popupQuery);
    popupChoices = choices;
    popupIndex = Math.min(popupIndex, choices.length);
    popupList.innerHTML = "";
    choices.forEach((entry, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.role = "option";
      b.setAttribute("aria-selected", String(i === popupIndex));
      b.ariaLabel = entry.name ?? "";
      b.innerHTML = `<span class="completion-name">$${esc(entry.name ?? "")}</span><span class="completion-body">${esc(entry.expression)}</span>`;
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => acceptChoice(entry);
      popupList.append(b);
    });
    const localBtn = document.createElement("button");
    localBtn.type = "button";
    localBtn.role = "option";
    localBtn.setAttribute("aria-selected", String(choices.length === popupIndex));
    localBtn.textContent = `local $${popupQuery || "name"} = `;
    localBtn.onmousedown = (e) => e.preventDefault();
    localBtn.onclick = () => acceptChoice(undefined);
    popupList.append(localBtn);

    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 27;
    const charWidth = (parseFloat(getComputedStyle(editor).fontSize) || 13) * 0.6;
    const lines = before.split("\n");
    popup.style.top = `${6 + lines.length * lineHeight - editor.scrollTop}px`;
    popup.style.left = `${Math.min(10 + (lines.at(-1)!.length - match[0].length) * charWidth, Math.max(8, editor.clientWidth - 260))}px`;
    popup.hidden = false;
  }

  function accept(index: number) {
    acceptChoice(popupChoices[index]);
  }

  function acceptChoice(e: Entry | undefined) {
    const tab = current();
    if (!tab) return;
    const end = editor.selectionStart;
    const alias = e ? referenceAlias(e.name ?? "name") : popupQuery || "name";
    if (e) {
      tab.entry.bindings = tab.entry.bindings.filter((b) => b.name !== alias);
      tab.entry.bindings.push({
        kind: "saved",
        name: alias,
        targetId: e.id,
      });
      editor.setRangeText(`$${alias}`, popupStart, end, "end");
    } else {
      const rest =
        editor.value.slice(0, popupStart) +
        `$${alias}` +
        editor.value.slice(end);
      editor.value = `$${alias} = \n${rest}`;
      editor.setSelectionRange(alias.length + 4, alias.length + 4);
    }
    tab.text = editor.value;
    popup.hidden = true;
    dismissed = true;
    dismissedStart = popupStart;
    dismissedToken = editor.value.slice(popupStart, editor.selectionStart);
    compile();
    persist();
    editor.focus();
  }

  editor.oninput = () => {
    const tab = current();
    if (!tab) return;
    popupIndex = -1;
    inverse = false;
    tab.text = editor.value;
    compile();
    persist();
    completions();
  };
  editor.onkeydown = (e) => {
    if (popup.hidden) return;
    const count = completionEntries(library, popupQuery).length + 1;
    if (["Tab", "ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      popupIndex =
        (popupIndex < 0 ? (e.key === "ArrowUp" ? count - 1 : 0) : (popupIndex + (e.key === "ArrowUp" ? -1 : 1) + count) % count);
      completions();
    }
    if (e.key === "Enter" && popupIndex >= 0) {
      e.preventDefault();
      accept(popupIndex);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      dismissed = true;
      dismissedStart = popupStart;
      dismissedToken = editor.value.slice(popupStart, editor.selectionStart);
      popup.hidden = true;
    }
  };
  editor.onblur = (e) => { if (!popup.contains(e.relatedTarget as Node | null)) popup.hidden = true; };
  popup.addEventListener("focusout", (e) => {
    if (e.relatedTarget !== editor && !popup.contains(e.relatedTarget as Node | null)) popup.hidden = true;
  });
  editor.onclick = () => { popup.hidden = true; };
  editor.addEventListener("keydown", (e) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) popup.hidden = true; });
  editor.onscroll = () => {
    el(".highlight").scrollTop = editor.scrollTop;
    highlight();
  };

  root.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach(
    (b) =>
      (b.onclick = () => {
        switch (b.dataset.action) {
          case "new":
            tabs.push(fresh(workspaceKey));
            active = tabs.at(-1)!.entry.id;
            libraryOpen = false;
            load();
            persist();
            return;
          case "reset":
            state = D.reset(state);
            break;
          case "previous":
            state = D.stepPrev(state);
            break;
          case "next":
            state = D.stepNext(state);
            break;
          case "end":
            state = D.scrub(state, state.length);
            break;
          case "analytics":
            state = D.switchTab(state, state.tab === "analytics" ? "playback" : "analytics");
            break;
          case "play":
            state = D.togglePlay(state);
            stopAndPaint();
            if (state.playing) void run();
            return;
        }
        stopAndPaint();
      }),
  );
  function setSimplify(mode: D.SimplifyMode | null) {
    if (simplify === mode) return;
    simplify = mode;
    if (state.valid) {
      chooseMoves();
      state = D.setSimplified(state, mode !== null, moves.length);
    }
  }

  const sequenceActions = bindSequenceActions(el(".actions"), puzzle, {
    invert() {
      inverse = !inverse;
      compile();
    },
    mirror(plane) {
      mirror = plane;
      compile();
    },
    simplify(mode) {
      setSimplify(mode);
      stopAndPaint();
    },
  }, workspace.defaultView);
  disposers.push(sequenceActions.dispose, sequenceCopy.dispose);

  speed.onchange = () => {
    const playing = state.playing;
    state = D.setSpeed(state, Number(speed.value));
    stopAndPaint();
    if (playing) void run();
  };

  listenWindow("focus", () => void refresh().catch(fail));
  const poll = setInterval(() => void refresh().catch(fail), 1500);
  const agentActions: import('../agent/bridge.ts').AgentActions = {
    execute(a, entry) {
      if (a.op === 'write_sequence') {
        const before = structuredClone(tabs), oldActive = active, oldLibrary = libraryOpen;
        let tab = tabs.find(t => t.entry.id === entry!.id);
        if (!tab) { tab = {entry: structuredClone(entry!), text: entryText(entry!)}; tabs.push(tab); }
        tab.entry = structuredClone(entry!); tab.text = entryText(entry!);
        active = tab.entry.id; libraryOpen = false; load();
        const saved = serialize(tab);
        recover();
        // Dispatch in the same section as the revision check; storage completes asynchronously.
        const pending = saving.then(async () => {
          if (saved.name?.trim()) await storage.saveEntry(saved);
          else await storage.saveDraft(saved);
          await refresh();
        });
        saving = pending.catch(fail);
        return pending.catch(async e => { tabs = before; active = oldActive; libraryOpen = oldLibrary; load(); throw e; });
      }
      if (a.op === 'open_sequence') {
        if (!tabs.some(t => t.entry.id === entry!.id)) tabs.push({entry: structuredClone(entry!), text: entryText(entry!)});
        active = entry!.id; libraryOpen = false; load(); return;
      }
      if (a.op === 'delete_sequence') return deleteSequence(entry!);
      if (a.op === 'playback') {
        const action = a.action;
        if (action.kind === 'seek' || action.kind === 'step') state = D.scrub(state, action.kind === 'seek' ? action.step : Math.max(0,Math.min(state.length,state.cursor+action.count)));
        else if (action.kind === 'pause') state = D.pause(state);
        else if (!state.playing) state = D.togglePlay(state);
        stopAndPaint(); if (state.playing) void run(); return;
      }
      if (a.op === 'update_settings') {
        const patch = a.patch;
        let committed: Promise<void> | undefined;
        if (patch.workspace) {
          const ws = patch.workspace;
          const next = patchWorkspace(workspace,ws);
          committed = putWorkspace(next); Object.assign(workspace,next);
          catalog = D.buildCatalog(puzzle,workspace.primitives);
          el('.cube-well').style.background = el('.flat-well').style.background = workspace.background;
          compile(); updateBreadcrumb();
        }
        const ed = patch.editor;
        let recompile = false;
        if (ed?.inverse !== undefined && inverse !== ed.inverse) { inverse = ed.inverse; recompile = true; }
        if (ed?.mirror !== undefined && mirror !== ed.mirror) { mirror = ed.mirror; recompile = true; }
        if (recompile) compile();
        if (ed?.simplify !== undefined) setSimplify(ed.simplify);
        if (ed?.analytics !== undefined) state = D.switchTab(state,ed.analytics?'analytics':'playback');
        if (ed?.speed !== undefined) state = D.setSpeed(state,(D.PLAYBACK_SPEEDS as readonly number[]).indexOf(ed.speed));
        if (patch.view?.selection) { renderer.setSelectedSticker(patch.view.selection.sticker); selectSticker(patch.view.selection.sticker); }
        stopAndPaint(); recover();
        return committed;
      }
    }
  };
  disposers.push(registerAgentView(workspace.id, () => ({
    actions: agentActions, workspace, local, entry: current()?.entry, expression: current()?.text ?? "",
    camera: renderer.getCameraSnapshot(), position: renderer.getState(), selected, labels, displayedRevision, valid: state.valid,
    diagnostics: error ? [error] : [],
    playback: {step: state.cursor, length: state.length, direction,
      playing: state.playing, pending_turn: pendingTurn},
    editor: {inverse, simplify, mirror, analytics: state.tab === "analytics", speed: D.PLAYBACK_SPEEDS[state.speedIndex]!},
  })));
  const sessionSpeed = validSpeedIndex(session?.speedIndex ?? -1);
  if (sessionSpeed !== null) state = D.setSpeed(state, sessionSpeed);
  if (session?.analytics) state = D.switchTab(state, "analytics");
  load();
  void refresh().catch(fail);
  // only a committed (visible) mount publishes its state; a superseded staged mount never does
  let committed = false;
  const saveSession = () => {
    if (disposed) return;
    if (shownId && tabs.some((t) => t.entry.id === shownId)) positions.set(shownId, position());
    pruneOpen();
    rememberSession(workspace.id, {
      positions, analytics: state.tab === "analytics", speedIndex: state.speedIndex, selected,
      camera: { snapshot: renderer.getCameraSnapshot(), view: cameraView },
    });
  };
  const dispose = () => {
    if (committed) saveSession();
    clearLiveSaver(workspace.id, saveSession);
    disposed = true;
    clearInterval(poll);
    animation++;
    disposers.forEach((d) => d());
    flatView?.dispose();
    renderer.dispose();
    root.replaceChildren();
  };  return Object.assign(dispose, { commit() { committed = true; setLiveSaver(workspace.id, saveSession); } });
}
