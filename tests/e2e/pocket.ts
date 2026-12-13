// Pocket Cube (bandaged 3×3×3): listed with the puzzles, creates a workspace, plays a legal sequence, blocks `U` from solved,
// recovers a blocked inverse, plays back, picks stickers and draws analytics.
import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import * as THREE from 'three';
import * as D from '../../src/domain/index.ts';
import {canonicalUp, nearestCanonicalPose, stepPose} from '../../src/renderer/camera.ts';
import {App, chooseSimplify, NAV, ready, until} from './kit.mts';

const puzzle = D.getPuzzle('pocket-cube')!;
const physical = (notation: string) => {
  const result = D.compileLibrary([D.composerSource('t', notation)], 't', {catalog: D.defaultCatalog(puzzle)});
  assert.ok(result.ok);
  return D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves);
};
const expected = (notation: string) => JSON.parse(JSON.stringify(puzzle.applyMoves(puzzle.solvedState(), physical(notation))));

export default async function pocketCube(page: Page, url: string, errors: string[]) {
  await page.goto(new URL('puzzles', url).href, NAV);
  await ready(page);
  const tile = page.locator('.tile[data-puzzle="pocket-cube"]');
  assert.equal(await tile.count(), 1, 'the puzzles list shows the Pocket Cube');
  assert.equal(await tile.locator('.tile-name').textContent(), 'pocket cube');
  await tile.click();
  await page.waitForURL(/\/puzzles\/pocket-cube\/setup$/);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), 'my pocket cube');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);

  const app = new App(page, url);
  await app.newSequence();

  // a legal sequence moves the blocks and unlocks F
  await app.type("D L' F'");
  await app.waitExpansion("D L' F'");
  assert.equal(await app.diagnostic.textContent(), '');
  await page.getByTestId('expanded-turns').locator('button').last().click();
  assert.deepEqual(JSON.parse((await app.cube.getAttribute('data-cube'))!), expected("D L' F'"));

  // U would split the L and B blocks, so it is blocked from solved
  await app.type('U');
  await until('blocked move reported', () => app.diagnostic.textContent(), t => t === '■ blocked move');
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.cube.getAttribute('data-stale'), 'true');
  for (const name of ['Play', 'simplify', 'analytics']) assert.equal(await app.button(name).isDisabled(), true, `${name} is disabled while a turn is blocked`);

  // fixing the sequence clears the error
  await app.type("L B' U");
  await app.waitExpansion("L B' U");
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'false');

  // the inverse of `D L'` is `L D'`, blocked at its second turn; the toggle stays usable to undo it
  await app.type("D L'");
  await app.waitExpansion("D L'");
  const invert = app.button('invert');
  await invert.click();
  await until('blocked inverse reported', () => app.diagnostic.textContent(), t => /blocked/.test(t ?? ''));
  assert.equal(await app.button('Play').isDisabled(), true, 'playback is off while the inverse is blocked');
  assert.equal(await invert.isDisabled(), false, 'the inverse toggle stays clickable');
  assert.equal(await invert.getAttribute('aria-pressed'), 'true');
  await invert.click();
  await app.waitExpansion("D L'");
  assert.equal(await app.diagnostic.textContent(), '');
  assert.equal(await app.button('Play').isDisabled(), false, 'toggling back recovers playback');
  assert.equal(await invert.getAttribute('aria-pressed'), 'false');

  // animated playback reaches the end of a legal sequence
  await app.type("L B' U' B L'");
  await app.waitExpansion("L B' U' B L'");
  await app.setSpeed('4×').catch(() => {});
  await app.button('Reset to start').click();
  await app.button('Play').click();
  await until('playback finishes', () => app.step(), s => s === '05/05');
  assert.deepEqual(JSON.parse((await app.cube.getAttribute('data-cube'))!), expected("L B' U' B L'"));

  await app.type("L' x y B'");
  await app.waitExpansion("L' x y B'");
  await app.button('Go to end').click();
  const final = await app.cube.getAttribute('data-cube');
  await chooseSimplify(page, 'keep rotations');
  await app.waitExpansion("x y B2", app.simplified);
  assert.equal(await app.step(), '03/03');
  await chooseSimplify(page, 'drop rotations');
  await app.waitExpansion("L2 x y", app.simplified);
  assert.equal(await app.step(), '03/03');
  assert.equal(await app.cube.getAttribute('data-cube'), final);
  await chooseSimplify(page, 'off');
  await app.type("L B' U' B L'");
  await app.waitExpansion("L B' U' B L'");
  await app.button('Go to end').click();

  // stickers of fused blocks are still picked one cubie at a time
  const picked = await app.pickCubeSticker();
  assert.match(picked, /^(CORNERS|EDGES|CENTERS):\d+\/[UDRLFB]$/);

  // analytics draws the cycles of the commutator-like sequence
  await app.analyticsAtEnd();
  await until('overlay drawn', () => app.overlayKinds(), k => k.length > 0);
  const orbits = () => app.overlay.locator('g[data-kind="cycle"]').evaluateAll(els => els.map(e => e.getAttribute('data-orbit')));
  assert.ok((await orbits()).every(o => o === 'PIECES'), 'cycles run over physical pieces, not cubie orbits');
  await app.setAnalytics(false);

  // clicking the picked sticker again clears the selection, which would otherwise keep only its own paths
  const well = (await app.cube.boundingBox())!;
  await app.cube.click({position: {x: Math.round(well.width / 2), y: Math.round(well.height / 2)}});
  await until('selection cleared', () => app.page.getByTestId('piece-swatches').getAttribute('data-sticker-id'), id => id === null);

  // D moves four physical pieces (one corner, the 2×2×1 D block and two 1×1×2 blocks), not nine cubies: one arrow each, none wrapping back.
  // From the UFR corner most of the D layer is hidden, so the view is stepped down (presses counted with the renderer's own d-pad step)
  // until the camera is below the cube and the D face shows.
  await app.type('D');
  await app.waitExpansion('D');
  await app.analyticsAtEnd();
  const start = new THREE.Vector3(...D.getView(puzzle, puzzle.defaultView).direction);
  let pose = nearestCanonicalPose(start, canonicalUp(start));
  let presses = 0;
  while (pose.direction.y > -0.5) { pose = stepPose(pose.direction, pose.up, 'down'); presses++; }
  assert.ok(presses > 0 && presses <= 4, `the D face is a few d-pad steps away (${presses})`);
  for (let i = 0; i < presses; i++) await app.button('Rotate view down').click();
  const arrows = () => app.overlay.locator('g[data-kind="cycle"]').evaluateAll(els => els.map(e => `${e.getAttribute('data-orbit')}:${e.getAttribute('data-arcs')}`));
  const shown = await until('four block-level arrows', arrows, a => a.length === 4);
  assert.deepEqual(shown, ['PIECES:1', 'PIECES:1', 'PIECES:1', 'PIECES:1'], 'D draws four single-step arrows once the D face shows');
  await app.setAnalytics(false);
  await app.page.waitForTimeout(100);
  assert.deepEqual(errors, []);
}
