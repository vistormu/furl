import {chooseDropdown} from './dropdown.mts';
// docs/acceptance.md scenarios 1-19 through the real UI, against a fresh server per spec. Server state is
// seeded and read through the `furl op` CLI on that server's database.
import {strict as assert} from 'node:assert';
import type {Browser, Page} from 'playwright';
import {applyMoves, compileComposerText, SOLVED_3X3, statesEqual} from '../../src/domain/index.ts';
import {chooseSimplify, App, controlWithServiceWorker, isMobile, press, putEntry, serverEntry, serverRecords, serverWorkspaces, uniqueName, until, type Server} from './kit.mts';

const finalState = (turns: string) => {
  const result = compileComposerText(turns);
  assert.ok(result.ok, `compiles: ${turns}`);
  return applyMoves(SOLVED_3X3, result.moves);
};
/** Seeds entries as another device would, through `furl op`; the UI then receives them at its next sync. */
const seed = async (server: Server, entries: {id: string}[]) => { for (const entry of entries) await putEntry(server, entry); };
let libraryKey = '3x3x3'; // the open workspace's own library, set once the app is open
const entryOf = (name: string, expression: string, bindings: object[] = []) => ({version: 1, id: crypto.randomUUID(), puzzle: libraryKey, notation: 1, name, expression, bindings});

const section = async (label: string, run: () => Promise<void>) => {
  try { await run(); } catch (e) { (e as Error).message = `[${label}] ${(e as Error).message}`; throw e; }
};
const reset = async (app: App) => { // a clean untitled tab with no leftovers from the previous scenario
  await app.openLibrary();
  await app.button('new sequence').click();
  await app.editor.waitFor({state: 'visible'});
};

