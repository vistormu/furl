// Flat view: the orange-header box below cube view unfolds all six faces (`U` / `L F R B` / `D`) from the live scene, follows playback,
// staleness, labels and analytics (cross-face cycle arrows, focus synced from cube view), stays read-only and fits desktop and phone widths.
// It covers a plain 3×3×3 (animated playback frames, reset, simplify, labels, hover and click focus), the bandaged pocket cube (open
// paths), the super 3×3×3, the shape-shifting 2×3×4, 3×4×5 and mixup, in-app navigation that remounts the view, and a browser that refuses
// the flat view's WebGL context. With FURL_FLAT_SHOTS=<dir>
// it also saves screenshots of the flat view for review.
import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import type {Page} from 'playwright';
import * as D from '../../src/domain/index.ts';
import {App, chooseSimplify, NAV, ready, until} from './kit.mts';

/** The analysis cube view draws for `notation` on `puzzle` from solved, through the default workspace setup. */
function analysisOf(id: string, notation: string): D.PuzzleAnalysis {
  const puzzle = D.getPuzzle(id)!;
  const result = D.compileLibrary([D.composerSource('t', notation)], 't', {catalog: D.defaultCatalog(puzzle)});
  assert.ok(result.ok);
  return D.analyzeMovesEffect(puzzle, D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves));
}

type Rect = {x: number; y: number; w: number; h: number};
const shots = process.env.FURL_FLAT_SHOTS;
if (shots) mkdirSync(shots, {recursive: true});

async function shoot(page: Page, name: string) {
  if (!shots) return;
  await page.locator('.box.flat').screenshot({path: join(shots, `${name}.png`)});
}

async function open(page: Page, url: string, puzzle: string) {
  await page.goto(new URL(`puzzles/${puzzle}/setup`, url).href, NAV);
  await ready(page);
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);
  const app = new App(page, url);
  await app.newSequence();
  return app;
}

const flat = (page: Page) => page.getByTestId('flat-well');
const panels = async (page: Page) => JSON.parse((await flat(page).getAttribute('data-panels'))!) as Record<string, Rect>;

/** The colour the flat view drew at a point of its canvas (CSS px). */
async function pixel(page: Page, x: number, y: number): Promise<[number, number, number, number]> {
  return page.evaluate(([x, y]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-furl="flat"]')!;
    const k = canvas.width / canvas.clientWidth;
    const probe = document.createElement('canvas');
    probe.width = probe.height = 1;
    const ctx = probe.getContext('2d')!;
    ctx.drawImage(canvas, Math.round(x! * k), Math.round(y! * k), 1, 1, 0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data] as [number, number, number, number];
  }, [x, y]);
}
const near = (c: readonly number[], hex: number) => Math.abs(c[0]! - (hex >> 16)) < 40 && Math.abs(c[1]! - ((hex >> 8) & 255)) < 40 && Math.abs(c[2]! - (hex & 255)) < 40;
/** The seam width the flat view reports for its faces: the stroke of its seam outlines. */
const seamWidth = (page: Page) => page.evaluate(() => Number(document.querySelector('[data-furl="flat-seams"] rect')!.getAttribute('stroke-width')));
const centre = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const;

async function toEnd(page: Page) {
  await page.getByTestId('expanded-turns').locator('button').last().click();
}
async function analytics(app: App, on: boolean) {
  const button = app.button('analytics');
  if ((await button.getAttribute('aria-pressed')) !== String(on)) await button.click();
}
const flatItems = (page: Page, selector = 'g') => page.locator(`[data-furl="flat-overlay"] ${selector}`).count();

/** Canvas pixels matching a test: the paper of a label patch, or the 0.26 alpha of a faded piece. */
async function countPixels(page: Page, kind: 'paper' | 'faded'): Promise<number> {
  return page.evaluate(kind => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-furl="flat"]')!;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);
    const d = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (kind === 'paper' ? d[i + 3]! > 250 && Math.abs(d[i]! - 247) < 8 && Math.abs(d[i + 1]! - 242) < 8 && Math.abs(d[i + 2]! - 228) < 8 : d[i + 3]! > 40 && d[i + 3]! < 100) n++;
    }
    return n;
  }, kind);
}

