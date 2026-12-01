import * as D from '../domain/index.ts';
import {loadWorkspaces} from '../storage/index.ts';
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
            <article class="card-note"><h3>step through in 3d</h3><p>play, pause, scrub the expanded turn strip, snap camera angles and stick labels on individual stickers.</p></article>
            <article class="card-note"><h3>inspect piece effects</h3><p>toggle analytics to draw permutation cycle arrows and orientation marks up to the current step.</p></article>
            <article class="card-note"><h3>connect an agent</h3><p>an AI agent can connect over MCP to test sequences on private scratch cubes, read live workspaces, or edit them with read and edit access. setup is on the <a href="/agents" data-link>agents</a> page.</p></article>
            <article class="card-note"><h3>invert and simplify</h3><p>preview the full inverse or algebraically reduce a sequence without editing what you wrote.</p></article>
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
            <p class="news-title">v0.4.0 (dec 2026)</p>
            <p>agents connect over MCP to test sequences on scratch cubes, read live workspaces, and create, edit or delete them with read and edit access. new f favicon and home-screen icons, Claude, Codex, Gemini and Cursor vendor marks, and equal-width mobile nav tabs.</p>
            <p class="news-title">v0.3.1 (nov 2026)</p>
            <p>2×2×2, 4×4×4 to 9×9×9, 2×2×3 and 3×3×4 with big-cube layer notation (2R, 3Rw), super and mixup 3×3×3, playback that keeps its step while you edit, installed apps that update, and home-screen icons.</p>
            <p class="muted-note">puzzles shipped: ${D.PUZZLES.map(p => p.name).join(', ')}.</p>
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
      link.append(thumbnailWell(puzzle, puzzle.defaultView, puzzle.defaultBackground));
      const name = document.createElement('span');
      name.className = 'tile-name';
      name.textContent = puzzle.name;
      link.append(name);
      grid.append(link);
    }
  }
}

export function mountCollection(ctx: PageContext): Page {
  ctx.root.innerHTML = `<section class="box collection" aria-label="collection"><h2>collection</h2><div class="box-body"><div class="grid"></div><div class="grid-actions"><a class="btn" href="/puzzles" data-link>+ new puzzle</a></div></div></section>`;
  const grid = ctx.root.querySelector('.grid')!;
  for (const workspace of loadWorkspaces()) {
    const puzzle = D.getPuzzle(workspace.puzzleId)!;
    const link = document.createElement('a');
    link.className = 'tile';
    link.href = `/workspace/${workspace.id}`;
    link.dataset.link = '';
    link.dataset.workspace = workspace.id;
    link.append(thumbnailWell(puzzle, workspace.defaultView, workspace.background));
    const row = document.createElement('span');
    row.className = 'tile-row';
    const name = document.createElement('span');
    name.className = 'tile-name';
    name.textContent = workspace.name;
    const tag = document.createElement('span');
    tag.className = 'tile-tag';
    tag.textContent = puzzle.name;
    row.append(name, tag);
    link.append(row);
    grid.append(link);
  }
}

export function mountNotFound(ctx: PageContext): Page {
  ctx.root.innerHTML = `<section class="box" aria-label="not found"><h2>not found</h2><div class="box-body"><p><a href="/" data-link>back to home</a></p></div></section>`;
}
