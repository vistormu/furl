import furlCubeSvg from "../assets/furl-cube.svg?raw";
import homeIconSvg from "../assets/home-icon.svg?raw";
import * as D from "../domain/index.ts";
import { CubeRenderer, STICKER_COLORS } from "../renderer/index.ts";
import { StorageClient, type Entry } from "../storage/index.ts";
import {
  completionEntries,
  entrySource,
  entryText,
  escapeHtml as esc,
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
    libraryOpen = false;
  let selectedLibraryId: string | null = null;
  try {
    const saved = JSON.parse(localStorage.getItem("furl.tabs.v1") ?? "null");
    if (saved && Array.isArray(saved.tabs)) {
      tabs = saved.tabs;
      active = saved.active;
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
    }
  }
  if (!tabs.length) tabs = [fresh()];
  if (!tabs.some((t) => t.entry.id === active)) active = tabs[0]!.entry.id;

  let state = D.createPlaybackState(),
    expanded: D.Move[] = [],
    moves: D.Move[] = [],
    inverse = false,
    error: D.SequenceError | undefined;
  let selected: D.PieceId | null = null,
    labels = new Map<D.PieceId, string>(),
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
            <span class="brand-text">furl</span>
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
            <div class="tabs view-tabs" role="tablist" aria-label="Cube view">
              <button type="button" role="tab" data-view="playback">playback</button>
              <button type="button" role="tab" data-view="analytics">analytics</button>
            </div>
            <div class="cube-well" data-testid="cube-well" aria-label="Interactive cube"></div>
            <div class="transport">
              <button type="button" data-action="reset">reset</button>
              <button type="button" data-action="previous" aria-label="Previous turn">◄</button>
              <button type="button" data-action="play" aria-label="Play">► play</button>
              <button type="button" data-action="next" aria-label="Next turn">►</button>
              <output aria-label="Playback step" data-testid="step-counter">00/00</output>
              <div class="speed-control">
                <button type="button" class="speed-btn" aria-label="Playback speed" aria-haspopup="listbox" aria-expanded="false"><span class="speed-prefix">speed</span><span class="speed-val">1×</span><span aria-hidden="true">▾</span></button>
                <div class="speed-menu" role="listbox" aria-label="Playback speed options" hidden>
                  <div class="speed-menu-list">${D.PLAYBACK_SPEEDS.map((s, i) => `<button type="button" role="option" data-speed-index="${i}" aria-selected="${i === state.speedIndex}">${s}×</button>`).join("")}</div>
                </div>
              </div>
            </div>
            <div class="piece-bar" hidden>
              <span class="piece-swatches" data-testid="piece-swatches"><span class="piece-hint">select a piece</span></span>
              <label for="piece-label" class="piece-label-text">label</label>
              <input id="piece-label" aria-label="Piece label" disabled />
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
  const current = () => tabs.find((t) => t.entry.id === active)!;

  function updateBreadcrumb() {
    el(".breadcrumb-current").textContent = libraryOpen
      ? "library"
      : state.tab === "analytics"
        ? "analytics"
        : "composer";
  }

  function selectPiece(id: D.PieceId | null) {
    selected = id;
    renderer.setSelectedPiece(id);
    const input = el<HTMLInputElement>("#piece-label");
    const swatches = el(".piece-swatches");
    input.disabled = !id;
    input.value = id ? (labels.get(id) ?? "") : "";
    if (id) {
      const info = D.PIECE_BY_ID.get(id)!;
      swatches.dataset.pieceId = id;
      swatches.setAttribute("aria-label", info.faces);
      swatches.innerHTML = [...info.faces]
        .map(
          (f) =>
            `<span class="piece-swatch" style="background:${faceHex(f)}" title="${f}"></span>`,
        )
        .join("");
    } else {
      delete swatches.dataset.pieceId;
      swatches.removeAttribute("aria-label");
      swatches.innerHTML = '<span class="piece-hint">select a piece</span>';
    }
  }

  const renderer = new CubeRenderer({
    container: el(".cube-well"),
    onSelectPiece: selectPiece,
  });

  el<HTMLInputElement>("#piece-label").oninput = (e) => {
    const input = e.target as HTMLInputElement;
    input.value = greekLabel(input.value);
    if (selected) {
      labels.set(selected, input.value);
      renderer.setPieceLabels(labels);
    }
  };

  function fail(e: unknown) {
    const p = el(".storage-error");
    p.hidden = false;
    p.textContent = String(e);
  }

  function recover() {
    try {
      localStorage.setItem("furl.tabs.v1", JSON.stringify({ tabs, active }));
    } catch (e) {
      fail(e);
    }
  }

  function serialize(tab: Tab) {
    const parsed = D.parseComposerText(tab.text);
    tab.entry = {
      ...tab.entry,
      expression: parsed.expression.trim(),
      bindings: [
        ...parsed.definitions.map((d) => ({
          kind: "local" as const,
          name: d.name,
          expression: d.expression.trim(),
        })),
        ...tab.entry.bindings.filter((b) => b.kind === "saved"),
      ],
    };
    return structuredClone(tab.entry);
  }

  function persist() {
    recover();
    const entry = serialize(current());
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
    let out = "",
      at = 0,
      markedInvalid = false;
    for (const t of D.tokenizeForHighlight(text)) {
      out += esc(text.slice(at, t.start));
      let kind: string = t.kind;
      if (kind === "reference") {
        const alias = text.slice(t.start + 1, t.end);
        kind = current().entry.bindings.some(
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
    diag.style.top = `${4 + line * lineHeight - editor.scrollTop}px`;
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
      const final = D.applyMoves(D.SOLVED_3X3, moves);
      renderer.setState(
        state.tab === "analytics"
          ? final
          : D.applyMoves(D.SOLVED_3X3, moves.slice(0, state.cursor)),
      );
      renderer.setAnalytics(
        state.tab === "analytics" ? { analysis: D.analyzeEffect(final) } : null,
      );
    }
    strip(".turns", expanded, state.simplified || !state.valid);
    el(".simplified").hidden = !state.simplified;
    if (state.simplified) strip(".simplified", moves, !state.valid);
    for (const a of ["invert", "simplify", "reset", "previous", "play", "next"])
      el<HTMLButtonElement>(`[data-action="${a}"]`).disabled = !state.valid;
    el('[data-action="simplify"]').setAttribute(
      "aria-pressed",
      String(state.simplified),
    );
    el('[data-action="invert"]').setAttribute("aria-pressed", String(inverse));
    el('[data-action="play"]').textContent = state.playing
      ? "❚❚ pause"
      : "► play";
    el('[data-action="play"]').ariaLabel = state.playing ? "Pause" : "Play";
    el("output").textContent =
      `${String(state.cursor).padStart(2, "0")}/${String(state.length).padStart(2, "0")}`;
    el(".transport").hidden = state.tab !== "playback";
    el(".piece-bar").hidden = state.tab !== "analytics";
    root
      .querySelectorAll<HTMLElement>("[data-view]")
      .forEach((b) =>
        b.setAttribute("aria-selected", String(b.dataset.view === state.tab)),
      );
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

  function showTabs() {
    const bar = el(".sequence-tabs");
    const wasNaming =
      document.activeElement?.classList.contains("tab-name-input") ?? false;
    const selStart = wasNaming
      ? (document.activeElement as HTMLInputElement).selectionStart
      : null;
    const selEnd = wasNaming
      ? (document.activeElement as HTMLInputElement).selectionEnd
      : null;
    bar.replaceChildren();
    for (const t of tabs) {
      const isCurrent = t.entry.id === active && !libraryOpen;
      const tabTitle = t.entry.name || "New sequence";
      const wrap = document.createElement("div");
      wrap.className = isCurrent ? "seq-tab is-active" : "seq-tab";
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
        if (!tabs.length) tabs.push(fresh());
        if (active === t.entry.id) active = tabs[0]!.entry.id;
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
      const libClose = document.createElement("button");
      libClose.type = "button";
      libClose.className = "seq-tab-close";
      libClose.textContent = "×";
      libClose.ariaLabel = "Close library";
      libClose.onclick = () => {
        libraryOpen = false;
        load();
      };
      libWrap.append(libBtn, libClose);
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
      showTabs();
      renderLibrary();
      el(".composer").hidden = true;
      el(".library").hidden = false;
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
    el(".composer").hidden = libraryOpen;
    el(".library").hidden = !libraryOpen;
    editor.value = current().text;
    inverse = false;
    popup.hidden = true;
    showTabs();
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
            if (!tabs.length) tabs.push(fresh());
            active = tabs[0]!.entry.id;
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
      if (!tabs.length) tabs.push(fresh());
      if (!tabs.some((t) => t.entry.id === active)) active = tabs[0]!.entry.id;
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
        }
      }
      if (!libraryOpen) {
        editor.value = current().text;
        compile();
      }
      showTabs();
      recover();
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
    const lines = before.split("\n");
    popup.style.top = `${6 + lines.length * lineHeight - editor.scrollTop}px`;
    popup.style.left = `${Math.min(10 + (lines.at(-1)!.length - match[0].length) * 7.8, Math.max(8, editor.clientWidth - 260))}px`;
    popup.hidden = false;
  }

  function accept(index: number) {
    acceptChoice(popupChoices[index]);
  }

  function acceptChoice(e: Entry | undefined) {
    const end = editor.selectionStart;
    const alias = popupQuery || referenceAlias(e?.name ?? "name");
    if (e) {
      current().entry.bindings = current().entry.bindings.filter(
        (b) => b.name !== alias,
      );
      current().entry.bindings.push({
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
    current().text = editor.value;
    popup.hidden = true;
    dismissed = true;
    compile();
    persist();
    editor.focus();
  }

  editor.oninput = () => {
    dismissed = false;
    popupIndex = 0;
    inverse = false;
    current().text = editor.value;
    compile();
    persist();
    completions();
  };
  editor.onkeyup = (e) => {
    if (!["Escape", "Enter", "Tab", "ArrowUp", "ArrowDown"].includes(e.key))
      completions();
  };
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
    el(".highlight").scrollLeft = editor.scrollLeft;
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
          case "play":
            state = D.togglePlay(state);
            stopAndPaint();
            if (state.playing) void run();
            return;
        }
        stopAndPaint();
      }),
  );

  root.querySelectorAll<HTMLElement>("[data-view]").forEach(
    (b) =>
      (b.onclick = () => {
        state = D.switchTab(state, b.dataset.view as D.PlaybackTab);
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
