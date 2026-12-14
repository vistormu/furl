import * as D from '../domain/index.ts';
import {addCategory, isReservedCategory, listCategories, sameCategory, loadWorkspaces, loadGuides, moveCategory, putWorkspace, removeCategory, renameCategory, saveCategoryList, type Workspace, loadGuideDrafts, createGuide, guideTitleFromBody} from '../storage/index.ts';
import type {Page, PageContext} from './app.ts';
import {GITHUB_URL} from './links.ts';
import {version} from '../../package.json';
import {previewState, thumbnailWell} from './thumbs.ts';

const VISITED_KEY = 'furl.visited.v1';
const COUNT_KEY = 'furl.visitors.v1';

/** The visitor counter lives in the server's SQLite file: one POST per browser session, a GET afterwards, the last known value offline. */
async function visitorCount(): Promise<number | null> {
  let counted = false;
  try {
    counted = sessionStorage.getItem(VISITED_KEY) === '1';
  } catch { /* session storage may be unavailable */ }
  try {
    const response = await fetch('/api/visitors', {method: counted ? 'GET' : 'POST', headers: {accept: 'application/json'}});
    if (!response.ok) throw new Error(String(response.status));
    const {count} = (await response.json()) as {count: number};
    if (!Number.isSafeInteger(count)) throw new Error('bad count');
    try {
      sessionStorage.setItem(VISITED_KEY, '1');
      localStorage.setItem(COUNT_KEY, String(count));
    } catch { /* ignore */ }
    return count;
  } catch {
    const last = Number(localStorage.getItem(COUNT_KEY));
    return Number.isSafeInteger(last) && localStorage.getItem(COUNT_KEY) !== null ? last : null;
  }
}
const led = (count: number | null) => (count === null ? '——————' : String(Math.min(count, 999_999)).padStart(6, '0'));

