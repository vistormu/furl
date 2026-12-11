// Flat view: the orange-header box below cube view unfolds all six faces (`U` / `L F R B` / `D`) from the live scene, follows playback,
// staleness, labels and analytics (cross-face cycle arrows, focus synced from cube view), stays read-only and fits desktop and phone widths.
// It covers a plain 3×3×3, the bandaged pocket cube, the super 3×3×3 and the shape-shifting 2×3×4 and mixup. With FURL_FLAT_SHOTS=<dir>
// it also saves screenshots of the flat view for review.
import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import type {Page} from 'playwright';
import {App, NAV, ready, until} from './kit.mts';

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
const centre = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const;

async function toEnd(page: Page) {
  await page.getByTestId('expanded-turns').locator('button').last().click();
}
async function analytics(app: App, on: boolean) {
  const button = app.button('analytics');
  if ((await button.getAttribute('aria-pressed')) !== String(on)) await button.click();
}
const flatItems = (page: Page, selector = 'g') => page.locator(`[data-furl="flat-overlay"] ${selector}`).count();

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
  await shoot(page, `${tag}-3x3x3-analytics`);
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
  // the turned layer now reaches further along z: the U panel (x by z) gets deeper relative to its width
  await until('panels grew for the overhang', async () => (await panels(page)).U!.h / (await panels(page)).U!.w, r => r > solved.U!.h / solved.U!.w + 0.05);
  const grown = await panels(page);
  assert.ok(grown.D!.y + grown.D!.h <= (await flat(page).boundingBox())!.height, 'the grown cross still fits its well');
  await analytics(app, true);
  await noOverflow(page, `${tag} 2x3x4`);
  await shoot(page, `${tag}-2x3x4-L`);

  // ---- mixup: a 45° slice ----
  app = await open(page, url, 'mixup-3x3x3');
  await app.type("m'");
  await app.waitExpansion("m'");
  await toEnd(page);
  await analytics(app, true);
  await until('mixup arrows on the net', () => flatItems(page, 'g[data-kind="cycle"]'), n => n >= 1);
  await noOverflow(page, `${tag} mixup`);
  await shoot(page, `${tag}-mixup-m`);

  // ---- phone width ----
  if (desktop) {
    await page.setViewportSize({width: 390, height: 844});
    await until('relaid for the phone', async () => (await flat(page).boundingBox())!.width, w => w < 390);
    await noOverflow(page, 'phone mixup');
    const width = (await flat(page).boundingBox())!.width;
    await until('the cross fits a phone', async () => { const p = await panels(page); return p.B!.x + p.B!.w; }, right => right <= width);
    await shoot(page, 'phone-mixup-m');
  }
  assert.deepEqual(errors, []);
}