/** Every cycle arrow on the net has length (no home and destination drawn on one spot). */
async function arrowsHaveLength(page: Page, what: string) {
  const short = await page.evaluate(() => [...document.querySelectorAll('[data-furl="flat-overlay"] g[data-kind="cycle"] polyline')].filter(line => {
    const pts = line.getAttribute('points')!.trim().split(/\s+/).map(p => p.split(',').map(Number));
    const a = pts[0]!, b = pts[pts.length - 1]!;
    return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) < 2;
  }).length);
  assert.equal(short, 0, `${what}: no zero-length arrows`);
}

async function noOverflow(page: Page, what: string) {
  const {scroll, client, right, width} = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
    right: document.querySelector('.box.flat')!.getBoundingClientRect().right,
    width: window.innerWidth,
  }));
  assert.ok(scroll <= client, `${what}: no horizontal overflow (${scroll} > ${client})`);
  assert.ok(right <= width, `${what}: the flat view box fits the viewport`);
}

export default async function flatView(page: Page, url: string, errors: string[]) {
  // track live ResizeObserver targets, so a remount can check the old wells are no longer observed
  await page.addInitScript(() => {
    const Native = window.ResizeObserver;
    const live = new Map<ResizeObserver, Set<Element>>();
    window.ResizeObserver = class extends Native {
      observe(target: Element, options?: ResizeObserverOptions) {
        if (!live.has(this)) live.set(this, new Set());
        live.get(this)!.add(target);
        super.observe(target, options);
      }
      unobserve(target: Element) { live.get(this)?.delete(target); super.unobserve(target); }
      disconnect() { live.delete(this); super.disconnect(); }
    };
    (window as unknown as {observed: (el: Element) => boolean}).observed = el => [...live.values()].some(set => set.has(el));
  });
  const desktop = page.viewportSize()!.width >= 700;
  const tag = desktop ? 'desktop' : 'phone';

  // ---- 3×3×3: placement, chrome, faces ----
  let app = await open(page, url, '3x3x3');
  const box = page.locator('.box.flat');
  assert.equal(await box.locator('h2').textContent(), 'flat view');
  assert.equal(await box.locator('h2').evaluate(h => getComputedStyle(h).backgroundColor), 'rgb(240, 138, 0)', 'the flat view header is orange');
  assert.equal(await box.locator('.box-body').evaluate(b => b.textContent!.trim()), '', 'no filler text in the flat view');
  const cubeBox = (await page.locator('.box.cube').boundingBox())!, flatBox = (await box.boundingBox())!;
  assert.ok(flatBox.y >= cubeBox.y + cubeBox.height, 'flat view sits below cube view');
  assert.equal(await page.locator('.box.cube + .box.flat').count(), 1, 'flat view directly follows cube view');
  assert.equal(await flat(page).evaluate(w => getComputedStyle(w).pointerEvents), 'none', 'flat view is read-only');
  assert.equal(await flat(page).locator('button, input, [tabindex]').count(), 0, 'flat view has no controls');
  assert.equal(await flat(page).evaluate(w => w.style.background), await app.cube.evaluate(w => w.style.background), 'the well matches the workspace background');
  await until('flat view laid out', () => flat(page).getAttribute('data-panels'), Boolean);
  const p = await panels(page);
  // cross layout: U over F, L F R B left to right on one row, D under F, all faces the same size on a cube
  assert.ok(p.U!.x === p.F!.x && p.D!.x === p.F!.x && p.U!.y < p.F!.y && p.D!.y > p.F!.y, 'U above and D below F');
  assert.ok(p.L!.x < p.F!.x && p.F!.x < p.R!.x && p.R!.x < p.B!.x, 'L F R B in order');
  assert.ok(['L', 'R', 'B'].every(f => p[f]!.y === p.F!.y), 'middle row aligned');
  assert.ok(Object.values(p).every(r => Math.abs(r.w - p.F!.w) <= 1 && Math.abs(r.h - p.F!.h) <= 1), 'shared scale: every cube face the same size');
  const well = (await flat(page).boundingBox())!;
  assert.ok(p.B!.x + p.B!.w <= well.width && p.D!.y + p.D!.h <= well.height, 'the cross fits its well');
  assert.ok(p.F!.x - (p.L!.x + p.L!.w) <= 2 && p.F!.y - (p.U!.y + p.U!.h) <= 2, 'the faces sit tight together, a 1px gap apart');
  assert.ok(p.U!.y <= 12 && well.height - (p.D!.y + p.D!.h) <= 12, 'only a small clean margin above and below the cross');
  assert.ok(Math.abs(p.L!.x - (well.width - (p.B!.x + p.B!.w))) <= 1, 'the cross is centred in its well');
  await noOverflow(page, `${tag} 3x3x3`);
  // solved colours: yellow top, blue front, red right, white bottom, green back, orange left
  const colours: Record<string, number> = {U: 0xf2c200, F: 0x2457d6, R: 0xd8342c, D: 0xf4f4f4, B: 0x1e9e4a, L: 0xf08a00};
  for (const [face, hex] of Object.entries(colours)) {
    const c = await until(`${face} panel drawn`, () => pixel(page, ...centre(p[face]!)), c => near(c, hex));
    assert.ok(near(c, hex), `${face} centre is its colour`);
  }
  await shoot(page, `${tag}-3x3x3-solved`);

  // playback: after R the U panel's right column shows the front colour (blue)
  await app.type('R');
  await app.waitExpansion('R');
  await toEnd(page);
  const u = p.U!, step = u.w / 3;
  await until('U right column turned blue', () => pixel(page, u.x + step * 2.5, u.y + step * 1.5), c => near(c, 0x2457d6));
  await until('U left column still yellow', () => pixel(page, u.x + step * 0.5, u.y + step * 1.5), c => near(c, 0xf2c200));
  const uRight = () => pixel(page, u.x + step * 2.5, u.y + step * 1.5);

  // animated playback: at a quarter speed, sample every frame. The net is tight, so the R layer swinging past the front panel's edge is
  // clipped at that edge: every seam pixel between faces stays empty in every frame, the cross is never relaid, and the frames do animate.
  await page.getByRole('button', {name: 'Playback speed', exact: true}).click();
  await page.getByRole('option', {name: '0.25×', exact: true}).click();
  await app.button('Reset to start').click();
  await until('reset shows solved', uRight, c => near(c, 0xf2c200));
  const f = p.F!, s = f.w / 3, seam = (await seamWidth(page)), gap = 1;
  // one probe in the middle of each gap run (U/F, F/D, L/F, F/R, R/B) at three spots along it, and just outside the cross
  const gaps: [number, number][] = [];
  for (const t of [0.17, 0.5, 0.83]) {
    gaps.push([f.x + f.w * t, f.y - gap], [f.x + f.w * t, f.y + f.h]);
    gaps.push([f.x - gap, f.y + f.h * t], [f.x + f.w, f.y + f.h * t], [p.R!.x + p.R!.w, f.y + f.h * t]);
  }
  assert.equal(seam, 3, 'a 3px dark seam separates the faces');
  assert.equal(p.F!.y - (p.U!.y + p.U!.h), gap, 'U sits one 1px gap above F; the seam overlaps the faces\' own outer strokes');
  assert.equal(p.R!.x - (p.F!.x + p.F!.w), gap, 'R sits one 1px gap right of F');
  for (const [x, y] of gaps) assert.equal((await pixel(page, x, y))[3], 0, 'the canvas is empty in the gaps at rest');
  // the seam is drawn on the overlay, dark, centred on the gap and thicker than a sticker line
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-furl="flat-seams"] rect')].map(r => [r.getAttribute('stroke'), r.getAttribute('stroke-width')])),
    Array(6).fill(['#1a1a2e', String(seam)]), 'six dark seam outlines, one per face');
  assert.deepEqual(await page.evaluate(() => { const r = document.querySelectorAll('[data-furl="flat-seams"] rect')[1]!; return ['x', 'y', 'width', 'height'].map(k => Number(r.getAttribute(k))); }),
    [f.x - gap / 2, f.y - gap / 2, f.w + gap, f.h + gap], 'the F seam outline is centred on the gap around the panel');
  await page.evaluate(({gaps, inside}) => {
    const w = window as unknown as {flatFrames?: {turning?: string; gap: number; inside: string; panels?: string}[]};
    const canvas = document.querySelector<HTMLCanvasElement>('[data-furl="flat"]')!, well = canvas.parentElement!;
    const k = canvas.width / canvas.clientWidth;
    const one = document.createElement('canvas');
    one.width = one.height = 1;
    const ctx = one.getContext('2d', {willReadFrequently: true})!;
    const read = (x: number, y: number) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.drawImage(canvas, Math.round(x * k), Math.round(y * k), 1, 1, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    w.flatFrames = [];
    const tick = () => {
      w.flatFrames!.push({turning: well.dataset.turning, gap: Math.max(...gaps.map(([x, y]) => read(x!, y!)[3]!)), inside: inside.map(([x, y]) => read(x!, y!).join(',')).join('|'), panels: well.dataset.panels});
      if (w.flatFrames!.length < 600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, {gaps, inside: [[f.x + f.w - 2, f.y + 2], [f.x + f.w - 2, f.y + f.h / 2], [p.U!.x + p.U!.w - 2, p.U!.y + p.U!.h - 2]]});
  await app.button('Play').click();
  await until('played to the end', async () => [await app.step(), await flat(page).getAttribute('data-turning')] as const, ([step, turning]) => step === '01/01' && turning === 'false', 15000);
  const frames = await page.evaluate(() => (window as unknown as {flatFrames: {turning?: string; gap: number; inside: string; panels?: string}[]}).flatFrames);
  const turning = frames.filter(fr => fr.turning === 'true');
  assert.ok(turning.length >= 5, 'the flat view drew the turn frame by frame');
  assert.ok(new Set(turning.map(fr => fr.inside)).size >= 3, 'the animated frames differ: the turn plays inside the panels');
  assert.equal(Math.max(...frames.map(fr => fr.gap)), 0, 'no frame bleeds across a face border into the seams');
  assert.equal(new Set(frames.map(fr => fr.panels)).size, 1, 'the cross stays tight and is not relaid during playback');
  await until('end shows R', uRight, c => near(c, 0x2457d6));
  await page.getByRole('button', {name: 'Playback speed', exact: true}).click();
  await page.getByRole('option', {name: '1×', exact: true}).click();

  // reset and go to end
  await app.button('Reset to start').click();
  await until('reset to solved', uRight, c => near(c, 0xf2c200));
  await app.button('Go to end').click();
  await until('back at the end', uRight, c => near(c, 0x2457d6));

  // simplify: R R plays as R2, so one step back from the end is solved, not R
  await app.type('R R');
  await app.waitExpansion('R R');
  await toEnd(page);
  await until('R R shows the bottom colour on top', uRight, c => near(c, 0xf4f4f4));
  await chooseSimplify(page, 'keep rotations');
  await until('simplified strip', () => app.simplified.isVisible(), Boolean);
  await app.button('Go to end').click();
  await until('simplified end', () => app.step(), v => v === '01/01');
  await until('R2 at the end', uRight, c => near(c, 0xf4f4f4));
  await app.button('Previous turn').click();
  await until('one simplified step back is solved', uRight, c => near(c, 0xf2c200));
  await chooseSimplify(page, 'off');

  // sticker labels: a paper patch appears on the net
  await app.cube.scrollIntoViewIfNeeded();
  const cubeCanvas = (await app.cube.locator('canvas').boundingBox())!;
  const middle = {x: cubeCanvas.x + cubeCanvas.width / 2, y: cubeCanvas.y + cubeCanvas.height / 2};
  const paper = await countPixels(page, 'paper');
  await page.mouse.click(middle.x, middle.y);
  const label = page.getByRole('textbox', {name: 'Sticker label', exact: true});
  await until('a sticker is selected', () => label.isEnabled(), Boolean);
  await label.fill('A');
  await until('label patch on the net', () => countPixels(page, 'paper'), n => n > paper + 20);
  await label.fill('');
  await until('label patch gone', () => countPixels(page, 'paper'), n => n <= paper + 5);
  await app.cube.scrollIntoViewIfNeeded();
  const again = (await app.cube.locator('canvas').boundingBox())!;
  await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2);
  await until('selection cleared', () => label.isEnabled(), v => !v);

  // analytics: an E slice cycles the four side centres, which no single cube view angle shows; the flat view draws it across the panels
  await app.type('E');
  await app.waitExpansion('E');
  await toEnd(page);
  await analytics(app, true);
  await until('centre cycle on the net', () => flatItems(page, 'g[data-kind="cycle"][data-orbit="CENTERS"]'), n => n === 1);
  await app.type("R U R' U'");
  await app.waitExpansion("R U R' U'");
  await toEnd(page);
  await until('cycles on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 2);
  const cubeCycles = await app.overlay.locator('g[data-kind="cycle"]').count();
  assert.ok(await flatItems(page, 'g[data-kind="cycle"]') >= cubeCycles, 'the net shows at least every cycle cube view shows');
  await until('orientation marks on the net', () => flatItems(page, 'g[data-kind="twist"]'), n => n >= 1);
  await arrowsHaveLength(page, '3x3x3');
  await shoot(page, `${tag}-3x3x3-analytics`);
  if (desktop) {
    // hover in cube view previews a cycle on the net and fades the rest of the net's pieces
    await app.cube.scrollIntoViewIfNeeded();
    const faded = await countPixels(page, 'faded');
    const at = (await app.cube.locator('canvas').boundingBox())!;
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await until('hover preview synced', async () => [await flatItems(page, 'g[data-focused="true"]'), await flatItems(page, 'g[data-focused="false"]')] as const, ([f, d]) => f >= 1 && d >= 1);
    await until('hover fades the net', () => countPixels(page, 'faded'), n => n > faded * 3 + 500);
    await page.mouse.move(at.x + 4, at.y + 4);
    await until('hover cleared', () => flatItems(page, 'g[data-focused="true"]'), n => n === 0);
  }
  // click-locked focus in cube view isolates the same cycle on the net
  await app.cube.scrollIntoViewIfNeeded();
  const cube = (await app.cube.locator('canvas').boundingBox())!;
  await page.mouse.click(cube.x + cube.width / 2, cube.y + cube.height / 2);
  await until('focus synced', async () => [await flatItems(page, 'g[data-focused="true"]'), await flatItems(page, 'g[data-focused="false"]')] as const, ([f, d]) => f >= 1 && d === 0);
  await shoot(page, `${tag}-3x3x3-focused`);
  await page.mouse.click(cube.x + cube.width / 2, cube.y + cube.height / 2);
  await analytics(app, false);
  await until('overlay cleared', () => flatItems(page), n => n === 0);

  // invalid notation dims the flat view in place
  const before = (await flat(page).boundingBox())!.height;
  await app.type('R Q');
  await until('flat view dimmed', () => flat(page).getAttribute('data-stale'), s => s === 'true');
  assert.equal((await flat(page).boundingBox())!.height, before, 'dimming keeps the height');
  await app.type('R');
  await until('flat view clear', () => flat(page).getAttribute('data-stale'), s => s === 'false');

  // ---- pocket cube: fused blocks, open paths ----
  app = await open(page, url, 'pocket-cube');
  await app.type("D L' F'");
  await app.waitExpansion("D L' F'");
  await toEnd(page);
  await analytics(app, true);
  await until('pocket cube arrows on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 1);
  // open paths: every block moved to a footprint no piece calls home is drawn as exactly the path the analysis gives, with one arrow
  // fewer than its stops, single heads and an origin dot (not as a closed swap with heads at both ends)
  const expectedPaths = analysisOf('pocket-cube', "D L' F'").cycles.filter(c => c.cycle.length >= 2);
  assert.ok(expectedPaths.some(c => c.open && c.cycle.length === 2), 'the sequence has a two-stop open path');
  await until('every pocket path on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n === expectedPaths.length);
  const drawn = await page.evaluate(() => [...document.querySelectorAll<SVGGElement>('[data-furl="flat-overlay"] g[data-kind="cycle"]')].map(g => ({
    cycle: g.dataset.cycle!, arcs: Number(g.dataset.arcs), heads: g.querySelectorAll('polygon').length / 2, dots: g.querySelectorAll('circle').length / 2,
  })));
  assert.deepEqual(drawn.map(g => g.cycle).sort(), expectedPaths.map(c => c.cycle.join(',')).sort(), 'the net draws exactly the analysed paths');
  for (const c of expectedPaths) {
    const g = drawn.find(d => d.cycle === c.cycle.join(','))!;
    if (c.open) assert.deepEqual([g.arcs, g.heads, g.dots], [c.cycle.length - 1, c.cycle.length - 1, c.cycle.length - 1], `open path ${g.cycle}: n-1 single-headed arrows, each with an origin dot`);
    else if (c.cycle.length === 2) assert.deepEqual([g.arcs, g.heads, g.dots], [1, 2, 0], `swap ${g.cycle}: one double-headed arrow`);
    else assert.deepEqual([g.arcs, g.heads, g.dots], [c.cycle.length, c.cycle.length, c.cycle.length], `cycle ${g.cycle} closes`);
  }
  await arrowsHaveLength(page, 'pocket-cube');
  await noOverflow(page, `${tag} pocket-cube`);
  await shoot(page, `${tag}-pocket-analytics`);

  // ---- super 3×3×3: inner circles ----
  app = await open(page, url, 'super-3x3x3');
  await app.type("U R2 U' R2");
  await app.waitExpansion("U R2 U' R2");
  await toEnd(page);
  await analytics(app, true);
  await until('super arrows on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 1);
  await shoot(page, `${tag}-super-analytics`);

  // ---- 2×3×4: a quarter L turn makes the left layer stick out; the panels grow so nothing is clipped ----
  app = await open(page, url, '2x3x4');
  await until('2x3x4 laid out', () => flat(page).getAttribute('data-panels'), Boolean);
  const solved = await panels(page);
  assert.ok(solved.F!.w !== solved.F!.h, '2x3x4 faces keep their true aspect ratio');
  await app.type('L');
  await app.waitExpansion('L');
  await toEnd(page);
  // the net is sized for the furthest reach from the start: the turned layer sticks out inside the same panels, nothing shrinks or jumps
  const grown = await panels(page);
  assert.deepEqual(grown, solved, '2x3x4 panels and scale are identical before and after L');
  // the rendered shape: on U the turned left layer sticks out past the rest at the top, the top right corner of the panel stays empty
  await until('overhang drawn on U', () => pixel(page, grown.U!.x + 3, grown.U!.y + 3), c => c[3] > 200);
  assert.equal((await pixel(page, grown.U!.x + grown.U!.w - 3, grown.U!.y + 3))[3], 0, 'no geometry beside the overhang');
  assert.ok(grown.D!.y + grown.D!.h <= (await flat(page).boundingBox())!.height, 'the grown cross still fits its well');
  await analytics(app, true);
  await noOverflow(page, `${tag} 2x3x4`);
  await arrowsHaveLength(page, '2x3x4');
  await shoot(page, `${tag}-2x3x4-L`);

  // ---- 3×4×5: E swaps middles across the cross; every arrow has length ----
  app = await open(page, url, '3x4x5');
  await app.type('E');
  await app.waitExpansion('E');
  await toEnd(page);
  await analytics(app, true);
  await until('3x4x5 arrows on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 1);
  await arrowsHaveLength(page, '3x4x5');
  await shoot(page, `${tag}-3x4x5-E`);

  // ---- mixup: a 45° slice ----
  app = await open(page, url, 'mixup-3x3x3');
  await until('mixup laid out', () => flat(page).getAttribute('data-panels'), Boolean);
  const mixupSolved = await panels(page);
  await app.type("m'");
  await app.waitExpansion("m'");
  await toEnd(page);
  assert.deepEqual(await panels(page), mixupSolved, 'mixup panels and scale are identical before and after m\'');
  await analytics(app, true);
  await until('mixup arrows on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 1);
  await noOverflow(page, `${tag} mixup`);
  await shoot(page, `${tag}-mixup-m`);

  // ---- in-app navigation remounts the view: one flat canvas each time, drawn, the old one released ----
  type Held = {flat: HTMLCanvasElement; flatWell: Element; cube: HTMLCanvasElement; cubeWell: Element; gl: (WebGLRenderingContext | null)[]};
  for (let i = 0; i < 4; i++) {
    // keep hold of this mount's canvases, contexts and wells, then leave through the app's own navigation
    await page.evaluate(() => {
      const flat = document.querySelector<HTMLCanvasElement>('[data-furl="flat"]')!, cube = document.querySelector<HTMLCanvasElement>('[data-furl="cube"]')!;
      const context = (c: HTMLCanvasElement) => (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
      (window as unknown as {held: Held}).held = {flat, flatWell: flat.parentElement!, cube, cubeWell: cube.parentElement!, gl: [context(flat), context(cube)]};
    });
    await page.locator('a[data-tab="collection"]').click();
    await page.locator('.box.collection .tile').first().waitFor();
    assert.equal(await page.locator('[data-furl="flat"]').count(), 0, 'leaving the workspace removes the flat view');
    const released = await until('old renderers released', () => page.evaluate(() => {
      const w = window as unknown as {held: Held; observed: (el: Element) => boolean};
      return {
        lost: w.held.gl.map(gl => gl?.isContextLost() ?? false),
        observed: [w.observed(w.held.flatWell), w.observed(w.held.cubeWell)],
        attached: [w.held.flat.isConnected, w.held.cube.isConnected],
      };
    }), r => r.lost.every(Boolean) && !r.observed.some(Boolean));
    assert.deepEqual(released, {lost: [true, true], observed: [false, false], attached: [false, false]}, 'flat and cube WebGL contexts lost, wells no longer observed');
    await page.locator('.box.collection .tile').nth(i % 3).click();
    await page.locator('.sequences').waitFor();
    await ready(page);
    assert.equal(await page.locator('[data-furl="flat"]').count(), 1, 'one flat view per mount');
    assert.ok(await page.evaluate(() => (window as unknown as {observed: (el: Element) => boolean}).observed(document.querySelector('[data-testid="flat-well"]')!)),
      'the tracker sees the new mount observe its well (so the release check above is not vacuous)');
    await until('remounted flat view drawn', async () => {
      const raw = await flat(page).getAttribute('data-panels');
      if (!raw) return 0;
      const f = (JSON.parse(raw) as Record<string, Rect>).F!;
      return (await pixel(page, ...centre(f)))[3];
    }, a => a > 200);
  }

  // ---- phone width ----
  if (desktop) {
    await page.setViewportSize({width: 390, height: 844});
    await until('relaid for the phone', async () => (await flat(page).boundingBox())!.width, w => w < 390);
    await noOverflow(page, 'phone mixup');
    const width = (await flat(page).boundingBox())!.width;
    await until('the cross fits a phone', async () => { const p = await panels(page); return p.B!.x + p.B!.w; }, right => right <= width);
    await shoot(page, 'phone-mixup-m');
  }
  // ---- a browser that refuses the flat view a WebGL context: the workspace still works ----
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      return this.dataset.furl === 'flat' ? null : (get as (...a: unknown[]) => unknown).apply(this, args);
    } as typeof get;
  });
  await page.reload(NAV);
  await ready(page);
  await page.locator('.sequences').waitFor();
  await until('flat view marked unavailable', () => flat(page).getAttribute('data-unavailable'), v => v === 'true');
  assert.equal(await page.locator('[data-furl="flat"]').count(), 0);
  assert.equal(await page.locator('[data-furl="cube"]').count(), 1, 'cube view still mounted');
  app = new App(page, url);
  await app.newSequence();
  const shown = await app.cube.getAttribute('data-cube');
  await app.type('R');
  await app.waitExpansion('R');
  await toEnd(page);
  await until('cube view still plays', () => app.cube.getAttribute('data-cube'), v => v !== shown);
  assert.deepEqual(errors, []);
}
