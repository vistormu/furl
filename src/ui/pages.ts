import {actionIcon} from './action-icon.ts';
import {mountDropdown} from './dropdown.ts';
import * as D from '../domain/index.ts';
import {existingCategories, sameCategory, loadWorkspaces, loadGuides, type Workspace, loadGuideDrafts, createGuide, guideTitleFromBody} from '../storage/index.ts';
import type {Page, PageContext} from './app.ts';
import {GITHUB_URL} from './links.ts';
import {version} from '../../package.json';
import {previewState, thumbnailWell} from './thumbs.ts';
import {makeCollapsible, windowKey} from './collapsed-windows.ts';
import {changelogHeadings, loadChangelog, type Release} from '../domain/changelog.ts';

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

const releaseTitle = ({version, date}: Release) => `${version} (${date})`;
const changelogHash = '#changelog';
let onHomeHistory: ((event: PopStateEvent) => void) | undefined;

// app.ts imports this module before registering its popstate router. Handle the home hash first to keep the portal mounted.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', event => onHomeHistory?.(event));
}

function mountHomeChangelog(root: HTMLElement, releases: Release[]): () => void {
  const latest = releases[0];
  if (!latest) {
    root.querySelector('.news')?.remove();
    return () => {};
  }
  const main = root.querySelector<HTMLElement>('.portal-main')!;
  const toggle = root.querySelector<HTMLAnchorElement>('.news-toggle')!;
  root.querySelector('.news-title')!.textContent = releaseTitle(latest);
  root.querySelector('.news-summary')!.textContent = latest.summary;

  const view = document.createElement('section');
  view.className = 'box changelog';
  view.setAttribute('aria-label', 'changelog');
  view.innerHTML = `
    <header class="changelog-header">
      <h2 tabindex="-1">changelog</h2>
    </header>
    <div class="box-body changelog-releases"></div>`;
  const heading = view.querySelector('h2')!;
  const body = view.querySelector('.changelog-releases')!;
  for (const release of releases) {
    const article = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = releaseTitle(release);
    const summary = document.createElement('p');
    summary.textContent = release.summary;
    article.append(title, summary);
    for (const category of changelogHeadings) {
      const entries = release.sections[category];
      if (!entries) continue;
      const categoryTitle = document.createElement('h4');
      categoryTitle.textContent = category;
      const list = document.createElement('ul');
      for (const entry of entries) {
        const item = document.createElement('li');
        item.textContent = entry;
        list.append(item);
      }
      article.append(categoryTitle, list);
    }
    body.append(article);
  }

  const overview = [...main.children];
  const route = location.pathname + location.search;
  const urlShowsChangelog = () => location.hash === changelogHash;
  // scroll position of the overview, kept across the swap so `see more` and `back` never jump the viewport (the shorter changelog would clamp it)
  let overviewY = 0;
  const showCurrentView = () => {
    const open = urlShowsChangelog();
    const hadFocus = main.contains(document.activeElement);
    if (open !== view.isConnected) {
      const y = window.scrollY;
      if (open) overviewY = y;
      main.replaceChildren(...(open ? [view] : overview));
      const target = open ? y : overviewY;
      window.scrollTo(0, target);
      requestAnimationFrame(() => window.scrollTo(0, target));
    }
    toggle.textContent = open ? 'back' : 'see more';
    toggle.setAttribute('href', open ? route : route + changelogHash);
    toggle.setAttribute('aria-expanded', String(open));
    if (hadFocus && !open) toggle.focus({preventScroll: true});
  };
  const close = () => {
    if (history.state?.homeChangelog) {
      history.back();
    } else {
      history.replaceState(history.state, '', route);
      showCurrentView();
    }
  };
  toggle.onclick = event => {
    event.preventDefault();
    if (urlShowsChangelog()) {
      close();
    } else {
      history.pushState({homeChangelog: true}, '', route + changelogHash);
      showCurrentView();
      heading.focus({preventScroll: true});
    }
  };

  // Handle same-page history before the app's document-wide route renderer.
  const onPopState = (event: PopStateEvent) => {
    if (location.pathname + location.search !== route || view.isConnected === urlShowsChangelog()) return;
    event.stopImmediatePropagation();
    showCurrentView();
  };
  onHomeHistory = onPopState;
  window.addEventListener('hashchange', showCurrentView);
  showCurrentView();
  return () => {
    if (onHomeHistory === onPopState) onHomeHistory = undefined;
    window.removeEventListener('hashchange', showCurrentView);
  };
}