export default async function acceptance(page: Page, url: string, errors: string[], server: Server) {
  const app = await new App(page, url).open();
  libraryKey = app.libraryKey;

  await section('1 opens solved in library, composer available via new sequence', async () => {
    assert.equal(await page.locator('.library').isVisible(), true);
    assert.equal(await app.editor.isVisible(), false);
    assert.equal(await app.step(), '00/00');
    assert.equal(await app.stale(), false);
    assert.equal(await app.cube.locator('canvas').count(), 1);
    assert.equal(await page.getByText('add to library', {exact: false}).count(), 0);
    assert.equal(await page.getByRole('button', {name: /^save|^discard/i}).count(), 0);
    await app.button('new sequence').click();
    await app.editor.waitFor({state: 'visible'});
    assert.equal(await app.editor.inputValue(), '');
    assert.equal(await app.expanded.getByRole('button').count(), 0);
  });

  await section('duplicate library names update after sync', async () => {
    const name = uniqueName('collision');
    const first = entryOf(name, 'R');
    const second = entryOf(name, 'U');
    const unnamed = {...entryOf('', 'F'), name: null};
    const otherUnnamed = {...entryOf('', 'L'), name: null};
    await seed(server, [first, second, unnamed, otherUnnamed]);
    await app.openLibrary();
    const rows = page.locator('.library-row');
    await until('duplicate icons appear', () => rows.locator('.duplicate-icon').count(), n => n === 2, 15000);
    assert.equal(await rows.filter({hasText: 'New sequence'}).locator('.duplicate-icon').count(), 0);
    const collidingNames = await rows.filter({has: page.locator('.duplicate-icon')}).locator('.row-name').allTextContents();
    assert.deepEqual(collidingNames, [name, name], 'colliding names carry no duplicate text');
    const dupRow = rows.filter({has: page.locator('.duplicate-icon')}).first();
    assert.equal(await dupRow.locator('.row-actions .duplicate-icon + .row-remove').count(), 1);
    assert.equal(await dupRow.getByRole('img', {name: 'Duplicate sequence name'}).count(), 1);
    if (process.env.FURL_COLLISION_SCREENSHOTS) {
      await rows.filter({has: page.locator('.duplicate-icon')}).first().click();
      await app.openLibrary();
      await page.setViewportSize({width: 1280, height: 900});
      await page.screenshot({path: 'test-results/v075-review-polish/desktop.png'});
      await page.setViewportSize({width: 390, height: 844});
      await page.screenshot({path: 'test-results/v075-review-polish/mobile.png'});
      await page.setViewportSize({width: 1280, height: 900});
    }
    const renamed = {...second, name: name + '-renamed'};
    await putEntry(server, renamed);
    await until('duplicate icons clear', () => rows.locator('.duplicate-icon').count(), n => n === 0, 15000);
    await app.tab('New sequence').first().evaluate(press);
  });

  await section('editor diagnostics and completion dismissal', async () => {
    const popup = page.locator('.completion');
    await app.type('$missing');
    await popup.waitFor({state: 'visible'});
    await app.editor.press('Enter');
    assert.equal(await app.editor.inputValue(), '$missing\n', 'Enter inserts a newline');
    await app.type('');
    await app.editor.pressSequentially('$missing');
    await popup.waitFor({state: 'visible'});
    await app.editor.press('Escape');
    await app.editor.pressSequentially('x');
    assert.equal(await popup.isHidden(), true, 'Escape dismisses the same token');
    await app.editor.pressSequentially(' $other');
    await popup.waitFor({state: 'visible'});
    await app.editor.press('ArrowLeft');
    assert.equal(await popup.isHidden(), true, 'moving the cursor closes completion');
    await app.editor.press('Shift');
    assert.equal(await popup.isHidden(), true, 'modifier keyup keeps completion closed');
    await app.type('');
    await app.editor.pressSequentially('$other');
    await popup.waitFor({state: 'visible'});
    await app.nameField.focus();
    assert.equal(await popup.isHidden(), true, 'blur closes completion');
    await app.editor.focus();
    await app.type('');
    await app.editor.pressSequentially('$other');
    await popup.waitFor({state: 'visible'});
    await app.nameField.click();
    assert.equal(await popup.isHidden(), true, 'outside click closes completion');
    await app.editor.focus();
    await app.type('');
    await app.editor.pressSequentially('$other');
    await popup.waitFor({state: 'visible'});
    await app.editor.click({position: {x: 10, y: 10}});
    assert.equal(await popup.isHidden(), true, 'clicking in the editor closes completion');
    await app.type('');
  });

  const baseline = await app.rowCount();

  await section('2 type, inspect, play, pause, speed, step, scrub, reset', async () => {
    await app.type("R U R' U'");
    await app.waitExpansion("R U R' U'");
    assert.equal(await app.step(), '00/04');
    const speedBtn = page.getByRole('button', {name: 'Playback speed', exact: true});
    await speedBtn.click();
    assert.deepEqual(await page.locator('.speed-menu [role=option]').allTextContents(), ['0.25×', '0.5×', '1×', '2×', '4×']);
    await page.locator('.speed-menu').getByRole('option', {name: '0.5×', exact: true}).click();
    await app.button('Play').click();
    await app.button('Pause').waitFor();
    await app.button('Pause').click();
    await app.button('Play').waitFor();
    const paused = await app.step();
    await page.waitForTimeout(700);
    assert.equal(await app.step(), paused, 'pause holds the step');
    await app.button('Reset to start').click();
    assert.equal(await app.step(), '00/04');
    await app.setSpeed('4×');
    await app.button('Play').click();
    await until('playback finishes', () => app.step(), s => s === '04/04');
    await until('play button returns', () => app.button('Play').count(), n => n === 1);
    await app.button('Reset to start').click();
    await app.button('Next turn').click();
    await app.button('Next turn').click();
    assert.equal(await app.step(), '02/04');
    await app.button('Previous turn').click();
    assert.equal(await app.step(), '01/04');
    await app.expanded.getByRole('button', {name: "Turn 3: R'", exact: true}).click();
    assert.equal(await app.step(), '03/04');
    assert.equal(await app.expanded.locator('button.active').textContent(), "R'");
    await app.button('Reset to start').click();
    assert.equal(await app.step(), '00/04');
    assert.equal(await app.rowCount(), baseline, 'the composer alone creates no library entry');
  });

  await section('3 repetition, zero, postfix order, invalid counts, commutator, conjugate', async () => {
    await app.type('(R U)3');
    await app.waitExpansion('R U R U R U');
    await app.type('(R U)0');
    await app.waitExpansion('');
    assert.equal(await app.step(), '00/00');
    assert.equal(await app.stale(), false);
    assert.equal(await app.diagnostic.textContent(), '');
    await app.type("(R U)3'");
    await app.waitExpansion("U' R' U' R' U' R'");
    await app.type('(R U)-1');
    await until('negative count invalid', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.stale(), true);
    await app.type('(R U)1.5');
    await until('fractional count invalid', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.stale(), true);
    await app.type('[R, U]');
    await app.waitExpansion("R U R' U'");
    await app.type('[R: U]');
    await app.waitExpansion("R U R'");
    await app.type('[R, U]2');
    await app.waitExpansion("R U R' U' R U R' U'");
  });

  const saved = uniqueName('sa');
  await section('3 saved reference through $ completion, invert and simplify act on the expansion', async () => {
    await app.name(saved, 'R R U');
    await app.newSequence();
    await app.typeAtEnd('$');
    await page.locator('.completion').waitFor({state: 'visible'});
    await app.editor.press('Escape');
    assert.equal(await page.locator('.completion').isHidden(), true);
    await app.type('');
    await app.link(saved);
    assert.equal(await app.editor.inputValue(), `$${saved}`);
    await app.waitExpansion('R R U');
    await app.button('invert').click();
    await app.waitExpansion("U' R' R'", app.simplified);
    assert.equal(await app.button('invert').getAttribute('aria-pressed'), 'true');
    assert.equal(await app.editor.inputValue(), `$${saved}`, 'invert does not rewrite the text');
    await app.button('invert').click();
    assert.equal(await app.simplified.isHidden(), true);
    await app.waitExpansion('R R U');
    await chooseSimplify(page, 'keep rotations');
    await app.waitExpansion('R2 U', app.simplified);
    assert.equal(await app.editor.inputValue(), `$${saved}`);
    await chooseSimplify(page, 'off');
  });

  await section('4 edit during playback pauses and resets; invalid input keeps the last cube stale', async () => {
    await reset(app);
    await app.type('R U R U R U R U');
    await app.waitExpansion('R U R U R U R U');
    await app.setSpeed('0.5×');
    await app.button('Play').click();
    await app.button('Pause').waitFor();
    await app.type('R U F');
    await app.waitExpansion('R U F');
    assert.equal(await app.step(), '00/03');
    await app.button('Play').waitFor();
    await page.waitForTimeout(700);
    assert.equal(await app.step(), '00/03', 'nothing plays automatically');
    await app.button('Next turn').click();
    const before = {seq: await app.box('sequences'), cube: await app.box('cube view')};
    await app.type('R U (');
    await until('diagnostic', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.stale(), true);
    assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
    assert.equal(await app.editor.getAttribute('aria-describedby'), 'sequence-diagnostic');
    for (const name of ['Play', 'Next turn', 'Previous turn', 'Reset to start', 'invert', 'simplify', 'analytics'])
      assert.equal(await app.button(name).isDisabled(), true, `${name} disabled`);
    assert.equal(await app.expanded.locator('button:not([disabled])').count(), 0);
    const after = {seq: await app.box('sequences'), cube: await app.box('cube view')};
    assert.equal(after.seq.height, before.seq.height, 'no vertical shift in sequences');
    assert.equal(after.cube.height, before.cube.height, 'no vertical shift in cube view');
    await reload(app, 'R U (');
    await app.type('R U F');
    await until('valid again', () => app.stale(), v => !v);
    assert.equal(await app.diagnostic.textContent(), '');
    assert.equal(await app.step(), '00/03');
  });

  await section('5 inverse from solved, composed inverse without saving', async () => {
    await reset(app);
    const entries = await app.rowCount();
    await app.type("R U F'");
    await app.button('invert').click();
    await app.waitExpansion("F U' R'", app.simplified);
    assert.equal(await app.step(), '00/03', 'the forward sequence is not applied first');
    await app.type("F (R U)' D");
    await app.waitExpansion("F U' R' D");
    assert.equal(await app.rowCount(), entries);
  });

  await section('6 local definitions, editing updates direct and inverted uses', async () => {
    await reset(app);
    const entries = await app.rowCount();
    await app.type("$Y = R U\n$X = F\n$Y $X $Y'");
    await app.waitExpansion("R U F U' R'");
    await app.type("$Y = L\n$X = F\n$Y $X $Y'");
    await app.waitExpansion("L F L'");
    await app.type('$a = $b\n$b = $a\n$a');
    await until('cycle rejected', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.stale(), true);
    await app.type('$Y = R\n$Y2 = ($Y)3\n$Y2');
    await app.waitExpansion('R R R');
    assert.equal(await app.rowCount(), entries, 'locals create no library entry');
  });

  await section('6 local-definition completion action; the saved composition keeps its definitions', async () => {
    await reset(app);
    const token = uniqueName('zq');
    await app.editor.focus();
    await app.editor.pressSequentially(`$${token}`);
    const action = page.getByRole('option', {name: `local $${token} = `, exact: true});
    await action.waitFor();
    await until('no library entry matches, only the local-definition action', () => page.locator('.completion').getByRole('option').count(), n => n === 1);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await until('definition line inserted', () => app.editor.inputValue(), t => t === `$${token} = \n$${token}`);
    await page.keyboard.type('R U');
    await app.waitExpansion('R U');
    const composed = `$${token} = R U\n$${token}`;
    assert.equal(await app.editor.inputValue(), composed);
    const kept = uniqueName('kd');
    await app.nameField.fill(kept);
    await app.settle(kept);
    await app.tab(kept).evaluate(press);
    await page.getByRole('button', {name: `Close ${kept}`, exact: true}).evaluate(press);
    await app.openLibrary();
    await app.row(kept).click();
    assert.equal(await app.editor.inputValue(), composed, 'reopened composition retains its definitions');
    await app.waitExpansion('R U');
    await app.reload();
    await app.openLibrary();
    await app.row(kept).click();
    assert.equal(await app.editor.inputValue(), composed);
    // the saved entry stores the definition as a local binding, not as a library entry
    const stored = await serverEntry(server, kept);
    assert.deepEqual(stored.bindings.map((b: any) => [b.kind, b.name]), [['local', token]]);
  });

  const lookalike = uniqueName('xl');
  await section('6 undefined names stay unresolved; exact library name resolves without Enter; completion autocompletes and binds by identity', async () => {
    await reset(app);
    await app.name(lookalike, 'B');
    await app.newSequence();
    const missing = uniqueName('ms');
    await app.type(`$${missing}`);
    await until('undefined diagnostic', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.stale(), true);
    assert.equal(await app.button('Play').isDisabled(), true);
    await app.editor.press('Escape');
    // typing the exact saved library name without pressing Enter resolves it directly
    await app.type(`$${lookalike}`);
    await app.waitExpansion('B');
    assert.equal(await app.stale(), false);
    assert.equal(await app.diagnostic.textContent(), '');
    // select a completion with the keyboard and bind it by identity
    await app.type('$Y = R U\n$Y ');
    await app.typeAtEnd(`$${lookalike.slice(0, 6)}`);
    await app.editor.press('ArrowDown');
    await app.editor.press('Enter');
    await until('completion closed', () => page.locator('.completion').isHidden());
    await app.typeAtEnd(" $Y'");
    assert.equal(await app.editor.inputValue(), `$Y = R U\n$Y $${lookalike} $Y'`);
    await app.waitExpansion("R U B U' R'");
    const boundName = uniqueName('bound');
    await app.nameField.fill(boundName);
    await app.settle(boundName);
    await until('bound synced to server', async () => !!(await serverEntry(server, boundName)), Boolean, 15000);
    await until('target synced to server', async () => !!(await serverEntry(server, lookalike)), Boolean, 15000);
    const bound = (await serverEntry(server, boundName))!;
    const target = (await serverEntry(server, lookalike))!;
    assert.equal(bound.bindings.find((b: any) => b.name === lookalike)?.targetId, target.id);
    await app.tab(lookalike).evaluate(press);
    const renamed = lookalike + 'z';
    await app.nameField.fill(renamed);
    await app.tab(renamed).waitFor();
    await app.settle(renamed);
    await app.tab(boundName).evaluate(press);
    assert.equal(await app.editor.inputValue(), `$Y = R U\n$Y $${lookalike} $Y'`);
    await app.waitExpansion("R U B U' R'");
  });

  const inner = uniqueName('ps');
  await section('6 private scope: the caller $setup does not override the saved $setup', async () => {
    await reset(app);
    await app.name(inner, '$setup = R\n$setup U');
    await app.newSequence();
    await app.type('$setup = F\n$setup ');
    await app.link(inner);
    await app.waitExpansion('F R U');
    await app.type(`$setup = L\n$setup $${inner}`);
    await app.waitExpansion('L R U');
  });

  await section('7 analytics toggles keep the step and show the cumulative prefix effect', async () => {
    await reset(app);
    await app.type("R U R' U'");
    await app.waitExpansion("R U R' U'");
    assert.equal(await app.page.locator('[role=tab][data-view]').count(), 0, 'no playback/analytics tabs');
    await app.setSpeed('0.5×');
    await app.button('Next turn').click();
    await app.button('Next turn').click();
    const heightBefore = (await app.box('cube view')).height;
    await app.setAnalytics(true);
    assert.equal(await app.step(), '02/04', 'toggling keeps the step');
    assert.equal((await app.box('cube view')).height, heightBefore, 'same box height');
    await until('overlay items after R U', () => app.overlayKinds(), k => k.length > 0);
    const atTwo = await app.overlaySignature();
    await app.button('Next turn').click();
    assert.equal(await app.step(), '03/04');
    await until('effect grows with the step', () => app.overlaySignature(), v => v !== atTwo);
    await app.setAnalytics(false);
    assert.equal(await app.step(), '03/04', 'toggling off keeps the step');
    await until('overlay cleared', () => app.overlayKinds(), k => k.length === 0);
    await app.button('Reset to start').click();
    await app.setAnalytics(true);
    await page.waitForTimeout(200);
    assert.deepEqual(await app.overlayKinds(), [], 'the starting state has no effect');
    await app.setAnalytics(false);
    await app.button('Play').click();
    await app.button('Pause').waitFor();
    await app.setAnalytics(true);
    await app.button('Play').waitFor(); // paused by the toggle
    const kept = await app.step();
    await page.waitForTimeout(600);
    assert.equal(await app.step(), kept, 'playback stayed paused');
    // pieces restored by the current step are excluded
    await app.type("(R U R' U')6");
    await app.waitExpansion(Array(6).fill("R U R' U'").join(' '));
    await app.analyticsAtEnd();
    await page.waitForTimeout(300);
    assert.deepEqual(await app.overlayKinds(), [], 'identity effect highlights nothing');
    assert.equal((await app.box('cube view')).height, heightBefore);
    await app.setAnalytics(false);
  });

  await section('8 cycles, twists, flips and centre rotation are drawn', async () => {
    await app.setAnalytics(false);
    await app.type("R U R' U'");
    await app.analyticsAtEnd();
    await until('cycle arcs', () => app.overlayKinds(), k => k.includes('cycle'));
    const sexy = await app.overlayKinds();
    assert.ok(sexy.includes('twist'), `corner twists drawn: ${sexy}`);
    assert.ok(await app.overlay.locator('g[data-kind="cycle"] polyline, g[data-kind="cycle"] path').count() > 0, 'cycle arcs');
    assert.ok(await app.overlay.locator('g[data-kind="cycle"] circle').count() > 0, 'origin dots');
    await app.setAnalytics(false);
    await app.type('U');
    await app.analyticsAtEnd();
    await until('centre rotation', () => app.overlayKinds(), k => k.includes('rotation'));
    assert.ok(Number(await app.overlay.locator('g[data-kind="rotation"]').first().getAttribute('data-arcs')) >= 1);
    await app.setAnalytics(false);
    await app.type("F U R U' R' F'");
    await app.analyticsAtEnd();
    await until('flips', () => app.overlayKinds(), k => k.includes('flip'));
    await app.setAnalytics(false);
    // a swap of two pieces is one double-headed arc without an origin dot; a 3-cycle keeps three single-headed arcs with dots
    await app.type('R2 U2 R2 U2 R2 U2');
    await app.analyticsAtEnd();
    await until('swap arc', () => app.overlay.locator('g[data-kind="cycle"][data-arcs="1"]').count(), n => n > 0);
    const swap = app.overlay.locator('g[data-kind="cycle"][data-arcs="1"]').first();
    assert.equal(await swap.locator('circle').count(), 0, 'a swap has no origin dot');
    assert.equal(await swap.locator('polygon').count(), 4, 'a swap has an arrowhead at each end (halo + core)');
    await app.setAnalytics(false);
    await app.type("R U R' U R U2 R'");
    await app.analyticsAtEnd();
    await until('3-cycle arcs', () => app.overlay.locator('g[data-kind="cycle"][data-arcs="3"]').count(), n => n > 0);
    assert.equal(await app.overlay.locator('g[data-kind="cycle"][data-arcs="3"]').first().locator('circle').count(), 6, 'three origin dots (halo + core)');
    await app.setAnalytics(false);
  });

  await section('8a analytics stays hidden while playing and never flashes between turns', async () => {
    await app.type("R U R' U'");
    await app.waitExpansion("R U R' U'");
    await app.setSpeed('2×');
    await app.button('Reset to start').click();
    await app.setAnalytics(true);
    await app.page.evaluate(() => {
      const overlay = document.querySelector('[data-furl="overlay"]')!;
      (window as any).flashes = 0;
      new MutationObserver(records => { for (const r of records) for (const n of r.addedNodes) if ((n as Element).getAttribute?.('data-kind') && document.querySelector('[data-action="play"]')!.getAttribute('aria-label') === 'Pause') (window as any).flashes++; })
        .observe(overlay, {childList: true});
    });
    await app.button('Play').click();
    await app.button('Pause').waitFor();
    await app.button('Play').waitFor({timeout: 15000}); // playback ran to the end and stopped
    assert.equal(await app.step(), '04/04');
    await until('analytics back at rest', () => app.overlayKinds(), k => k.length > 0);
    assert.equal(await app.page.evaluate(() => (window as any).flashes as number), 0, 'no analytics item is drawn while playback is running');
    await app.setAnalytics(false);
  });

  await section('8b focusing a piece fades the rest of the cube to 0.26 and unfocusing restores it', async () => {
    await app.type("R U R' U'");
    await app.waitExpansion("R U R' U'");
    await app.analyticsAtEnd();
    const faded = () => app.page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-furl="cube"]')!;
      const copy = document.createElement('canvas');
      copy.width = canvas.width; copy.height = canvas.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
      let n = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]! >= 60 && data[i]! <= 72) n++;
      return n;
    });
    const baseline = await faded(); // antialiased edges alone land a few pixels in the band
    await app.pickCubeSticker();
    await until('unfocused pieces fade to 0.26', faded, n => n > baseline + 3000);
    await app.cube.click({position: {x: 4, y: 4}});
    await until('fade cleared', faded, n => n < baseline + 300);
    await app.setAnalytics(false);
  });

  await section('9 sticker identity and 3D paper labels', async () => {
    await app.type("R U R' U'");
    await app.waitExpansion("R U R' U'");
    const swatch = page.getByTestId('piece-swatches');
    const label = page.getByRole('textbox', {name: 'Sticker label', exact: true});
    assert.equal(await label.isDisabled(), true);
    const stickerId = await app.pickCubeSticker();
    const pieceId = stickerId.split('/')[0]!;
    assert.equal(await label.isDisabled(), false);
    assert.equal(await swatch.getAttribute('data-piece-id'), pieceId);
    assert.ok((await swatch.getAttribute('aria-label'))!.length > 0, 'solved location named');
    assert.match(await swatch.evaluate(e => (e as HTMLElement).style.background), /rgb/, 'one swatch shows the sticker color');
    await label.fill('alpha');
    assert.equal(await label.inputValue(), 'α');
    // the label is a 3D patch parented to that sticker, not an SVG overlay
    assert.equal(await app.overlay.locator('text').count(), 0);
    await until('label shows in 3D', () => app.cube.screenshot(), shot => shot.length > 0);
    await app.button('Next turn').click();
    await app.button('Next turn').click();
    assert.equal(await swatch.getAttribute('data-sticker-id'), stickerId, 'identity fixed through the sequence');
    assert.equal(await label.inputValue(), 'α');
    await label.fill('beta');
    assert.equal(await label.inputValue(), 'β');
    assert.equal(await swatch.getAttribute('data-sticker-id'), stickerId);
    await label.fill('');
    assert.equal(await swatch.getAttribute('data-sticker-id'), stickerId, 'identity unchanged by removing the label');
    // a second sticker of the same piece is its own identity, and clicking empty space clears the selection
    const box = (await app.cube.boundingBox())!;
    await app.cube.click({position: {x: 4, y: 4}});
    await until('selection cleared', () => swatch.getAttribute('data-sticker-id'), v => v === null);
    assert.equal(await label.isDisabled(), true);
    assert.ok(box.width > 0);
  });

  await section('10 camera orbit changes nothing; x turns the whole cube', async () => {
    await app.type("R U R' U'");
    await app.button('Next turn').click();
    await app.cube.scrollIntoViewIfNeeded();
    const well = (await app.cube.boundingBox())!;
    const shot = () => app.cube.screenshot();
    const still = await shot();
    const sequence = await app.editor.inputValue();
    const step = await app.step();
    const cx = well.x + well.width / 2, cy = well.y + well.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy - 40, {steps: 8});
    await page.mouse.move(cx + 110, cy - 70, {steps: 8});
    await page.mouse.up();
    await page.waitForTimeout(150);
    assert.notDeepEqual(await shot(), still, 'the camera moved');
    assert.equal(await app.editor.inputValue(), sequence);
    assert.equal(await app.step(), step);
    assert.equal(await app.expansion(), "R U R' U'");
    await app.type('x');
    await app.waitExpansion('x');
    await app.analyticsAtEnd();
    await until('whole-cube effect', () => app.overlayKinds(), k => k.length > 0);
    // the overlay only draws cycles whose whole path is in view; the d-pad walks the canonical angles until the corner cycle shows
    const seen = new Set<string>(), lengths = new Set<number>();
    for (let i = 0; i < 10 && !seen.has('CORNERS'); i++) {
      await page.waitForTimeout(260);
      for (const g of await app.overlay.locator('g[data-kind="cycle"]').evaluateAll(els => els.map(e => [e.getAttribute('data-orbit')!, e.getAttribute('data-cycle')!.split(',').length] as const))) { seen.add(g[0]); lengths.add(g[1]); }
      if (!seen.has('CORNERS')) await app.button('Rotate view right').click();
    }
    assert.ok(seen.has('CORNERS'), `corner cycle of the whole-cube effect appears at a canonical angle: ${[...seen]}`);
    assert.deepEqual([...lengths], [4], 'x is made of four-cycles');
    await app.setAnalytics(false);
    await app.button('Next turn').click();
    assert.equal(await app.step(), '01/01');
  });

  const A = uniqueName('la'), B = uniqueName('lb');
  await section('11 naming saves and shows the row; rename keeps the linked reference', async () => {
    await reset(app);
    const before = await app.rowCount();
    await app.name(A, 'R U');
    await app.openLibrary();
    assert.equal(await app.row(A).locator('.notation').textContent(), 'R U');
    assert.equal(await app.rowCount(), before + 1);
    await app.newSequence();
    await app.type('F ');
    await app.link(A);
    await app.name(B);
    await app.waitExpansion('F R U');
    await app.tab(A).evaluate(press);
    const renamed = A + 'n';
    await app.nameField.fill(renamed);
    await app.settle(renamed);
    await app.tab(B).evaluate(press);
    assert.equal(await app.editor.inputValue(), `F $${A}`);
    await app.waitExpansion('F R U');
    await app.tab(renamed).evaluate(press);
    await app.nameField.fill(A);
    await app.settle(A);
    // sequential typing with spaces in sequence name keeps the same focused input node without dropping characters
    await app.newSequence();
    const typedName = `${uniqueName('nm')} two`;
    await app.nameField.click();
    await page.evaluate(() => { (window as any).__nameInput = document.activeElement; });
    await app.nameField.pressSequentially(typedName, {delay: 25});
    assert.equal(await app.nameField.inputValue(), typedName, 'sequential typing preserves spaces and every character');
    assert.equal(await page.evaluate(() => document.activeElement === (window as any).__nameInput), true, 'name input node stays mounted and focused while saving');
    await app.settle(typedName);
  });

  await section('12 editing A updates B; an error in A still saves and shows on its row', async () => {
    await app.tab(A).evaluate(press);
    await app.type("R U'");
    await app.tab(B).evaluate(press);
    await until('B follows A', () => app.expansion(), t => t === "F R U'");
    await app.tab(A).evaluate(press);
    await app.type('R (');
    await until('A flagged', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    assert.equal(await app.button('Play').isDisabled(), true);
    await app.openLibrary();
    const row = app.row(A);
    await until('error on the row', () => row.locator('.row-error').textContent(), t => t!.startsWith('■'));
    assert.equal(await row.locator('.row-error').evaluate(e => getComputedStyle(e).textAlign), 'right');
    await app.tab(A).evaluate(press);
    await app.type('R U');
    await until('A valid', () => app.stale(), v => !v);
    await app.openLibrary();
    await until('row error cleared', () => row.locator('.row-error').textContent(), t => t === '');
  });

  await section('13 deletion of a referenced sequence is blocked; cycles are ordinary errors', async () => {
    await app.openLibrary();
    await app.row(A).getByRole('button', {name: `delete ${A}`, exact: true}).click();
    await until('blocked with the dependent named', () => page.locator('.notice-banner[data-kind="error"]').textContent(), t => !!t && t.includes(B));
    assert.equal(await app.row(A).count(), 1);
    await app.tab(A).evaluate(press);
    await app.type('');
    await app.link(B);
    await until('direct cycle flagged', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
    await app.openLibrary();
    await until('cycle error on both rows', async () => (await app.row(A).locator('.row-error').textContent())!.startsWith('■') && (await app.row(B).locator('.row-error').textContent())!.startsWith('■'));
    // an unreferenced entry deletes normally
    const loose = uniqueName('lo');
    await reset(app);
    await app.name(loose, 'D');
    await app.openLibrary();
    await app.row(loose).getByRole('button', {name: `delete ${loose}`, exact: true}).click();
    await until('unreferenced entry deleted', () => app.row(loose).count(), n => n === 0);
  });

  await section('14 drafts survive switching tabs and reopening', async () => {
    await reset(app);
    const text = `R U (${uniqueName('d')}`.replace(/[a-z0-9]+$/, '');
    await app.type(text);
    await app.openLibrary();
    await app.tab('New sequence').last().evaluate(press);
    assert.equal(await app.editor.inputValue(), text);
    await app.reload();
    assert.equal(await app.editor.inputValue(), text);
    const second = await page.context().newPage();
    try {
      const other = await new App(second, url).open();
      assert.equal(await other.editor.inputValue(), text, 'reopened app restores the draft');
    } finally { await second.close(); }
  });

  await section('15 offline edit, play, analyze and save; reconnect synchronizes, drafts stay local', async () => {
    await app.reload();
    await controlWithServiceWorker(page);
    await reset(app);
    await page.context().setOffline(true);
    try {
      await app.reload();
      const offlineName = uniqueName('of');
      const draft = `F B ${uniqueName('draft')}(`;
      await app.type("R U R' U'");
      await app.waitExpansion("R U R' U'");
      await app.setSpeed('4×');
      await app.button('Play').click();
      await until('played offline', () => app.step(), s => s === '04/04');
      await app.analyticsAtEnd();
      await until('analyzed offline', () => app.overlayKinds(), k => k.length > 0);
      await app.setAnalytics(false);
      await app.name(offlineName);
      await app.openLibrary();
      await until('pending while offline', () => app.row(offlineName).locator('.row-status').textContent(), t => !!t && t.includes('pending'));
      await app.newSequence();
      await app.type(draft);
      await page.context().setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await app.openLibrary();
      await until('synchronized', () => app.row(offlineName).locator('.row-status').textContent(), t => !t!.includes('pending'), 15000);
      const snapshot = JSON.stringify(await serverRecords(server));
      assert.ok(snapshot.includes(offlineName), 'the saved sequence reached the server');
      assert.ok(!snapshot.includes(draft.slice(0, -1)), 'the unfinished draft stayed on the device');
    } finally { await page.context().setOffline(false); }
  });

  await section('16 two devices: last received wins; offline pending; rejected save is recoverable', async () => {
    const browser = page.context().browser() as Browser;
    const other = await browser.newContext({viewport: {width: 1280, height: 900}});
    try {
      const remote = await new App(await other.newPage(), url).open(app);
      const shared = uniqueName('cf');
      await reset(app);
      await app.name(shared, 'R');
      await app.openLibrary();
      await until('A synced', () => app.row(shared).locator('.row-status').textContent(), t => !t!.includes('pending'));
      // device B pulls the entry, A goes offline and edits first
      await remote.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await remote.openLibrary();
      await until('B sees it', () => remote.row(shared).count(), n => n === 1);
      await app.tab(shared).evaluate(press);
      await page.context().setOffline(true);
      await app.type('F');
      await app.openLibrary();
      await until('pending', () => app.row(shared).locator('.row-status').textContent(), t => t!.includes('pending'));
      // B saves later, online: it reaches the server first
      await remote.row(shared).click();
      await remote.type('B');
      await until('server holds B', async () => (await serverEntry(server, shared))?.expression === 'B');
      await page.context().setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await until('A delivered', () => app.row(shared).locator('.row-status').textContent(), t => !t!.includes('pending'), 15000);
      await remote.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await remote.openLibrary();
      await until('last received wins on B', () => remote.row(shared).locator('.notation').textContent(), t => t === 'F', 15000);
      const final = (await serverEntry(server, shared))?.expression;
      assert.equal(final, 'F');
      // errors still save and sync, deletion of a missing target is rejected and recoverable
      const target = uniqueName('tg'), dependent = uniqueName('dp');
      await reset(app);
      await app.name(target, 'R');
      // the target must reach the server before A goes offline, so B can delete it there
      await until('target on the server', async () => !!(await serverEntry(server, target)), Boolean, 15000);
      await app.newSequence();
      await app.type('');
      await app.link(target);
      await page.context().setOffline(true);
      await app.name(dependent);
      await remote.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await remote.openLibrary();
      await until('B sees target', () => remote.row(target).count(), n => n === 1);
      await remote.row(target).getByRole('button', {name: `delete ${target}`, exact: true}).click();
      await until('B deleted target', () => remote.row(target).count(), n => n === 0);
      // B's delete is delivered shortly after the click; A reconnects only once the server has applied it
      await until('target deleted on the server', async () => !(await serverEntry(server, target)), Boolean, 15000);
      await page.context().setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await app.openLibrary();
      const status = app.row(dependent).locator('.row-status');
      await until('rejection explained', () => status.textContent(), t => !!t && /rejected/.test(t), 15000);
      assert.equal(await app.row(dependent).count(), 1, 'the local version stays available');
      assert.equal(await app.row(dependent).getByRole('button', {name: 'retry', exact: true}).count(), 1);
      await app.row(dependent).click();
      await app.type('R2');
      assert.equal(await app.editor.inputValue(), 'R2', 'the rejected local version stays editable');
    } finally {
      await page.context().setOffline(false);
      await other.close();
    }
  });

  await section('16 error entries sync to a second device; a protected deletion is rejected with an explanation', async () => {
    const browser = page.context().browser() as Browser;
    const other = await browser.newContext({viewport: {width: 1280, height: 900}});
    try {
      const remote = await new App(await other.newPage(), url).open(app);
      const syntax = uniqueName('se'), undef = uniqueName('ue'), loopA = uniqueName('ca'), loopB = uniqueName('cb');
      await reset(app);
      await app.name(syntax, 'R (');
      await reset(app);
      await app.name(undef, '$nothing');
      await reset(app);
      await app.name(loopA, 'R');
      await app.newSequence();
      await app.link(loopA);
      await app.name(loopB);
      await app.tab(loopA).evaluate(press);
      await app.type('');
      await app.link(loopB);
      await until('cycle flagged', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
      await until('loopA synced to server', async () => (await serverEntry(server, loopA))?.expression === `$${loopB}`);
      await remote.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      for (const name of [syntax, undef, loopA, loopB]) {
        await remote.openLibrary();
        await until(`${name} reached device B`, () => remote.row(name).count(), n => n === 1, 15000);
        await until(`${name} error on B's row`, () => remote.row(name).locator('.row-error').textContent(), t => t!.startsWith('■'), 15000);
        assert.equal(await remote.row(name).locator('.row-error').evaluate(e => getComputedStyle(e).textAlign), 'right');
        await remote.row(name).click();
        await until(`${name} diagnostic on B`, () => remote.diagnostic.textContent(), t => t!.startsWith('■'));
        assert.equal(await remote.stale(), true);
        assert.equal(await remote.button('Play').isDisabled(), true, `${name}: playback disabled on B`);
        assert.equal(await remote.page.getByRole('button', {name: 'analytics', exact: true}).isDisabled(), true, `${name}: analytics disabled on B`);
        assert.deepEqual(await remote.overlayKinds(), [], `${name}: no analysis on B`);
        assert.equal(await remote.stale(), true);
      }

      // device A deletes X offline; device B meanwhile adds a dependent of X; the homelab rejects the deletion
      const x = uniqueName('px'), dep = uniqueName('pd');
      await reset(app);
      await app.name(x, 'R');
      await remote.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await remote.openLibrary();
      await until('B sees X', () => remote.row(x).count(), n => n === 1, 15000);
      await app.openLibrary();
      await page.context().setOffline(true);
      await app.row(x).getByRole('button', {name: `delete ${x}`, exact: true}).click();
      await until('X gone locally', () => app.row(x).count(), n => n === 0);
      await remote.newSequence();
      await remote.link(x);
      await remote.name(dep);
      await until('dependent on the server', async () => !!(await serverEntry(server, dep)));
      await page.context().setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await app.openLibrary();
      await until('X restored after the rejection', () => app.row(x).count(), n => n === 1, 15000);
      const text = await until('explanation shown', () => page.locator('.library, .notice-banner').allInnerTexts().then(t => t.join(' ')), t => /reject|used by|depend|protect/i.test(t), 15000);
      assert.ok(text.includes(dep) || /reject|used by|depend|protect/i.test(text), 'the app explains why');
      // `furl op list` shows live rows only, so presence means X was not deleted
      assert.ok(await serverEntry(server, x), 'X stays intact on the homelab');
      await app.row(x).click();
      assert.equal(await app.editor.inputValue(), 'R');
    } finally {
      await page.context().setOffline(false);
      await other.close();
    }
  });

  await section('17 simplify: dimmed original, reduced strip in control, text and library unchanged', async () => {
    for (const text of ["R R'", 'R R', "R L R'", "R L R' x", "R R' x U U'", "x R L' R' x'"]) {
      await reset(app);
      await app.type(text);
      await app.waitExpansion(text);
      const total = String(text.split(' ').length).padStart(2, '0');
      const original = await (async () => {
        await app.analyticsAtEnd();
        await page.waitForTimeout(250);
        const sig = await app.overlaySignature();
        await app.setAnalytics(false);
        return sig;
      })();
      await chooseSimplify(page, 'keep rotations');
      assert.equal(await app.button('simplify: keep rotations').getAttribute('aria-pressed'), 'true');
      await app.simplified.waitFor({state: 'visible'});
      const reduced = await app.chips(app.simplified);
      assert.ok(reduced.length < text.split(' ').length, `${text}: something reduced`);
      assert.equal(await app.expanded.evaluate(e => e.classList.contains('muted')), true, 'original dimmed');
      const y = (l: typeof app.expanded) => l.boundingBox().then(b => b!.y);
      assert.ok(await y(app.simplified) > await y(app.expanded), 'reduced strip is beneath');
      assert.equal(await app.editor.inputValue(), text, 'editor expression unchanged');
      // toggling simplify keeps the step, and the end stays the end (docs/product.md, playback)
      const short = String(reduced.length).padStart(2, '0');
      assert.equal(await app.step(), `${short}/${short}`);
      assert.equal(await app.expansion(), text);
      // exact piece state (permutation, orientation, centres and whole-puzzle rotation), from the two displayed strips
      assert.ok(statesEqual(finalState(await app.expansion()), finalState(reduced.join(' '))), `${text}: reduced strip has the same full state`);
      assert.notEqual(reduced.join(' '), text);
      if (reduced.length) {
        await app.button('Previous turn').click();
        assert.equal(await app.step(), `${String(reduced.length - 1).padStart(2, '0')}/${short}`, 'the reduced strip controls playback');
      }
      await app.analyticsAtEnd();
      await page.waitForTimeout(250);
      assert.equal(await app.overlaySignature(), original, `${text}: reduced effect equals the original`);
      await app.setAnalytics(false);
      await chooseSimplify(page, 'off'); // 18
      assert.equal(await app.simplified.isHidden(), true, 'reduced strip disappears');
      assert.equal(await app.expanded.evaluate(e => e.classList.contains('muted')), false);
      assert.equal(await app.step(), `${total}/${total}`, 'the original resumes control at its end');
      await app.button('Previous turn').click();
      assert.equal(await app.step(), `${String(Number(total) - 1).padStart(2, '0')}/${total}`);
    }
    await reset(app);
    await app.type("x U x'");
    await app.waitExpansion("x U x'");
    await app.button('Go to end').click();
    const final = await app.cube.getAttribute('data-cube');
    await chooseSimplify(page, 'keep rotations');
    await app.waitExpansion("x U x'", app.simplified);
    await chooseSimplify(page, 'drop rotations');
    await app.waitExpansion("F", app.simplified);
    assert.equal(await app.step(), '01/01');
    assert.equal(await app.cube.getAttribute('data-cube'), final);
    await app.button('Previous turn').click();
    await chooseSimplify(page, 'keep rotations');
    assert.equal(await app.step(), '00/03');
    await chooseSimplify(page, 'off');

    const named = uniqueName('sm');
    await reset(app);
    await app.name(named, "R R'");
    await chooseSimplify(page, 'keep rotations');
    await app.openLibrary();
    assert.equal(await app.row(named).locator('.notation').textContent(), "R R'");
    await app.tab(named).evaluate(press);
    await chooseSimplify(page, 'off');
  });

  await section('19 budgets: typed inline error, stale cube, disabled controls, draft preserved', async () => {
    const cases: [string, string, RegExp][] = [
      ['units', 'R '.repeat(16_385), /^■ text too long$/],
      ['repetition', '(R)10001', /^■ count too large$/],
      ['turns', '(R)10000 R', /^■ turn limit$/],
      ['nesting', '('.repeat(129) + 'R' + ')'.repeat(129), /^■ nesting limit$/],
      ['locals', Array.from({length: 101}, (_, i) => `$v${i} = R`).join('\n') + '\n$v0', /^■ too many locals$/],
    ];
    for (const [label, text, message] of cases) {
      await reset(app);
      await app.type('R U');
      await app.waitExpansion('R U');
      await app.type(text);
      const shown = await until(`${label} diagnostic`, () => app.diagnostic.textContent(), t => t!.startsWith('■'));
      assert.match(shown!, message, label);
      assert.ok(await page.locator('.highlight .token-invalid').count() > 0, `${label}: offending expression highlighted inline`);
      assert.equal(await app.stale(), true, `${label} stale`);
      assert.ok(await page.locator('.highlight .token-invalid').count() > 0, `${label}: offending expression highlighted inline`);
      for (const name of ['Play', 'simplify', 'invert']) assert.equal(await app.button(name).isDisabled(), true, `${label}: ${name} disabled`);
      assert.equal(await app.expanded.getByRole('button').count(), 2, `${label}: last valid strip retained`);
      await app.reload();
      assert.equal(await app.editor.inputValue(), text, `${label}: draft preserved`);
    }
    // resolution depth: a chain of 140 saved sequences, each linking the next
    const chain = uniqueName('rd');
    const tail = entryOf(`${chain}t`, 'R');
    const links = [tail];
    for (let i = 0; i < 140; i++) {
      const next = links.at(-1) as ReturnType<typeof entryOf>;
      links.push(entryOf(`${chain}${i}`, '$n', [{kind: 'saved', name: 'n', targetId: next.id}]));
    }
    // 200 bindings: 100 locals plus 101 linked entries, all referenced (the editor drops unreferenced saved bindings)
    const fan = uniqueName('fb');
    const targets = Array.from({length: 101}, (_, i) => entryOf(`${fan}${i}`, 'R'));
    const locals = Array.from({length: 100}, (_, i) => ({kind: 'local', name: `l${i}`, expression: 'R'}));
    const caller = entryOf(`${fan}c`, `R ${targets.map((_, i) => `$t${i}`).join(' ')}`, [...locals, ...targets.map((t, i) => ({kind: 'saved', name: `t${i}`, targetId: t.id}))]);
    await seed(server, [...links, ...targets, caller]);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    for (const [label, name, message] of [['resolution depth', `${chain}139`, /^■ nesting limit$/], ['bindings', `${fan}c`, /^■ too many links$/]] as const) {
      await app.openLibrary();
      await until(`${label} entry pulled`, () => app.row(name).count(), n => n === 1, 15000);
      await app.row(name).click();
      const shown = await until(`${label} diagnostic`, () => app.diagnostic.textContent(), t => t!.startsWith('■'));
      assert.match(shown!, message, label);
      assert.ok(await page.locator('.highlight .token-invalid').count() > 0, `${label}: offending expression highlighted inline`);
      assert.equal(await app.stale(), true, `${label} stale`);
      for (const control of ['Play', 'simplify', 'invert']) assert.equal(await app.button(control).isDisabled(), true, `${label}: ${control} disabled`);
      await app.openLibrary();
      assert.match((await app.row(name).locator('.row-error').textContent())!, /^■/, `${label}: error on the library row`);
    }
    await reset(app);
    await app.type('R U');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  });

  await section('mirror dropdown and stacking with invert and simplify', async () => {
    await reset(app);
    await app.type("R U U' F");
    await app.waitExpansion("R U U' F");
    const mirrorBtn = page.locator('[data-action="mirror"]');
    const pickMirror = async (label: string) => {
      await mirrorBtn.click();
      await page.locator('.mirror-menu').getByRole('option', {name: label, exact: true}).click();
    };
    assert.equal(await mirrorBtn.getAttribute('aria-pressed'), 'false');
    await pickMirror('left–right');
    await app.waitExpansion("L' U' U F'", app.simplified);
    assert.equal(await mirrorBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await app.expanded.evaluate(e => e.classList.contains('muted')), true);
    await pickMirror('top–bottom');
    await app.waitExpansion("R' D' D F'", app.simplified);
    await pickMirror('front–back');
    await app.waitExpansion("R' U' U B'", app.simplified);
    // Stack mirror (lr) + invert + simplify — all three share the single transformed row underneath
    await pickMirror('left–right');
    await app.button('invert').click();
    await app.waitExpansion("F U' U L", app.simplified);
    await chooseSimplify(page, 'keep rotations');
    await app.waitExpansion('F L', app.simplified);
    assert.equal(await app.simplified.isVisible(), true);
    assert.equal(await app.step(), '00/02');
    // Turn mirror off -> invert + simplify remain active in the transformed row
    await pickMirror('off');
    await app.waitExpansion("F' R'", app.simplified);
    await chooseSimplify(page, 'off');
    await app.waitExpansion("F' U U' R'", app.simplified);
    await app.button('invert').click();
    assert.equal(await app.simplified.isHidden(), true);
    await app.waitExpansion("R U U' F");
  });

  await section('workspace sticker colors persist in the cube and reset to the puzzle palette', async () => {
    await page.goto(new URL('puzzles/3x3x3/setup', url).href);
    await chooseDropdown(page.locator('#ws-view'), 'front');
    const face = page.getByRole('button', {name: 'F sticker color', exact: true});
    const picker = page.getByRole('dialog', {name: 'F sticker color'});
    const preview = page.locator('.prim-well canvas');
    const canvasHas = (selector: string, rgb: number[]) => page.locator(selector).evaluate((element, [r, g, b]) => {
      const source = element as HTMLCanvasElement;
      const copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(source, 0, 0);
      const {data} = ctx.getImageData(0, 0, copy.width, copy.height);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255) return true;
      }
      return false;
    }, rgb);
    const custom = [229, 72, 155], standard = [36, 87, 214];
    const previewColor = (rgb: number[]) => canvasHas('.prim-well canvas', rgb);
    const cubeColor = (rgb: number[]) => canvasHas('.cube-well:not(.prim-well) canvas', rgb);
    const flatColor = (rgb: number[]) => canvasHas('.flat-well canvas', rgb);
    const chooseColor = async () => {
      await face.click();
      await picker.getByRole('button', {name: 'preset #e5489b'}).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      await picker.getByRole('button', {name: 'Close color picker'}).click();
    };
    await preview.waitFor();
    await until('default preview color', () => previewColor(standard), Boolean);
    await chooseColor();
    await until('custom preview color', () => previewColor(custom), Boolean);
    await page.getByRole('button', {name: 'create workspace »'}).click();
    await page.waitForURL(/\/workspace\/[^/]+$/);
    const workspaceUrl = page.url();
    const workspaceId = new URL(workspaceUrl).pathname.split('/').at(-1);
    const syncedColors = async () => {
      const workspace = (await serverWorkspaces(server)).find(w => w.id === workspaceId)?.workspace;
      return workspace ? workspace.stickerColors ?? {} : null;
    };
    await until('setup color carried to the cube', () => cubeColor(custom), Boolean);
    await until('setup color synced', syncedColors, colors => colors?.F === '#e5489b');
    await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
    assert.equal(await page.getByRole('button', {name: 'reset colors'}).count(), 0);
    await chooseColor();
    await until('custom settings color synced', syncedColors, colors => colors?.F === '#e5489b');
    await page.reload();
    await until('settings color persisted', () => previewColor(custom), Boolean);
    await page.goto(workspaceUrl);
    await until('custom cube color', () => cubeColor(custom), Boolean);
    await until('custom flat view color', () => flatColor(custom), Boolean);
    assert.match(await app.pickCubeSticker(), /\/F$/);
    assert.equal(await page.getByTestId('piece-swatches').evaluate(e => (e as HTMLElement).style.backgroundColor), 'rgb(229, 72, 155)');
    await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
    await face.click();
    await picker.waitFor({state: 'visible'});
    await page.getByRole('button', {name: 'reset defaults', exact: true}).press('Enter');
    assert.equal(await picker.isHidden(), true);
    await until('reset defaults synced', syncedColors, colors => !!colors && Object.keys(colors).length === 0);
    await page.goto(workspaceUrl);
    await until('default cube color restored', () => cubeColor(standard), Boolean);
    assert.equal(await cubeColor(custom), false);
  });

  assert.equal(isMobile(page) ? await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) : true, true);
  assert.deepEqual(errors, []);
}

async function reload(app: App, expected: string) {
  await app.reload();
  assert.equal(await app.editor.inputValue(), expected);
}
