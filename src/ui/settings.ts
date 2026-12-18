import {dpadHtml} from './dpad.ts';
import {actionIcon} from './action-icon.ts';
import {faceSwatchesHtml, paintFaceSwatches} from './face-swatches.ts';
import {mountDropdown, positionDropdown} from './dropdown.ts';
import * as D from '../domain/index.ts';
import type {CameraStep} from '../renderer/index.ts';
import {createWorkspace, deleteWorkspace, existingCategories, loadWorkspaces, normalizeCategory, putWorkspace, restoreWorkspace, setTabState, type Entry, type GuideDraft, type GuideRecord, type Workspace} from '../storage/index.ts';
import type {Page, PageContext} from './app.ts';
import {hexToHsv, hsvToHex, isHex, PRESET_BACKGROUNDS, type Hsv} from './colors.ts';

export type SettingsMode = {mode: 'setup'; puzzle: D.PuzzleDefinition} | {mode: 'settings'; workspace: Workspace};

const esc = (text: string) => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);
const MAX_PRIMITIVES = 40;
const EXTRA_STICKER_PRESETS = ['#9b55d3', '#e5489b'];

/** Classic preserves puzzle-specific face colors; other palettes replace all six. */
export function stickerColorPresets(puzzle: D.PuzzleDefinition, palette: D.Palette): string[] {
  return [...D.STICKER_FACES.map(face => palette.id === 'classic'
    ? D.hexColor(puzzle.defaultStickerColors[face]!) : palette.faces[face]), ...EXTRA_STICKER_PRESETS];
}