export async function mountHome(ctx: PageContext): Promise<Page> {
  const cube = D.PUZZLES[0]!;
  ctx.root.innerHTML = `
    <section class="box hero" aria-label="welcome to furl">
      <h2>welcome to furl</h2>
      <div class="box-body hero-body">
        <h1 class="hero-title">explore twisty-puzzle algorithms before trying them by hand</h1>
        <p class="hero-copy">write sequences with turns, commutators, conjugates and saved macros. play them back in 3d and inspect which pieces move or change orientation.</p>
        <div class="hero-actions">
          <a class="btn primary" href="/puzzles" data-link>open puzzles »</a>
          <a class="btn" href="${GITHUB_URL}" target="_blank" rel="noopener noreferrer"><span class="long">GitHub &amp; donations</span><span class="short">GitHub &amp; donate</span></a>
        </div>
        <div class="hero-preview cube-well" data-testid="home-preview" role="img" aria-label="static analytics preview of F U R L on a 3×3×3"></div>
        <p class="hero-note">offline pwa, runs locally in your browser, no accounts or ads</p>
      </div>
    </section>
    <div class="portal">
      <div class="portal-main">
        <section class="box does" aria-label="what furl does">
          <h2>what furl does</h2>
          <div class="box-body cards">
            <article class="card-note"><h3>compose like code</h3><p>write turns, repetition, commutators, conjugates, local variables and linked macros in one text field.</p></article>
            <article class="card-note"><h3>step through in 3d and flat view</h3><p>play, pause, scrub the expanded turn strip, snap camera angles, see all six faces unfolded at once and stick labels on individual stickers.</p></article>
            <article class="card-note"><h3>inspect piece effects</h3><p>toggle analytics to draw permutation cycle arrows and orientation marks across both the 3d cube and the unfolded flat view.</p></article>
            <article class="card-note"><h3>connect an agent</h3><p>an AI agent can connect over MCP to test sequences on private scratch cubes, read live workspaces, or edit them with read and edit access. setup is on the <a href="/agents" data-link>agents</a> page.</p></article>
            <article class="card-note"><h3>invert, mirror and simplify</h3><p>preview the full inverse, mirror across a plane or algebraically reduce a sequence without editing what you wrote.</p></article>
          </div>
        </section>
        <section class="box notation" aria-label="sequence notation">
          <h2>sequence notation</h2>
          <div class="box-body">
            <table class="sunken-table">
              <thead><tr><th>syntax</th><th>meaning</th></tr></thead>
              <tbody>
                <tr><td><code>(R U)3</code></td><td>repeat a group of turns a fixed number of times</td></tr>
                <tr><td><code>[R, U]</code></td><td>commutator: expands to R U R' U'</td></tr>
                <tr><td><code>[F: R U]</code></td><td>conjugate: expands to F R U F'</td></tr>
                <tr><td><code class="local">$a = R U</code></td><td>define a local variable inside a sequence</td></tr>
                <tr><td><code class="linked">$sune</code></td><td>reference a saved sequence from your library</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <aside class="portal-side">
        <section class="box news" aria-label="news">
          <h2>news</h2>
          <div class="box-body">
            <p class="news-title">v0.6.0 (dec 2026)</p>
            <p>added the unfolded flat view below the 3d cube (with synced analytics, labels and shape-shifted states) and updated the 2×3×4 and 3×4×5 face colors to match the physical puzzles.</p>
          </div>
        </section>
        <section class="box specs" aria-label="specs">
          <h2>specs</h2>
          <div class="box-body">
            <table class="sunken-table spec-table">
              <tbody>
                <tr><th scope="row">version</th><td>v${version}</td></tr>
                <tr><th scope="row">engine</th><td>Bend + Three.js</td></tr>
                <tr><th scope="row">offline</th><td>pwa</td></tr>
                <tr><th scope="row">ads</th><td>none</td></tr>
                <tr><th scope="row">source</th><td><a href="${GITHUB_URL}" target="_blank" rel="noopener noreferrer">GitHub</a></td></tr>
              </tbody>
            </table>
          </div>
        </section>
        <section class="box visitors" aria-label="visitors">
          <h2>visitors</h2>
          <div class="box-body">
            <output class="led" data-testid="visitor-count" aria-label="visitor count">${led(null)}</output>
            <p class="visits-note">visits since v0.1.0</p>
            <p class="support"><a href="${GITHUB_URL}" target="_blank" rel="noopener noreferrer">support furl on GitHub »</a></p>
          </div>
        </section>
      </aside>
    </div>`;

  // static analytics preview of a representative sequence: drawn once, not interactive
  const well = ctx.root.querySelector<HTMLElement>('.hero-preview')!;
  const renderer = cube.createRenderer({container: well, state: previewState(cube, cube.heroSequence)});
  renderer.setAnalytics({analysis: cube.analyzeEffect(previewState(cube, cube.heroSequence))});
  renderer.setZoom(0.78);
  renderer.renderNow();

  let alive = true;
  void visitorCount().then(count => {
    const out = ctx.root.querySelector<HTMLElement>('.led');
    if (alive && out) out.textContent = led(count);
  });
  return () => { alive = false; renderer.dispose(); };
}

export function mountPuzzles(ctx: PageContext): Page {
  ctx.root.replaceChildren();
  for (const category of D.PUZZLE_CATEGORIES) {
    const puzzles = D.PUZZLES.filter(p => p.category === category).sort((a, b) => a.name.localeCompare(b.name, 'en', {numeric: true}));
    if (!puzzles.length) continue;
    const group = document.createElement('section');
    group.className = `box puzzle-category category-${category.replace(/\W+/g, '-')}`;
    group.setAttribute('aria-label', category);
    const heading = document.createElement('h2');
    heading.textContent = category;
    const grid = document.createElement('div');
    grid.className = 'grid box-body';
    group.append(heading, grid);
    ctx.root.append(group);
    for (const puzzle of puzzles) {
      const link = document.createElement('a');
      link.className = 'tile';
      link.href = `/puzzles/${puzzle.id}/setup`;
      link.dataset.link = '';
      link.dataset.puzzle = puzzle.id;
      link.append(thumbnailWell(puzzle, puzzle.defaultView, puzzle.defaultBackground, {solved: true}));
      const name = document.createElement('span');
      name.className = 'tile-name';
      name.textContent = puzzle.name;
      link.append(name);
      grid.append(link);
    }
  }
}