export async function mountHome(ctx: PageContext): Promise<Page> {
  const releases = loadChangelog();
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
      <div class="portal-main" id="home-portal-main">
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
            <div class="table-well"><table class="sunken-table">
              <thead><tr class="table-head"><th scope="col">syntax</th><th scope="col">meaning</th></tr></thead>
              <tbody>
                <tr class="table-row"><td><code>(R U)3</code></td><td>repeat a group of turns a fixed number of times</td></tr>
                <tr class="table-row"><td><code>[R, U]</code></td><td>commutator: expands to R U R' U'</td></tr>
                <tr class="table-row"><td><code>[F: R U]</code></td><td>conjugate: expands to F R U F'</td></tr>
                <tr class="table-row"><td><code class="local">$a = R U</code></td><td>define a local variable inside a sequence</td></tr>
                <tr class="table-row"><td><code class="linked">$sune</code></td><td>reference a saved sequence from your library</td></tr>
              </tbody>
            </table></div>
          </div>
        </section>
      </div>
      <aside class="portal-side">
        <section class="box news" aria-label="news">
          <h2>news</h2>
          <div class="box-body">
            <p class="news-title"></p>
            <p class="news-summary"></p>
            <p class="support"><a href="#changelog" class="news-toggle" aria-controls="home-portal-main">see more</a></p>
          </div>
        </section>
        <section class="box specs" aria-label="specs">
          <h2>specs</h2>
          <div class="box-body">
            <div class="table-well"><table class="sunken-table spec-table">
              <tbody>
                <tr class="table-row"><th class="table-heading" scope="row">version</th><td>v${version}</td></tr>
                <tr class="table-row"><th class="table-heading" scope="row">engine</th><td>Bend + Three.js</td></tr>
                <tr class="table-row"><th class="table-heading" scope="row">offline</th><td>pwa</td></tr>
                <tr class="table-row"><th class="table-heading" scope="row">ads</th><td>none</td></tr>
                <tr class="table-row"><th class="table-heading" scope="row">source</th><td><a href="${GITHUB_URL}" target="_blank" rel="noopener noreferrer">GitHub</a></td></tr>
              </tbody>
            </table></div>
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
  const disposeChangelog = mountHomeChangelog(ctx.root, releases);

  let alive = true;
  void visitorCount().then(count => {
    const out = ctx.root.querySelector<HTMLElement>('.led');
    if (alive && out) out.textContent = led(count);
  });
  return () => { alive = false; disposeChangelog(); renderer.dispose(); };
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
    const grid = document.createElement('div');
    grid.className = 'grid box-body';
    makeCollapsible(heading, grid, windowKey('puzzles', 'category', category), category);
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

/** Banner tones that collection category windows cycle through, in order; each is a token of the active palette. */
export const CATEGORY_TONES = ['green', 'navy', 'burnt', 'blue', 'red'] as const;
export const categoryTone = (index: number) => CATEGORY_TONES[index % CATEGORY_TONES.length]!;

export function mountCollection(ctx: PageContext): Page {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text;
    return e;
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

  const newPuzzle = () => {
    const actions = el('div', 'grid-actions');
    const link = el('a', 'btn');
    link.innerHTML = `${actionIcon('add')}new puzzle`;
    link.href = '/puzzles';
    link.dataset.link = '';
    actions.append(link);
    return actions;
  };

  const windowOf = (title: string, className: string, key: string, list: Workspace[], withActions = false) => {
    const section = el('section', `box ${className}`);
    section.setAttribute('aria-label', title);
    const body = el('div', 'box-body');
    const grid = el('div', 'grid');
    for (const w of list) grid.append(tile(w));
    body.append(grid);
    if (withActions) body.append(newPuzzle());
    const heading = el('h2');
    makeCollapsible(heading, body, key, title);
    section.append(heading, body);
    return section;
  };

  const workspaces = loadWorkspaces();
  if (!workspaces.some(w => w.category)) {
    ctx.root.append(windowOf('collection', 'collection', windowKey('collection', 'single'), workspaces, true));
  } else {
    const names = existingCategories(workspaces);
    names.forEach((name, i) => ctx.root.append(windowOf(name, `collection-category tone-${categoryTone(i)}`, windowKey('collection', 'category', name), workspaces.filter(w => sameCategory(w.category, name)))));
    const rest = workspaces.filter(w => !w.category);
    if (rest.length) ctx.root.append(windowOf('uncategorized', `collection-category tone-${categoryTone(names.length)}`, windowKey('collection', 'uncategorized'), rest));
    ctx.root.append(newPuzzle());
  }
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
  const trigger = document.createElement('button'); trigger.setAttribute('aria-label', 'workspace');
  actions.append(trigger);
  const select = mountDropdown(trigger, workspaces.map(w => ({value:w.id, label:w.name})));
  if (workspaces.some(workspace => workspace.id === selectedGuideWorkspace)) select.value = selectedGuideWorkspace;
  select.onchange = () => { selectedGuideWorkspace = select.value; };
  const button = document.createElement('button'); button.className = 'btn primary'; button.innerHTML = `${actionIcon('add')}new guide`;
  button.addEventListener('click', () => { button.disabled = true; void createGuide(select.value, '# untitled\n\n').then(guide => ctx.navigate(`/guides/${guide.id}?edit=1`)).catch(() => { button.disabled = false; ctx.banner.error('local guide save failed'); }); });
  actions.append(button);
  return () => select.dispose();
}
