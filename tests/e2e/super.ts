// Super 3×3×3 (crazy 0:0): listed with the puzzles, creates a workspace, plays a legal sequence and blocks `R U`.
import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import * as D from '../../src/domain/index.ts';
import {App, NAV, ready, until} from './kit.mts';

const puzzle = D.getPuzzle('super-3x3x3')!;
const physical = (notation: string) => {
  const result = D.compileLibrary([D.composerSource('t', notation)], 't', {catalog: D.defaultCatalog(puzzle)});
  assert.ok(result.ok);
  return D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves);
};

export default async function superCube(page: Page, url: string, errors: string[]) {
  await page.goto(new URL('puzzles', url).href, NAV);
  await ready(page);
  const tile = page.locator('.tile[data-puzzle="super-3x3x3"]');
  assert.equal(await tile.count(), 1, 'the puzzles list shows the super 3×3×3');
  assert.equal(await tile.locator('.tile-name').textContent(), 'super 3×3×3');
  await tile.click();
  await page.waitForURL(/\/puzzles\/super-3x3x3\/setup$/);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), 'my super 3×3×3');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);

  const app = new App(page, url);
  await app.newSequence();

  // a legal sequence plays through and leaves the inner circle apart from the outer ring
  await app.type("U R2 U' R2");
  await app.waitExpansion("U R2 U' R2");
  assert.equal(await app.diagnostic.textContent(), '');
  await page.getByTestId('expanded-turns').locator('button').last().click();
  const state = JSON.parse((await app.cube.getAttribute('data-cube'))!);
  assert.deepEqual(state, JSON.parse(JSON.stringify(puzzle.applyMoves(puzzle.solvedState(), physical("U R2 U' R2")))));
  assert.deepEqual(state.INNER_CORNERS.pieces, [0, 1, 2, 3, 4, 5, 6, 7], 'the inner circle never turned');
  assert.notDeepEqual(state.CORNERS.pieces, [0, 1, 2, 3, 4, 5, 6, 7], 'the outer ring did');

  // R twists the corners off the circle, so a U right after it is blocked
  await app.type('R U');
  await until('blocked move reported', () => app.diagnostic.textContent(), t => /move U at step 2 is blocked: top circle is not aligned/.test(t ?? ''));
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.cube.getAttribute('data-stale'), 'true');
  for (const name of ['Play', 'simplify', 'analytics']) assert.equal(await app.button(name).isDisabled(), true, `${name} is disabled while a turn is blocked`);

  // fixing the sequence clears the error
  await app.type("R R' U");
  await app.waitExpansion("R R' U");
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'false');
  assert.equal(await app.button('simplify').isDisabled(), false);

  // inverse of `U R` is `R' U'`, which is blocked; the toggle must stay usable so the user can undo it
  await app.type('U R');
  await app.waitExpansion('U R');
  const invert = app.button('invert');
  await invert.click();
  await until('blocked inverse reported', () => app.diagnostic.textContent(), t => /blocked/.test(t ?? ''));
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.button('Play').isDisabled(), true, 'playback is off while the inverse is blocked');
  assert.equal(await invert.isDisabled(), false, 'the inverse toggle stays clickable');
  assert.equal(await invert.getAttribute('aria-pressed'), 'true');
  await invert.click();
  await app.waitExpansion('U R');
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.button('Play').isDisabled(), false, 'toggling back recovers playback');
  assert.equal(await invert.getAttribute('aria-pressed'), 'false');
  // and again with simplify on
  await app.button('simplify').click();
  await invert.click();
  await until('blocked inverse reported with simplify', () => app.diagnostic.textContent(), t => /blocked/.test(t ?? ''));
  assert.equal(await invert.isDisabled(), false);
  await invert.click();
  await app.waitExpansion('U R');
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.button('Play').isDisabled(), false);
  assert.equal(await app.button('simplify').isDisabled(), false);
  await app.button('simplify').click();

  // animated playback reaches the end of a legal sequence
  await app.type("U R2 U' R2");
  await app.waitExpansion("U R2 U' R2");
  await app.setSpeed('4×').catch(() => {});
  await app.button('Reset to start').click();
  await app.button('Play').click();
  await until('playback finishes', () => app.step(), s => s === '04/04');
  assert.deepEqual(JSON.parse((await app.cube.getAttribute('data-cube'))!), JSON.parse(JSON.stringify(puzzle.applyMoves(puzzle.solvedState(), physical("U R2 U' R2")))));

  // stickers can be picked, including the inner wedges and petals
  const picked = await app.pickCubeSticker();
  assert.match(picked, /^(CORNERS|INNER_CORNERS|EDGES|INNER_EDGES|CENTERS):\d+\/[UDRLFB]$/);

  // analytics draws overlays for the cumulative effect of `R`
  await app.type('R');
  await app.waitExpansion('R');
  await app.analyticsAtEnd();
  await until('overlay drawn', () => app.overlayKinds(), k => k.length > 0);
  await app.setAnalytics(false);
  await app.page.waitForTimeout(100);
  assert.deepEqual(errors, []);
}