export function mountCollection(ctx: PageContext): Page {
  let alive = true;
  let renaming: string | null = null;
  let notice = '';
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text;
    return e;
  };
  const button = (label: string, onclick: () => void, aria = '') => {
    const b = el('button', '', label);
    b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria);
    b.onclick = onclick;
    return b;
  };
  const setCategory = (workspace: Workspace, category: string | undefined) => {
    const next = {...workspace};
    if (category) next.category = category; else delete next.category;
    return putWorkspace(next);
  };
  /** Workspace writes go first; the category list is only saved once they all committed. */
  const commit = (writes: Promise<unknown>[], list: string[]) => {
    void Promise.all(writes).then(() => saveCategoryList(list), () => { notice = 'could not save, try again'; }).finally(() => { if (alive) render(); });
  };

  const tile = (workspace: Workspace) => {
    const puzzle = D.getPuzzle(workspace.puzzleId)!;
    const link = el('a', 'tile');
    link.href = `/workspace/${workspace.id}`;
    link.dataset.link = '';
    link.dataset.workspace = workspace.id;
    link.append(thumbnailWell(puzzle, workspace.defaultView, workspace.background, {stickerColors: workspace.stickerColors}));
    const row = el('span', 'tile-row');
    row.append(el('span', 'tile-name', workspace.name), el('span', 'tile-tag', puzzle.name));
    link.append(row);
    return link;
  };

  const windowOf = (title: string, className: string, list: Workspace[]) => {
    const section = el('section', `box ${className}`);
    section.setAttribute('aria-label', title);
    const body = el('div', 'box-body');
    const grid = el('div', 'grid');
    for (const w of list) grid.append(tile(w));
    body.append(grid);
    section.append(el('h2', '', title), body);
    return section;
  };

  const categoriesBox = (categories: string[], workspaces: Workspace[]) => {
    const section = el('section', 'box categories-box');
    section.setAttribute('aria-label', 'categories');
    const body = el('div', 'box-body');
    section.append(el('h2', '', 'categories'), body);
    if (categories.length) {
      const well = el('div', 'prim-tablewell');
      const list = el('div', 'category-list');
      categories.forEach((name, index) => {
        const row = el('div', 'category-item');
        const own = workspaces.filter(w => sameCategory(w.category, name));
        const actions = el('span', 'row-actions');
        if (renaming === name) {
          const form = el('form', 'category-rename');
          const input = el('input');
          input.value = name;
          input.maxLength = 60;
          input.autocomplete = 'off';
          input.setAttribute('aria-label', `rename ${name}`);
          const save = el('button', '', 'save');
          save.type = 'submit';
          form.onsubmit = e => {
            e.preventDefault();
            const to = input.value.trim();
            if (to === name) { renaming = null; render(); return; }
            const next = renameCategory(categories, name, to);
            if (next.join('\n') === categories.join('\n')) { notice = 'that name is empty, reserved or already used'; render(); return; }
            notice = '';
            renaming = null;
            commit(own.map(w => setCategory(w, to)), next);
          };
          form.append(input, save, button('cancel', () => { renaming = null; notice = ''; render(); }));
          row.append(form);
          list.append(row);
          queueMicrotask(() => input.focus());
          return;
        }
        const up = button('▲', () => { saveCategoryList(moveCategory(categories, name, -1)); render(); }, `move ${name} up`);
        const down = button('▼', () => { saveCategoryList(moveCategory(categories, name, 1)); render(); }, `move ${name} down`);
        up.disabled = index === 0;
        down.disabled = index === categories.length - 1;
        const del = button('×', () => { commit(own.map(w => setCategory(w, undefined)), removeCategory(categories, name)); }, `delete ${name}`);
        del.classList.add('danger');
        actions.append(up, down, button('rename', () => { renaming = name; notice = ''; render(); }, `rename ${name}`), del);
        row.append(el('span', 'category-name', name), actions);
        list.append(row);
      });
      well.append(list);
      body.append(well);
    }
    const form = el('form', 'prim-add category-add');
    const input = el('input');
    input.placeholder = 'new category';
    input.maxLength = 60;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'new category name');
    const add = el('button', '', '+ add');
    add.type = 'submit';
    form.append(input, add);
    form.onsubmit = e => {
      e.preventDefault();
      const next = addCategory(categories, input.value);
      if (next.length === categories.length) { notice = !input.value.trim() ? 'enter a category name' : isReservedCategory(input.value) ? 'uncategorized is reserved' : 'that category already exists'; render(); return; }
      saveCategoryList(next);
      notice = '';
      render();
    };
    body.append(form);
    if (notice) {
      const status = el('p', 'category-status', notice);
      status.setAttribute('role', 'status');
      body.append(status);
    }
    return section;
  };

  const render = () => {
    const workspaces = loadWorkspaces();
    const categories = listCategories(workspaces);
    if (renaming && !categories.includes(renaming)) renaming = null;
    ctx.root.replaceChildren();

    if (!categories.length) {
      ctx.root.append(windowOf('collection', 'collection', workspaces));
    } else {
      for (const name of categories) {
        const list = workspaces.filter(w => sameCategory(w.category, name));
        if (list.length) ctx.root.append(windowOf(name, 'collection-category', list));
      }
      const rest = workspaces.filter(w => !w.category || isReservedCategory(w.category) || !categories.some(name => sameCategory(w.category, name)));
      if (rest.length) ctx.root.append(windowOf('uncategorized', 'collection-category', rest));
    }

    const actions = el('div', 'grid-actions');
    const newPuzzle = el('a', 'btn', '+ new puzzle');
    newPuzzle.href = '/puzzles';
    newPuzzle.dataset.link = '';
    actions.append(newPuzzle);
    ctx.root.append(actions, categoriesBox(categories, workspaces));
  };

  render();
  return () => { alive = false; };
}