/** Setup (a draft that `create workspace »` saves) and workspace settings (every change saves) share one layout. */
export function mountSettings(ctx: PageContext, options: SettingsMode): Page {
  const settings = options.mode === 'settings';
  const puzzle = settings ? D.getPuzzle(options.workspace.puzzleId)! : options.puzzle;
  const draft: Workspace = settings
    ? structuredClone(options.workspace)
    : {
        id: '', puzzleId: puzzle.id, name: puzzle.defaultWorkspaceName, background: puzzle.defaultBackground,
        defaultView: puzzle.defaultView, primitives: structuredClone([...puzzle.defaultPrimitives]),
      };
  let selected = draft.primitives.find(p => p.symbol === 'R')?.symbol ?? draft.primitives[0]?.symbol ?? '';
  const defaults = new Map(puzzle.defaultPrimitives.map(p => [p.symbol, p.move]));
  const isCustom = (p: D.Primitive) => defaults.get(p.symbol) !== p.move;
  const save = () => { if (settings) putWorkspace(draft); };

  ctx.root.innerHTML = `
    <section class="box workspace-box" aria-label="workspace">
      <h2>workspace</h2>
      <div class="box-body">
        <div class="field-row"><label class="field-label" for="ws-name">name</label><input id="ws-name" class="grow" autocomplete="off" spellcheck="false" maxlength="60" /></div>
        <div class="field-row">
          <span class="field-label" id="bg-label"><span class="long">background</span><span class="short">bg</span></span>
          <button type="button" class="color-trigger" aria-labelledby="bg-label" aria-haspopup="dialog" aria-expanded="false" aria-controls="workspace-picker" data-testid="color-trigger"><span class="swatch"></span><span class="caret" aria-hidden="true">▾</span></button>
          <span class="row-break" aria-hidden="true"></span>
          <label class="field-label view-label" for="ws-view"><span class="long">default view</span><span class="short">view</span></label>
          <button id="ws-view" class="grow-mobile"></button>
        </div>
        <div class="field-row sticker-row">
          <span class="field-label" id="sticker-label">stickers</span>
          <div class="face-swatches" role="group" aria-labelledby="sticker-label">${faceSwatchesHtml('workspace-picker')}</div>
        </div>
        <div class="field-row category-row"><label class="field-label" for="ws-category">category</label><div class="dropdown combo grow"><input id="ws-category" role="combobox" aria-expanded="false" aria-controls="ws-categories" aria-autocomplete="list" placeholder="uncategorized" autocomplete="off" maxlength="60" /><button type="button" class="dropdown-caret" tabindex="-1" aria-label="Show categories">▾</button><div class="dropdown-menu" hidden><ul class="dropdown-list" id="ws-categories" role="listbox" aria-label="Categories"></ul></div></div></div>
        <div class="picker" id="workspace-picker" role="dialog" aria-labelledby="picker-title" hidden>
          <div class="picker-head"><span id="picker-title">background color</span><button type="button" class="picker-close" aria-label="Close color picker">×</button></div>
          <div class="picker-body">
            <div class="sv" tabindex="0" role="slider" aria-label="saturation and brightness" aria-valuemin="0" aria-valuemax="100"><i class="sv-dot"></i></div>
            <div class="hue" tabindex="0" role="slider" aria-label="hue" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="359"><i class="hue-handle"></i></div>
            <div class="picker-side">
              <output class="picker-swatch" aria-label="selected color"></output>
              <input class="picker-hex" aria-label="hex color" maxlength="7" spellcheck="false" />
              <div class="presets"></div>
            </div>
          </div>
        </div>
        <div class="action-row"></div>
      </div>
    </section>
    <section class="box primitives-box" aria-label="primitives">
      <h2>primitives</h2>
      <div class="box-body prim-body">
        <div class="prim-preview">
          <div class="cube-well prim-well" data-testid="primitive-preview">
            ${dpadHtml()}
          </div>
          <div class="prim-play"><button type="button" class="icon play" aria-label="Play primitive">►</button><output class="readout" data-testid="primitive-readout"></output></div>
        </div>
        <div class="prim-table">
          <div class="prim-tablewell table-well">
            <div class="prim-head table-head" aria-hidden="true"><span>symbol</span><span>move</span></div>
            <div class="prim-list" role="listbox" aria-label="Primitives"></div>
          </div>
          <div class="prim-add">
            <input class="symbol-input" aria-label="Primitive symbol" aria-describedby="prim-error" placeholder="symbol" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="8" />
            <button class="legal-move" aria-label="Legal move"></button>
            <button type="button" class="add-btn">${actionIcon('add')}<span class="long">add</span><span class="short">add primitive</span></button>
            <button type="button" class="cancel-btn" hidden>cancel</button>
            <span id="prim-error" class="prim-error" role="status" aria-live="polite"></span>
          </div>
        </div>
      </div>
    </section>`;

  const q = <T extends HTMLElement>(s: string) => ctx.root.querySelector<T>(s)!;
  const nameInput = q<HTMLInputElement>('#ws-name'), viewSelect = mountDropdown(q<HTMLButtonElement>('#ws-view'), puzzle.views.map(v => ({value: v.id, label: v.label})));
  const trigger = q<HTMLButtonElement>('.color-trigger'), picker = q('.picker'), well = q('.prim-well');
  const faceButtons = D.STICKER_FACES.map(face => ({face, button: q<HTMLButtonElement>(`[data-face="${face}"]`)}));
  const defaultColor = (face: D.StickerFace) => D.hexColor(puzzle.defaultStickerColors[face]!);
  const faceColor = (face: D.StickerFace) => D.resolveStickerColor(face, defaultColor(face), draft.stickerColors);
  const categoryInput = q<HTMLInputElement>('#ws-category');
  const categoryList = q<HTMLUListElement>('#ws-categories');
  const categoryMenu = q('.combo .dropdown-menu');
  const categoryCaret = q<HTMLButtonElement>('.combo button');
  const known = existingCategories(loadWorkspaces());
  draft.category = normalizeCategory(draft.category);
  if (draft.category === undefined) delete draft.category;
  categoryInput.value = draft.category ?? '';
  let active = -1;
  const closeCategories = () => {
    categoryMenu.hidden = true;
    categoryInput.setAttribute('aria-expanded', 'false');
    categoryInput.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const highlight = (index: number) => {
    active = index;
    [...categoryList.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
    const option = categoryList.children[index];
    if (option) {
      categoryInput.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({block: 'nearest'});
    } else categoryInput.removeAttribute('aria-activedescendant');
  };
  const pickCategory = (name: string) => {
    categoryInput.value = name;
    draft.category = normalizeCategory(name);
    if (draft.category === undefined) delete draft.category;
    save();
    closeCategories();
  };
  const openCategories = (all = false) => {
    const typed = all ? '' : categoryInput.value.trim().toLowerCase();
    const matches = known.filter(name => !typed || name.toLowerCase().includes(typed));
    categoryList.replaceChildren(...matches.map((name, index) => {
      const li = document.createElement('li');
      li.id = `ws-category-option-${index}`;
      li.setAttribute('role', 'option');
      li.textContent = name;
      li.onmousedown = e => e.preventDefault();
      li.onclick = () => pickCategory(name);
      return li;
    }));
    highlight(-1);
    categoryMenu.hidden = !matches.length;
    categoryInput.setAttribute('aria-expanded', String(matches.length > 0));
    if (matches.length) positionDropdown(q('.combo'), categoryMenu);
  };
  categoryInput.onfocus = () => openCategories();
  categoryCaret.onmousedown = event => event.preventDefault();
  categoryCaret.onclick = () => {
    const open = categoryMenu.hidden;
    categoryInput.focus();
    if (open) openCategories(true); else closeCategories();
  };
  categoryInput.onblur = closeCategories;
  categoryInput.onkeydown = e => {
    const count = categoryList.children.length;
    if (e.key === 'Escape') { if (!categoryMenu.hidden) { e.preventDefault(); e.stopPropagation(); closeCategories(); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (categoryMenu.hidden) openCategories(true);
      const n = categoryList.children.length;
      if (n) highlight(e.key === 'ArrowDown' ? (active + 1) % n : (active < 0 ? n - 1 : (active - 1 + n) % n));
      return;
    }
    if (e.key === 'Enter' && !categoryMenu.hidden && active >= 0 && active < count) { e.preventDefault(); pickCategory(categoryList.children[active]!.textContent!); }
  };
  nameInput.value = draft.name;
  viewSelect.value = draft.defaultView;

  // ---- action row -------------------------------------------------------
  const actions = q('.action-row');
  const button = (label: string, className = '', icon?: Parameters<typeof actionIcon>[0]) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (icon) b.innerHTML = actionIcon(icon) + label;
    else b.textContent = label;
    if (className) b.className = className;
    return b;
  };
  if (!settings) {
    const create = button('create workspace »', 'primary', 'add');
    create.onclick = () => {
      draft.name = draft.name.trim() || puzzle.defaultWorkspaceName;
      const {id: _id, tabState: _tab, ...rest} = draft;
      const workspace = createWorkspace(rest);
      ctx.navigate(`/workspace/${workspace.id}`);
    };
    actions.append(create);
  } else {
    const reset = button('reset defaults', '', 'reset');
    reset.onclick = () => {
      closePicker();
      const before = structuredClone(draft.primitives);
      const beforeColors = draft.stickerColors;
      draft.primitives = structuredClone([...puzzle.defaultPrimitives]);
      setStickerColors(undefined);
      selected = draft.primitives[0]?.symbol ?? '';
      save();
      renderList();
      ctx.undo.show(beforeColors ? 'primitives and sticker colors reset to defaults' : 'primitives reset to defaults', () => {
        closePicker();
        draft.primitives = before;
        setStickerColors(beforeColors);
        selected = before[0]?.symbol ?? '';
        save();
        renderList();
      });
    };
    const del = button('delete workspace', 'danger', 'delete');
    del.onclick = () => {
      const removed = deleteWorkspace(draft.id);
      ctx.navigate('/collection');
      if (removed)
        ctx.undo.show('workspace deleted', () => {
          void restoreWorkspace(removed).then(() => ctx.refresh());
        });
    };
    actions.append(reset, del);
  }

  // ---- name and view ----------------------------------------------------
  nameInput.oninput = () => { draft.name = nameInput.value; if (nameInput.value.trim()) save(); };
  nameInput.onblur = () => {
    if (!nameInput.value.trim()) { nameInput.value = draft.name = puzzle.defaultWorkspaceName; save(); }
  };
  categoryInput.oninput = () => {
    const category = normalizeCategory(categoryInput.value);
    if (category) draft.category = category; else delete draft.category;
    save();
    openCategories();
  };
  const showView = () => {
    viewSelect.value = draft.defaultView;
    resetPreview();
    renderer.setCameraView(D.getView(puzzle, draft.defaultView).direction, true);
  };
  /** a tab of the workspace page keeps its own copy of the text, so the saved tabs are rewritten with the sequences */
  type TabCopy = {entry: Entry; text: string};
  const rewriteTabs = (tabState: unknown, rewriter: D.ViewRewriter): {ok: true; tabState: unknown} | D.RewriteFailure => {
    const state = tabState as {tabs?: TabCopy[]} | undefined;
    if (!state || !Array.isArray(state.tabs)) return {ok: true, tabState};
    const tabs: TabCopy[] = [];
    for (const tab of state.tabs) {
      const entry = rewriter.entry(tab.entry), text = rewriter.sequence(tab.text);
      if (!entry.ok) return entry;
      if (!text.ok) return text;
      tabs.push({...tab, entry: entry.entry, text: text.text});
    }
    return {ok: true, tabState: {...state, tabs}};
  };
  // one view change (or its undo) at a time: the dropdown is off while one is being written
  const viewButton = q<HTMLButtonElement>('#ws-view');
  const setBusy = (busy: boolean) => { viewButton.disabled = busy; };
  /** Back to what the draft shows, after a change was refused or failed. */
  const revertView = (reason: string) => { showView(); ctx.undo.error(reason); };
  /**
   * Changing the view renames every saved move into the new frame, so sequences, guides and open tabs keep their physical
   * moves. The workspace, sequences, guides and recovery drafts are rewritten from the committed data in one transaction, or
   * nothing changes and the reason is shown. The undo banner restores all of it.
   */
  const changeView = async (next: string) => {
    if (next === draft.defaultView) return;
    setBusy(true);
    let tabs: {ok: true; tabState: unknown} | D.RewriteFailure = {ok: true, tabState: draft.tabState};
    try {
      const result = await ctx.storage.transformWorkspaceView(draft.id, before => {
        const rewriter = D.createViewRewriter(puzzle, before.workspace.primitives, before.workspace.defaultView, next);
        if (!rewriter.ok) return rewriter;
        const fail = (r: {ok: boolean}) => r.ok ? undefined : r as D.RewriteFailure;
        const entries: Entry[] = [], guides: GuideRecord[] = [], guideDrafts: GuideDraft[] = [];
        for (const e of before.entries) { const r = rewriter.entry(e); if (!r.ok) return r; entries.push(r.entry); }
        for (const g of before.guides) { const r = rewriter.guide(g.body); if (!r.ok) return r; guides.push({...g, body: r.body}); }
        for (const g of before.guideDrafts) { const r = rewriter.guide(g.body); if (!r.ok) return r; guideDrafts.push({...g, body: r.body}); }
        let draftEntry: Entry | null = null;
        if (before.draft) { const r = rewriter.entry(before.draft.entry); if (!r.ok) return r; draftEntry = r.entry; }
        tabs = rewriteTabs(draft.tabState, rewriter);
        const failed = fail(tabs);
        if (failed) return failed;
        return {ok: true, after: {
          workspace: {...before.workspace, defaultView: next, primitives: rewriter.primitives},
          entries, guides, guideDrafts, draft: before.draft && draftEntry ? {...before.draft, entry: draftEntry} : null,
        }};
      });
      if (!result.ok) { revertView(result.reason); return; }
      const previous = {view: result.before.workspace.defaultView, primitives: structuredClone(result.before.workspace.primitives), tabState: structuredClone(draft.tabState)};
      draft.defaultView = next;
      draft.primitives = structuredClone(result.after.workspace.primitives);
      if (tabs.ok && draft.tabState !== undefined) { draft.tabState = tabs.tabState; setTabState(draft.id, draft.tabState); }
      showView();
      renderList(false);
      ctx.undo.show(`changed default view to ${D.getView(puzzle, next).label}`, () => {
        setBusy(true);
        ctx.storage.restoreWorkspaceView(result.before).then(() => {
          draft.defaultView = previous.view;
          draft.primitives = previous.primitives;
          draft.tabState = previous.tabState;
          if (previous.tabState !== undefined) setTabState(draft.id, previous.tabState);
          showView();
          renderList(false);
        }).catch(() => ctx.undo.error('could not restore the default view')).finally(() => setBusy(false));
      });
    } catch {
      revertView('could not rewrite sequences for the new default view');
    } finally {
      setBusy(false);
    }
  };
  viewSelect.onchange = () => {
    if (settings) { void changeView(viewSelect.value); return; }
    draft.defaultView = viewSelect.value;
    resetPreview();
    renderer.setCameraView(D.getView(puzzle, draft.defaultView).direction, true);
  };

  // ---- preview ----------------------------------------------------------
  const renderer = puzzle.createRenderer({container: well, stickerColors: draft.stickerColors});
  renderer.setCameraView(D.getView(puzzle, draft.defaultView).direction);
  const applyBackground = () => {
    trigger.querySelector<HTMLElement>('.swatch')!.style.background = draft.background;
    well.style.background = draft.background;
  };
  applyBackground();
  const paintFaceButtons = () => {
    paintFaceSwatches(q('.face-swatches'), faceColor);
  };
  const setStickerColors = (colors: D.StickerColors | undefined) => {
    draft.stickerColors = colors;
    renderer.setStickerColors(colors);
    paintFaceButtons();
  };
  paintFaceButtons();
  ctx.root.querySelectorAll<HTMLElement>('[data-step]').forEach(b => (b.onclick = () => renderer.stepCamera(b.dataset.step as CameraStep)));
  q('[data-reset-view]').onclick = () => renderer.setCameraView(D.getView(puzzle, draft.defaultView).direction, true);
  const readout = q('.readout');
  const selectedMove = () => {
    const p = draft.primitives.find(x => x.symbol === selected);
    return p ? D.legalMove(puzzle, p.move) : undefined;
  };
  const playBtn = q<HTMLButtonElement>('.play');
  let playing = 0;
  /** back to the solved puzzle, ready to play (a different primitive, or a different default view, starts clean) */
  const resetPreview = () => { playing++; renderer.setState(puzzle.solvedState()); };
  playBtn.onclick = async () => {
    const legal = selectedMove();
    if (!legal) return;
    const token = ++playing;
    const solved = puzzle.solvedState();
    renderer.setState(solved);
    // the primitive is read relative to the default view, and the cube stays in the moved state afterwards
    const [real] = D.expandVirtualMoves(puzzle, [{family: legal.family, amount: legal.amount, reversed: false}]);
    const physical = puzzle.mapMoveForView(draft.defaultView, real!);
    await renderer.animateTurn(solved, physical, 500);
    if (token === playing) renderer.setState(puzzle.applyMoves(solved, [physical]));
  };

  // ---- primitives table -------------------------------------------------
  const list = q('.prim-list');
  const symbolInput = q<HTMLInputElement>('.symbol-input'), moveSelect = mountDropdown(q<HTMLButtonElement>('.legal-move'), [{value: '', label: 'select legal move'}, ...puzzle.legalMoves.map(m => ({value: m.id, label: `${m.id}: ${m.description}`}))]);
  const addBtn = q<HTMLButtonElement>('.add-btn'), cancelBtn = q<HTMLButtonElement>('.cancel-btn');
  const error = q<HTMLElement>('.prim-error');
  let adding = draft.primitives.length === 0;
  function renderList(syncFields = true) {
    if (!draft.primitives.some(p => p.symbol === selected)) selected = draft.primitives[0]?.symbol ?? '';
    if (!draft.primitives.length) {
      if (!adding) { symbolInput.value = ''; moveSelect.value = ''; error.textContent = ''; symbolInput.removeAttribute('aria-invalid'); }
      adding = true; cancelBtn.hidden = true;
    }
    if (syncFields && !adding) {
      const current = draft.primitives.find(p => p.symbol === selected);
      symbolInput.value = current?.symbol ?? '';
      moveSelect.value = current?.move ?? '';
      error.textContent = '';
      symbolInput.removeAttribute('aria-invalid');
    }
    list.replaceChildren();
    for (const p of draft.primitives) {
      const legal = D.legalMove(puzzle, p.move);
      const row = document.createElement('div');
      row.className = 'prim-row table-row' + (!adding && p.symbol === selected ? ' is-selected' : '') + (isCustom(p) ? ' is-custom' : '');
      row.role = 'option';
      row.tabIndex = 0;
      row.dataset.symbol = p.symbol;
      row.setAttribute('aria-selected', String(!adding && p.symbol === selected));
      row.innerHTML = `<span class="sym">${esc(p.symbol)}</span><span class="mv">${esc(legal?.description ?? p.move)}</span>`;
      const pick = () => { if (selected !== p.symbol) resetPreview(); adding = false; cancelBtn.hidden = true; selected = p.symbol; renderList(); (list.querySelector<HTMLElement>(`[data-symbol="${CSS.escape(p.symbol)}"]`))?.focus(); };
      row.onclick = pick;
      row.onkeydown = e => {
        if (e.target !== row) return;
        const i = draft.primitives.indexOf(p);
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const next = draft.primitives[Math.max(0, Math.min(draft.primitives.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]!;
          if (selected !== next.symbol) resetPreview();
          selected = next.symbol;
          adding = false; cancelBtn.hidden = true;
          renderList();
          list.querySelector<HTMLElement>(`[data-symbol="${CSS.escape(next.symbol)}"]`)?.focus();
        }
      };
      const actions = document.createElement('span');
      actions.className = 'row-actions';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'row-remove';
      remove.textContent = '×';
      remove.ariaLabel = `Remove primitive ${p.symbol}`;
      remove.onclick = e => {
        e.stopPropagation();
        const index = draft.primitives.indexOf(p);
        draft.primitives.splice(index, 1);
        if (selected === p.symbol) resetPreview();
        save();
        renderList();
        if (!adding) list.querySelector<HTMLElement>('.prim-row.is-selected')?.focus();
        ctx.undo.show(`primitive "${p.symbol}" removed`, () => {
          if (draft.primitives.some(x => x.symbol === p.symbol)) return;
          draft.primitives.splice(Math.min(index, draft.primitives.length), 0, p);
          selected = p.symbol;
          if (adding) cancelBtn.hidden = false;
          save();
          renderList();
        });
      };
      actions.append(remove);
      row.append(actions);
      list.append(row);
    }
    const legal = selectedMove();
    readout.textContent = legal ? `${selected}: ${legal.description}` : '';
    playBtn.disabled = !legal;
  }
  const validate = () => {
    const symbol = symbolInput.value.trim();
    const problem = !D.isPrimitiveSymbol(symbol) ? 'a symbol is letters only'
      : draft.primitives.some(p => p.symbol === symbol && (adding || p.symbol !== selected)) ? `${symbol} is already a primitive`
      : !moveSelect.value ? 'select a legal move'
      : adding && draft.primitives.length >= MAX_PRIMITIVES ? `at most ${MAX_PRIMITIVES} primitives`
      : '';
    error.textContent = problem;
    symbolInput.setAttribute('aria-invalid', String(!!problem));
    return !problem;
  };
  const update = () => {
    if (!validate() || adding) return;
    const at = draft.primitives.findIndex(p => p.symbol === selected);
    if (at < 0) return;
    const symbol = symbolInput.value.trim();
    if (draft.primitives[at]!.symbol === symbol && draft.primitives[at]!.move === moveSelect.value) return;
    draft.primitives[at] = {symbol, move: moveSelect.value};
    resetPreview();
    selected = symbol;
    save();
    renderList(false);
  };
  symbolInput.oninput = () => { error.textContent = ''; symbolInput.removeAttribute('aria-invalid'); };
  symbolInput.onchange = () => { if (!adding) update(); };
  symbolInput.onblur = () => {
    if (!adding && symbolInput.getAttribute('aria-invalid') === 'true') {
      symbolInput.value = draft.primitives.find(p => p.symbol === selected)?.symbol ?? '';
    }
  };
  moveSelect.onchange = () => { if (adding) { error.textContent = ''; symbolInput.removeAttribute('aria-invalid'); } else update(); };
  addBtn.onclick = () => {
    if (!adding) {
      if (draft.primitives.length >= MAX_PRIMITIVES) { error.textContent = `at most ${MAX_PRIMITIVES} primitives`; return; }
      adding = true; symbolInput.value = ''; moveSelect.value = '';
      error.textContent = ''; symbolInput.removeAttribute('aria-invalid');
      cancelBtn.hidden = false; renderList(false); symbolInput.focus(); return;
    }
    if (!validate()) return;
    const symbol = symbolInput.value.trim();
    draft.primitives.push({symbol, move: moveSelect.value});
    selected = symbol; adding = false; cancelBtn.hidden = true;
    resetPreview(); save(); renderList();
  };
  cancelBtn.onclick = () => { adding = false; cancelBtn.hidden = true; renderList(); symbolInput.focus(); };
  symbolInput.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); if (adding) addBtn.click(); else update(); }
    else if (e.key === 'Escape' && adding && !cancelBtn.hidden) { e.preventDefault(); cancelBtn.click(); }
  };
  renderList();

  // ---- colour picker ----------------------------------------------------
  const sv = q('.sv'), hue = q('.hue'), swatch = q('.picker-swatch');
  const presets = q('.presets');
  const hex = q<HTMLInputElement>('.picker-hex');
  let activeTrigger: HTMLButtonElement | null = null;
  let activeFace: D.StickerFace | undefined;
  let hsv: Hsv = hexToHsv(draft.background);
  const paintPicker = () => {
    const color = hsvToHex(hsv);
    sv.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`;
    q('.sv-dot').style.cssText = `left:${hsv.s * 100}%;top:${(1 - hsv.v) * 100}%`;
    q('.hue-handle').style.top = `${(hsv.h / 360) * 100}%`;
    swatch.style.background = color;
    swatch.textContent = '';
    sv.setAttribute('aria-valuetext', `${Math.round(hsv.s * 100)}% saturation, ${Math.round(hsv.v * 100)}% brightness`);
    sv.setAttribute('aria-valuenow', String(Math.round(hsv.v * 100)));
    hue.setAttribute('aria-valuenow', String(Math.round(hsv.h) % 360));
    swatch.dataset.color = color;
    hex.value = color;
  };
  const setColor = (next: Hsv) => {
    hsv = next;
    const color = hsvToHex(hsv);
    paintPicker();
    if (activeFace) {
      if (color === faceColor(activeFace)) return;
      setStickerColors(D.normalizeStickerColors({...draft.stickerColors, [activeFace]: color}, puzzle.defaultStickerColors));
    } else {
      if (color === draft.background) return;
      draft.background = color;
      applyBackground();
    }
    save();
  };
  hex.oninput = () => {
    const value = hex.value.startsWith('#') ? hex.value : `#${hex.value}`;
    if (isHex(value)) setColor(hexToHsv(value));
  };
  const drag = (el: HTMLElement, move: (x: number, y: number) => void) => {
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      move(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    };
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); at(e); el.onpointermove = at; };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
  };
  drag(sv, (x, y) => setColor({h: hsv.h, s: x, v: 1 - y}));
  drag(hue, (_x, y) => setColor({...hsv, h: Math.min(359.9, y * 360)}));
  sv.onkeydown = e => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const d = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}[e.key];
    if (!d) return;
    e.preventDefault();
    setColor({h: hsv.h, s: Math.min(1, Math.max(0, hsv.s + d[0]!)), v: Math.min(1, Math.max(0, hsv.v + d[1]!))});
  };
  hue.onkeydown = e => {
    const d = {ArrowUp: -(e.shiftKey ? 20 : 4), ArrowDown: e.shiftKey ? 20 : 4}[e.key];
    if (!d) return;
    e.preventDefault();
    setColor({...hsv, h: Math.min(359.9, Math.max(0, hsv.h + d))});
  };
  presets.onclick = e => {
    const color = (e.target as HTMLElement).dataset.color;
    if (color && isHex(color)) setColor(hexToHsv(color));
  };
  const closePicker = (restoreFocus = false) => {
    picker.hidden = true;
    activeTrigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) activeTrigger?.focus();
    activeTrigger = null;
    activeFace = undefined;
  };
  const positionPicker = () => {
    if (!activeTrigger) return;
    const body = picker.parentElement!;
    picker.style.top = `${activeTrigger.offsetTop + activeTrigger.offsetHeight + 4}px`;
    picker.style.left = `${Math.max(0, Math.min(activeTrigger.offsetLeft, body.clientWidth - picker.offsetWidth))}px`;
  };
  const togglePicker = (button: HTMLButtonElement, face?: D.StickerFace) => {
    const wasOpen = activeTrigger === button;
    closePicker();
    if (wasOpen) return;
    activeTrigger = button;
    activeFace = face;
    q('#picker-title').textContent = face ? `${face} sticker color` : 'background color';
    const palette = face ? stickerColorPresets(puzzle, D.activePalette()) : PRESET_BACKGROUNDS;
    presets.innerHTML = palette.map(c => `<button type="button" class="preset" style="background:${c}" data-color="${c}" aria-label="preset ${c}"></button>`).join('');
    hsv = hexToHsv(face ? faceColor(face) : draft.background);
    paintPicker();
    picker.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    positionPicker();
    sv.focus();
  };
  trigger.onclick = () => togglePicker(trigger);
  for (const {face, button} of faceButtons) button.onclick = () => togglePicker(button, face);
  q('.picker-close').onclick = () => closePicker(true);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !picker.hidden) closePicker(true); };
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', positionPicker);

  const stopPalette = D.onPaletteChanged(() => {
    paintFaceButtons();
    if (activeFace) closePicker(true);
  });
  return () => {
    stopPalette();
    viewSelect.dispose(); moveSelect.dispose();
    playing++;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', positionPicker);
    renderer.dispose();
  };
}
