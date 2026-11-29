import furlCubeSvg from "../assets/furl-cube.svg?raw";
import furlWordmarkSvg from "../assets/furl-wordmark.svg?raw";
import homeIconSvg from "../assets/home-icon.svg?raw";
import * as D from "../domain/index.ts";

/** Cassette transport icons: one 16x16 box, solid fills, so every glyph shares the same weight and optical size. */
const icon = (shapes: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">${shapes}</svg>`;
const TRANSPORT_ICONS = {
  reset: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M14 3v10L5.5 8z"/>'),
  previous: icon('<path d="M11 3v10L2 8z"/><rect x="11.5" y="3" width="2.5" height="10"/>'),
  play: icon('<path d="M4 2.5v11L13.5 8z"/>'),
  pause: icon('<rect x="3" y="3" width="3.5" height="10"/><rect x="9.5" y="3" width="3.5" height="10"/>'),
  next: icon('<rect x="2" y="3" width="2.5" height="10"/><path d="M5 3v10l9-5z"/>'),
};
import {
  CubeRenderer,
  parseSticker,
  STICKER_COLORS,
  type CameraStep,
  type StickerId,
} from "../renderer/index.ts";
import { StorageClient, type Entry } from "../storage/index.ts";
import {
  completionEntries,
  entrySource,
  entryText,
  escapeHtml as esc,
  findLibraryEntryByAlias,
  greekLabel,
  referenceAlias,
} from "./helpers.ts";

type Tab = { entry: Entry; text: string };

const fresh = (): Tab => ({
  entry: {
    version: 1,
    id: crypto.randomUUID(),
    puzzle: "3x3x3",
    notation: 1,
    name: null,
    expression: "",
    bindings: [],
  },
  text: "",
});

const faceHex = (face: string) =>
  `#${(STICKER_COLORS[face] ?? 0xcccccc).toString(16).padStart(6, "0")}`;

export async function mountWorkspace(
  root: HTMLElement,
  storage: StorageClient,
) {
  let local = await storage.read(),
    library = (await storage.view()).library;
  let tabs: Tab[] = [],
    active = "",
    libraryOpen = true;
  let selectedLibraryId: string | null = null;
  try {
    const saved = JSON.parse(localStorage.getItem("furl.tabs.v1") ?? "null");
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
  if (local.draft) {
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
    expanded: D.Move[] = [],
    moves: D.Move[] = [],
    inverse = false,
    error: D.SequenceError | undefined;
  let selected: StickerId | null = null,
    labels = new Map<StickerId, string>(),
    popupChoices: Entry[] = [],
    popupIndex = 0,
    popupStart = -1,
    popupQuery = "",
    dismissed = false;
  let saving = Promise.resolve(),
    animation = 0;

  root.innerHTML = `<div class="shell">
    <div class="site-band"><strong>Welcome to furl!</strong><span class="sep">|</span>v0.1<span class="hide-mobile"><span class="sep">|</span>best viewed in any browser</span></div>
    <div class="page">
      <header class="banner">
        <div class="wordmark-wrap">
          <div class="brand">
            <span class="brand-cube" role="img" aria-label="furl cube">${furlCubeSvg}</span>
            <span class="brand-text" role="img" aria-label="furl">${furlWordmarkSvg}</span>
          </div>
          <p class="tagline">twisty puzzle algorithms, tried on screen before your hands</p>
        </div>
      </header>
      <div class="stickers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <nav class="nav-bar" aria-label="Main navigation">
        <a href="#" class="nav-item" aria-current="page"><span class="nav-icon" aria-hidden="true">${homeIconSvg}</span><span>home</span></a>
      </nav>
      <div class="breadcrumb" aria-label="Breadcrumb">
        <span>you are here:</span>
        <span class="breadcrumb-link">furl</span>
        <span>»</span>
        <span class="breadcrumb-link is-puzzle">3×3×3</span>
        <span>»</span>
        <span class="breadcrumb-current">composer</span>
      </div>
      <main>
        <section class="box sequences" aria-label="sequences">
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
              <div class="actions">
                <button type="button" data-action="invert">invert</button>
                <button type="button" data-action="simplify" aria-pressed="false">simplify</button>
              </div>
              <div class="turns" aria-label="Expanded turns" data-testid="expanded-turns"></div>
              <div class="simplified turns" aria-label="Simplified turns" data-testid="simplified-turns" hidden></div>
            </div>
            <div class="library" hidden>
              <div class="list-well" role="table" aria-label="Sequence library"></div>
              <button type="button" class="primary" data-action="new">new sequence</button>
              <p class="library-message" role="status"></p>
            </div>
            <p class="storage-error" role="status" hidden></p>
          </div>
        </section>
        <section class="box cube" aria-label="cube view">
          <h2>cube view</h2>
          <div class="box-body">
            <div class="cube-well" data-testid="cube-well" aria-label="Interactive cube">
              <div class="dpad" role="group" aria-label="Rotate view">
                <button type="button" class="dpad-up" data-step="up" aria-label="Rotate view up">▲</button>
                <button type="button" class="dpad-left" data-step="left" aria-label="Rotate view left">◄</button>
                <button type="button" class="dpad-right" data-step="right" aria-label="Rotate view right">►</button>
                <button type="button" class="dpad-down" data-step="down" aria-label="Rotate view down">▼</button>
              </div>
            </div>
            <div class="controls">
              <button type="button" class="icon" data-action="reset" aria-label="Reset to start">${TRANSPORT_ICONS.reset}</button>
              <button type="button" class="icon" data-action="previous" aria-label="Previous turn">${TRANSPORT_ICONS.previous}</button>
              <button type="button" class="icon" data-action="play" aria-label="Play">${TRANSPORT_ICONS.play}</button>
              <button type="button" class="icon" data-action="next" aria-label="Next turn">${TRANSPORT_ICONS.next}</button>
              <output aria-label="Playback step" data-testid="step-counter">00/00</output>
              <div class="speed-control">
                <button type="button" class="speed-btn" aria-label="Playback speed" aria-haspopup="listbox" aria-expanded="false"><span class="speed-val">1×</span><span aria-hidden="true">▾</span></button>
                <div class="speed-menu" role="listbox" aria-label="Playback speed options" hidden>
                  <div class="speed-menu-list">${D.PLAYBACK_SPEEDS.map((s, i) => `<button type="button" role="option" data-speed-index="${i}" aria-selected="${i === state.speedIndex}">${s}×</button>`).join("")}</div>
                </div>
              </div>
              <span class="spacer"></span>
              <span class="sticker-swatch" data-testid="piece-swatches" role="img" aria-label="No sticker selected"></span>
              <input id="piece-label" aria-label="Sticker label" autocomplete="off" disabled />
              <button type="button" class="analytics-toggle" data-action="analytics" aria-pressed="false">analytics</button>
            </div>
          </div>
        </section>
      </main>
      <footer class="page-footer">
        <div class="badges" aria-hidden="true">
          <div class="badge badge-furl"><span class="badge-top">furl</span><span class="badge-sub">3×3×3 ready</span></div>
          <div class="badge badge-any"><span class="badge-top">any</span><span class="badge-sub">BROWSER OK</span></div>
          <div class="badge badge-free"><span class="badge-top">free</span><span class="badge-sub">NO ADS, EVER</span></div>
        </div>
      </footer>
    </div>
    <div class="site-band site-band-bottom"><strong>furl v0.1</strong><span class="sep">|</span>powered by Bend &amp; Three.js<span class="sep">|</span>no ads, ever</div>
  </div>`;

  const el = <T extends HTMLElement = HTMLElement>(s: string) =>
    root.querySelector<T>(s)!;
  const editor = el<HTMLTextAreaElement>("textarea"),
    popup = el(".completion"),
    popupList = el(".completion-list"),
    speedBtn = el<HTMLButtonElement>(".speed-btn"),
    speedMenu = el(".speed-menu");
  const current = (): Tab | undefined => tabs.find((t) => t.entry.id === active);

  function updateBreadcrumb() {
    el(".breadcrumb-current").textContent = libraryOpen
      ? "library"
      : state.tab === "analytics"
        ? "analytics"
        : "composer";
  }

  function selectSticker(id: StickerId | null) {
    selected = id;
    renderer.setSelectedSticker(id);
    const input = el<HTMLInputElement>("#piece-label");
    const swatch = el(".sticker-swatch");
    input.disabled = !id;
    input.value = id ? (labels.get(id) ?? "") : "";
    const parsed = id ? parseSticker(id) : null;
    if (id && parsed) {
      const info = D.PIECE_BY_ID.get(parsed.piece)!;
      swatch.dataset.pieceId = parsed.piece;
      swatch.dataset.stickerId = id;
      swatch.style.background = faceHex(parsed.face);
      swatch.setAttribute("aria-label", `${parsed.face} sticker of ${info.faces}`);
    } else {
      delete swatch.dataset.pieceId;
      delete swatch.dataset.stickerId;
      swatch.style.background = "";
      swatch.setAttribute("aria-label", "No sticker selected");
    }
  }

  const renderer = new CubeRenderer({
    container: el(".cube-well"),
    onSelectSticker: selectSticker,
  });
  void document.fonts?.ready.then(() => renderer.refreshPatches());

  el<HTMLInputElement>("#piece-label").oninput = (e) => {
    const input = e.target as HTMLInputElement;
    input.value = greekLabel(input.value);
    if (selected) {
      if (input.value) labels.set(selected, input.value);
      else labels.delete(selected);
      renderer.setStickerLabels(labels);
    }
  };

  root.querySelectorAll<HTMLElement>("[data-step]").forEach(
    (b) => (b.onclick = () => renderer.stepCamera(b.dataset.step as CameraStep)),
  );

  function fail(e: unknown) {
    const p = el(".storage-error");
    p.hidden = false;
    p.textContent = String(e);
  }

  function recover() {
    try {
      localStorage.setItem(
        "furl.tabs.v1",
        JSON.stringify({ tabs, active, libraryOpen }),
      );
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

  function persist() {
    recover();
    const tab = current();
    if (!tab) return;
    const entry = serialize(tab);
    saving = saving
      .then(async () => {
        await storage.saveDraft(entry);
        if (entry.name?.trim()) await storage.saveEntry(entry);
        await refresh(false);
      })
      .catch(fail);
  }

  function sources(entry: Entry) {
    return [
      ...library.filter((e) => e.id !== entry.id).map(entrySource),
      entrySource(entry),
    ];
  }

  function compile() {
    animation++;
    renderer.setState(renderer.getState());
    const tab = current();
    if (!tab) {
      error = undefined;
      expanded = [];
      moves = [];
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
    );
    error = result.ok ? undefined : result.errors[0];
    if (result.ok) {
      expanded = inverse ? D.invertMoves(result.moves) : result.moves;
      moves = state.simplified ? D.simplifyMoves(expanded) : expanded;
      state = D.editValid(state, moves.length);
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
    for (const t of D.tokenizeForHighlight(text)) {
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
      out += `<span class="token-${kind}">${esc(text.slice(t.start, t.end))}</span>`;
      at = t.end;
    }
    const rendered = out + esc(text.slice(at));
    el(".highlight").innerHTML =
      error && !markedInvalid && text.length > 0
        ? `<span class="token-invalid">${esc(text)}</span>\n`
        : rendered + "\n";
    const diag = el(".diagnostic");
    diag.textContent = error ? `■ ${error.message}` : "";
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

  function strip(selector: string, list: readonly D.Move[], dim: boolean) {
    const container = el(selector);
    container.classList.toggle("muted", dim);
    container.replaceChildren();
    list.forEach((m, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = D.formatMove(m);
      b.ariaLabel = `Turn ${i + 1}: ${b.textContent}`;
      b.disabled = !state.valid;
      if (i + 1 === state.cursor) b.className = "active";
      else if (state.cursor > 0 && i + 1 > state.cursor) b.className = "upcoming";
      b.onclick = () => {
        state = D.scrub(state, i + 1);
        stopAndPaint();
      };
      container.append(b);
    });
  }

  function updateSpeedUI() {
    el(".speed-val").textContent = `${D.PLAYBACK_SPEEDS[state.speedIndex]}×`;
    speedMenu.querySelectorAll<HTMLButtonElement>("[data-speed-index]").forEach((opt) => {
      opt.setAttribute(
        "aria-selected",
        String(Number(opt.dataset.speedIndex) === state.speedIndex),
      );
    });
  }

  function paint() {
    renderer.setStale(!state.valid);
    if (state.valid) {
      // analytics shows the cumulative effect of the prefix up to the current step
      const shown = D.applyMoves(D.SOLVED_3X3, moves.slice(0, state.cursor));
      renderer.setState(shown);
      renderer.setPlaying(state.playing);
      renderer.setAnalytics(
        state.tab === "analytics" ? { analysis: D.analyzeEffect(shown) } : null,
      );
    }
    strip(".turns", expanded, state.simplified || !state.valid);
    el(".simplified").hidden = !state.simplified;
    if (state.simplified) strip(".simplified", moves, !state.valid);
    for (const a of ["invert", "simplify", "reset", "previous", "play", "next", "analytics"])
      el<HTMLButtonElement>(`[data-action="${a}"]`).disabled = !state.valid;
    el('[data-action="simplify"]').setAttribute(
      "aria-pressed",
      String(state.simplified),
    );
    el('[data-action="invert"]').setAttribute("aria-pressed", String(inverse));
    el('[data-action="play"]').innerHTML = state.playing ? TRANSPORT_ICONS.pause : TRANSPORT_ICONS.play;
    el('[data-action="analytics"]').setAttribute(
      "aria-pressed",
      String(state.tab === "analytics"),
    );
    el('[data-action="play"]').ariaLabel = state.playing ? "Pause" : "Play";
    el("output").textContent =
      `${String(state.cursor).padStart(2, "0")}/${String(state.length).padStart(2, "0")}`;
    updateSpeedUI();
    updateBreadcrumb();
  }

  function stopAndPaint() {
    animation++;
    renderer.setState(renderer.getState());
    paint();
  }

  async function run() {
    const token = ++animation;
    while (
      state.playing &&
      state.cursor < moves.length &&
      token === animation
    ) {
      const version = state.editVersion,
        next = state.cursor + 1;
      const done = await renderer.animateTurn(
        D.applyMoves(D.SOLVED_3X3, moves.slice(0, state.cursor)),
        moves[state.cursor]!,
        300 / D.PLAYBACK_SPEEDS[state.speedIndex]!,
      );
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
    inverse = false;
    popup.hidden = true;
    showTabs(true);
    if (libraryOpen) renderLibrary();
    compile();
    recover();
    updateBreadcrumb();
  }

  function renderLibrary() {
    const well = el(".list-well");
    well.innerHTML =
      '<div class="library-head" role="row"><span role="columnheader">name</span><span role="columnheader">notation</span></div>';
    const rejected = local.outbox
      .filter((o) => o.status === "rejected" && o.operation.kind === "put")
      .map((o) => (o.operation.kind === "put" ? o.operation.entry : null))
      .filter((e): e is Entry => !!e);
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

    for (const e of rows) {
      const row = document.createElement("div");
      row.className = "library-row";
      row.dataset.entryId = e.id;
      row.classList.toggle("is-selected", e.id === selectedLibraryId);
      row.setAttribute("aria-selected", String(e.id === selectedLibraryId));
      row.role = "row";
      row.tabIndex = 0;
      const result = D.compileLibrary(sources(e), e.id);
      const pending = local.outbox
        .filter(
          (o) => o.operation.kind === "put" && o.operation.entry.id === e.id,
        )
        .at(-1);
      const statusText = pending
        ? `${pending.status}${pending.receipt?.status === "rejected" ? `: ${pending.receipt.reason}` : ""}${pending.error ? `: ${pending.error}` : ""}`
        : "";
      row.innerHTML = `<span role="cell" class="row-name">${esc(e.name ?? "New sequence")}</span><span role="cell" class="notation">${esc(entryText(e))}</span><span class="row-meta"><span class="row-status">${esc(statusText)}</span><span class="row-error" role="cell">${result.ok ? "" : `■ ${esc(result.errors[0]!.message)}`}</span></span>`;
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
      del.className = "row-delete";
      del.textContent = "delete";
      del.ariaLabel = `Delete ${e.name ?? "sequence"}`;
      del.onclick = (event) => {
        event.stopPropagation();
        void storage
          .deleteEntry(e.id)
          .then(() => {
            tabs = tabs.filter((t) => t.entry.id !== e.id);
            active = tabs[0]?.entry.id ?? "";
            if (!tabs.length) libraryOpen = true;
            recover();
            return refresh(false);
          })
          .catch((err) => {
            const dependents = library.filter((x) =>
              x.bindings.some((b) => b.kind === "saved" && b.targetId === e.id),
            );
            el(".library-message").textContent = dependents.length
              ? `used by ${dependents.map((x) => x.name).join(", ")}`
              : String(err);
          });
      };
      row.append(del);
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
            .then(() => refresh(false))
            .catch(fail);
        };
        row.querySelector(".row-status")!.append(retry);
      }
      well.append(row);
    }
  }

  async function refresh(remote: boolean) {
    if (remote) await storage.sync();
    const next = await storage.read();
    const nextLibrary = (await storage.view()).library;
    const changed = JSON.stringify(nextLibrary) !== JSON.stringify(library);
    const changedRecords = next.records.filter(
      (r) =>
        r.revision >
        (local.records.find((old) => old.id === r.id)?.revision ?? 0),
    );
    const outboxChanged =
      JSON.stringify(next.outbox) !== JSON.stringify(local.outbox);
    local = next;
    library = nextLibrary;
    if (changed) {
      tabs = tabs.filter(
        (t) => !changedRecords.some((r) => r.id === t.entry.id && r.deleted),
      );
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
            (r) => r.id === incoming.id && r.deviceId !== next.deviceId,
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
        compile();
      }
      showTabs(activeReplacedRemotely);
      recover();
      updateBreadcrumb();
    }
    if (libraryOpen && (changed || outboxChanged)) renderLibrary();
  }

  function completions() {
    if (dismissed) {
      popup.hidden = true;
      return;
    }
    const before = editor.value.slice(0, editor.selectionStart);
    const match = /\$([\p{L}\p{Nd}_]*)$/u.exec(before);
    if (!match) {
      popup.hidden = true;
      return;
    }
    popupStart = editor.selectionStart - match[0].length;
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
    compile();
    persist();
    editor.focus();
  }

  editor.oninput = () => {
    const tab = current();
    if (!tab) return;
    dismissed = false;
    popupIndex = 0;
    inverse = false;
    tab.text = editor.value;
    compile();
    persist();
    completions();
  };
  editor.onkeyup = (e) => {
    if (!["Escape", "Enter", "Tab", "ArrowUp", "ArrowDown"].includes(e.key))
      completions();
  };
  editor.addEventListener("beforeinput", (e) => {
    if (!popup.hidden && e.inputType === "insertLineBreak") {
      e.preventDefault();
      accept(popupIndex);
    }
  });
  editor.onkeydown = (e) => {
    if (popup.hidden) return;
    const count = completionEntries(library, popupQuery).length + 1;
    if (["Tab", "ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      popupIndex =
        (popupIndex + (e.key === "ArrowUp" ? -1 : 1) + count) % count;
      completions();
    }
    if (e.key === "Enter") {
      e.preventDefault();
      accept(popupIndex);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      dismissed = true;
      popup.hidden = true;
    }
  };
  editor.onscroll = () => {
    el(".highlight").scrollTop = editor.scrollTop;
    highlight();
  };

  root.querySelectorAll<HTMLElement>("[data-action]").forEach(
    (b) =>
      (b.onclick = () => {
        switch (b.dataset.action) {
          case "new":
            tabs.push(fresh());
            active = tabs.at(-1)!.entry.id;
            libraryOpen = false;
            load();
            persist();
            return;
          case "invert":
            inverse = !inverse;
            compile();
            return;
          case "simplify":
            moves = state.simplified ? expanded : D.simplifyMoves(expanded);
            state = D.setSimplified(state, !state.simplified, moves.length);
            break;
          case "reset":
            state = D.reset(state);
            break;
          case "previous":
            state = D.stepPrev(state);
            break;
          case "next":
            state = D.stepNext(state);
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

  function closeSpeedMenu() {
    speedMenu.hidden = true;
    speedBtn.setAttribute("aria-expanded", "false");
  }

  speedBtn.onclick = (e) => {
    e.stopPropagation();
    const opening = speedMenu.hidden;
    speedMenu.hidden = !opening;
    speedBtn.setAttribute("aria-expanded", String(opening));
  };

  speedMenu.querySelectorAll<HTMLButtonElement>("[data-speed-index]").forEach((opt) => {
    opt.onclick = (e) => {
      e.stopPropagation();
      const playing = state.playing;
      state = D.setSpeed(state, Number(opt.dataset.speedIndex));
      closeSpeedMenu();
      stopAndPaint();
      if (playing) void run();
    };
  });

  document.addEventListener("click", (e) => {
    if (!speedMenu.hidden && !el(".speed-control").contains(e.target as Node))
      closeSpeedMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !speedMenu.hidden) {
      closeSpeedMenu();
      speedBtn.focus();
    }
  });

  window.addEventListener("online", () => void refresh(true).catch(fail));
  window.addEventListener("focus", () => void refresh(true).catch(fail));
  setInterval(() => void refresh(false).catch(fail), 1500);
  load();
  void refresh(true).catch(fail);
  root.dataset.ready = "true";
}