export function mountNotFound(ctx: PageContext): Page {
  ctx.root.innerHTML = `<section class="box" aria-label="not found"><h2>not found</h2><div class="box-body"><p><a href="/" data-link>back to home</a></p></div></section>`;
}

let selectedGuideWorkspace = '';

export function mountGuides(ctx: PageContext): Page {
  const workspaces = loadWorkspaces();
  ctx.root.innerHTML = `<section class="box guides" aria-label="guides"><h2>guides</h2><div class="box-body"><div class="grid"></div><div class="guides-empty"></div><div class="grid-actions guides-actions"></div></div></section>`;
  const grid = ctx.root.querySelector<HTMLElement>('.grid')!;
  const empty = ctx.root.querySelector<HTMLElement>('.guides-empty')!;
  const actions = ctx.root.querySelector<HTMLElement>('.guides-actions')!;
  if (!workspaces.length) { empty.innerHTML = '<p>create a workspace first. <a href="/puzzles" data-link>browse puzzles »</a></p>'; return; }
  const drafts = loadGuideDrafts();
  for (const guide of loadGuides()) {
    const workspace = workspaces.find(w => w.id === guide.workspaceId);
    if (!workspace) continue;
    const puzzle = D.getPuzzle(workspace.puzzleId); if (!puzzle) continue;
    const link = document.createElement('a'); link.className = 'tile'; link.href = `/guides/${guide.id}`; link.dataset.link = '';
    link.append(thumbnailWell(puzzle, workspace.defaultView, workspace.background, {stickerColors: workspace.stickerColors}));
    const row = document.createElement('span'); row.className = 'tile-row';
    const title = document.createElement('span'); title.className = 'tile-name'; title.textContent = guideTitleFromBody(drafts.find(d => d.id === guide.id)?.body ?? guide.body) ?? 'untitled';
    const tag = document.createElement('span'); tag.className = 'tile-tag'; tag.textContent = workspace.name;
    row.append(title, tag); link.append(row); grid.append(link);
  }
  if (!grid.children.length) empty.textContent = 'no guides yet.';
  const select = document.createElement('select'); select.setAttribute('aria-label', 'workspace');
  for (const workspace of workspaces) { const option = document.createElement('option'); option.value = workspace.id; option.textContent = workspace.name; select.append(option); }
  if (workspaces.some(workspace => workspace.id === selectedGuideWorkspace)) select.value = selectedGuideWorkspace;
  select.addEventListener('change', () => { selectedGuideWorkspace = select.value; });
  const button = document.createElement('button'); button.className = 'btn primary'; button.textContent = '+ new guide';
  button.addEventListener('click', () => { button.disabled = true; void createGuide(select.value, '# untitled\n\n').then(guide => ctx.navigate(`/guides/${guide.id}?edit=1`)).catch(() => { button.disabled = false; ctx.banner.error('local guide save failed'); }); });
  actions.append(select, button);
}
