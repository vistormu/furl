// Mixup 3×3×3: listed with the puzzles, creates a workspace, plays a legal 45° sequence, blocks `m U m`, recovers a blocked inverse,
// picks stickers (including those of a ridge standing in a centre slot) and draws analytics.
import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import * as D from '../../src/domain/index.ts';
import {App, NAV, ready, until} from './kit.mts';

const puzzle = D.getPuzzle('mixup-3x3x3')!;
const physical = (notation: string) => {
  const result = D.compileLibrary([D.composerSource('t', notation)], 't', {catalog: D.defaultCatalog(puzzle)});
  assert.ok(result.ok);
  return D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves);
};
const expected = (notation: string) => JSON.parse(JSON.stringify(puzzle.applyMoves(puzzle.solvedState(), physical(notation))));

export default async function mixupCube(page: Page, url: string, errors: string[]) {
  await page.goto(new URL('puzzles', url).href, NAV);
  await ready(page);
  const tile = page.locator('.tile[data-puzzle="mixup-3x3x3"]');
  assert.equal(await tile.count(), 1, 'the puzzles list shows the mixup 3×3×3');
  assert.equal(await tile.locator('.tile-name').textContent(), 'mixup 3×3×3');
  await tile.click();
  await page.waitForURL(/\/puzzles\/mixup-3x3x3\/setup$/);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), 'my mixup 3×3×3');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);

  const app = new App(page, url);
  await app.newSequence();

  // a legal sequence of 45° turns plays through and leaves centres and edges in each other's slots on the way
  await app.type("m' R U R' U' m'");
  await app.waitExpansion("m' R U R' U' m'");
  assert.equal(await app.diagnostic.textContent(), '');
  await page.getByTestId('expanded-turns').locator('button').last().click();
  const state = JSON.parse((await app.cube.getAttribute('data-cube'))!);
  assert.deepEqual(state, expected("m' R U R' U' m'"));
  assert.notDeepEqual(state.MIDDLES.pieces, Array.from({length: 18}, (_, i) => i), 'the middles moved');

  // `m U m` is blocked: the U turn swings the ridge standing in the U centre across the m axis
  await app.type('m U m');
  await until('blocked move reported', () => app.diagnostic.textContent(), t => /m is blocked at step 3: an edge blocks the slice/.test(t ?? ''));
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.cube.getAttribute('data-stale'), 'true');
  for (const name of ['Play', 'simplify', 'analytics']) assert.equal(await app.button(name).isDisabled(), true, `${name} is disabled while a turn is blocked`);

  // fixing the sequence clears the error, and so does a turn that brings the ridge back
  await app.type("m U U' m");
  await app.waitExpansion("m U U' m");
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'false');
  assert.equal(await app.button('simplify').isDisabled(), false);

  // the inverse of `m m e` is `e' m' m'`, which is blocked; the toggle must stay usable so the user can undo it
  await app.type('m m e');
  await app.waitExpansion('m m e');
  const invert = app.button('invert');
  await invert.click();
  await until('blocked inverse reported', () => app.diagnostic.textContent(), t => /blocked/.test(t ?? ''));
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.button('Play').isDisabled(), true, 'playback is off while the inverse is blocked');
  assert.equal(await invert.isDisabled(), false, 'the inverse toggle stays clickable');
  assert.equal(await invert.getAttribute('aria-pressed'), 'true');
  await invert.click();
  await app.waitExpansion('m m e');
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.button('Play').isDisabled(), false, 'toggling back recovers playback');
  assert.equal(await invert.getAttribute('aria-pressed'), 'false');

  // animated playback of the 45° turns reaches the end of a legal sequence
  await app.type("m' R U R' U' m'");
  await app.waitExpansion("m' R U R' U' m'");
  await app.setSpeed('4×').catch(() => {});
  await app.button('Reset to start').click();
  await app.button('Play').click();
  await until('playback finishes', () => app.step(), s => s === '06/06');
  assert.deepEqual(JSON.parse((await app.cube.getAttribute('data-cube'))!), expected("m' R U R' U' m'"));

  // a single 45° turn puts an edge ridge in the U centre; its stickers can be picked like any other
  await app.type('m');
  await app.waitExpansion('m');
  await page.getByTestId('expanded-turns').locator('button').last().click();
  const picked = await app.pickCubeSticker();
  assert.match(picked, /^(CORNERS|MIDDLES):\d+\/[UDRLFB]$/);
  assert.deepEqual(JSON.parse((await app.cube.getAttribute('data-cube'))!), expected('m'));

  // the picked sticker belongs to a corner `m` leaves alone; while it is locked, analytics hides every other path,
  // so clicking the same sticker again unlocks it before analytics draws what `m` turned
  const box = (await app.cube.boundingBox())!;
  await app.cube.click({position: {x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5)}});
  await until('selection cleared', () => page.getByTestId('piece-swatches').getAttribute('data-sticker-id'), id => id === null);
  await app.analyticsAtEnd();
  await until('overlay drawn', () => app.overlayKinds(), k => k.length > 0);
  await app.setAnalytics(false);
  await app.page.waitForTimeout(100);
  assert.deepEqual(errors, []);
}
