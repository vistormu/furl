import {assertRaisedAction, chooseDropdown, controlStyle} from './dropdown.mts';
import {strict as assert} from 'node:assert';
import type {Locator, Page} from 'playwright';
import {App, chooseSimplify, furlOp, NAV, serverEntry, settledPose, type Server, until} from './kit.mts';

const turnsText = async (embed: Locator) => (await embed.locator('.turns button').allTextContents()).join(' ');

async function scrollToLiveWell(well: Locator) {
  // Sync may replace the embed nodes while the guide is open. Resolve the well again on each probe.
  await until('cube well renders live', () => well.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight) element.scrollIntoView({block: 'center'});
    return element.querySelector('canvas') !== null;
  }));
}

export default async function guides(page: Page, url: string, errors: string[], server: Server) {
  const consoleErrors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' || /too many active webgl contexts/i.test(message.text())) consoleErrors.push(message.text());
  });
  await page.addInitScript(() => {
    const losses: string[] = [];
    Reflect.set(window, 'unexpectedWebGLLosses', losses);
    const watched = new WeakSet<HTMLCanvasElement>();
    const retired = new WeakSet<HTMLCanvasElement>();
    // Listen directly so offscreen canvases are covered. Three.js explicitly releases retired contexts.
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas: HTMLCanvasElement, args) {
        const gl = Reflect.apply(target, canvas, args) as WebGLRenderingContext | WebGL2RenderingContext | null;
        if (gl && /^webgl/.test(String(args[0])) && !watched.has(canvas)) {
          watched.add(canvas);
          const extension = gl.getExtension('WEBGL_lose_context');
          if (extension) {
            const loseContext = extension.loseContext.bind(extension);
            extension.loseContext = () => { retired.add(canvas); loseContext(); };
          }
          canvas.addEventListener('webglcontextlost', event => {
            if (!retired.has(canvas)) losses.push((event as WebGLContextEvent).statusMessage);
          });
        }
        return gl;
      },
    });
  });
  const app = await new App(page, url).open();
  const workspacePath = new URL(page.url()).pathname;
  const workspaceId = workspacePath.split('/').at(-1)!;
  await app.newSequence();
  const sune = "R U R' U R U2 R'";
  await app.name('Sune', sune);
  await until('saved Sune reaches SQLite', () => serverEntry(server, 'Sune'), entry => entry?.expression === sune);

  // regression 0046: sticker labels survive workspace -> guide -> workspace and a reload
  const stickerLabel = page.getByRole('textbox', {name: 'Sticker label', exact: true});
  const paperPixels = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-furl="flat"]');
    if (!canvas) return 0;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);
    const d = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 250 && Math.abs(d[i]! - 247) < 8 && Math.abs(d[i + 1]! - 242) < 8 && Math.abs(d[i + 2]! - 228) < 8) n++;
    return n;
  });
  const cubeShot = async () => { await app.cube.scrollIntoViewIfNeeded(); return app.cube.locator('canvas').screenshot(); };
  const deselect = async () => {
    await app.cube.click({position: {x: 4, y: 4}});
    await until('selection cleared', () => page.getByTestId('piece-swatches').getAttribute('data-sticker-id'), v => v === null);
  };
  const bare = await paperPixels();
  const bareShot = await cubeShot();
  const stickerId = await app.pickCubeSticker();
  await stickerLabel.fill('alpha');
  assert.equal(await stickerLabel.inputValue(), 'α');
  // labels live in the synced workspace record (0065)
  const storedLabels = async () => {
    const labels = (await furlOp(server, ['get', 'workspaces', workspaceId])).workspace?.stickerLabels;
    return labels ? JSON.stringify(labels) : null;
  };
  await until('label persisted', storedLabels, v => v !== null && JSON.parse(v)[stickerId] === 'α');
  await until('label patch on the net', paperPixels, n => n > bare + 20);
  await deselect();
  const labelledShot = await cubeShot();
  assert.ok(!labelledShot.equals(bareShot), 'the label is drawn on the cube');
  // labels are drawn on mount, before any sticker is selected
  const drawnOnMount = async (what: string) => {
    await until(`${what}: label patch on the net`, paperPixels, n => n > bare + 20);
    await until(`${what}: label drawn on the cube`, cubeShot, shot => shot.equals(labelledShot));
    assert.equal(await stickerLabel.isDisabled(), true);
    assert.equal(await app.pickCubeSticker(), stickerId);
    await until(`${what}: label in the input`, () => stickerLabel.inputValue(), v => v === 'α');
    await deselect();
  };

  const nav = page.getByRole('navigation', {name: 'Main navigation'});
  const guidesLink = nav.getByRole('link', {name: 'guides', exact: true});
  await guidesLink.click();
  await chooseDropdown(page.getByRole('button', {name: 'workspace', exact: true}), workspaceId);
  await app.button('new guide').click();
  await assertRaisedAction(page.getByRole('button', {name: 'delete guide', exact: true}));
  await assertRaisedAction(page.getByRole('button', {name: 'upload image', exact: true}));
  const editor = page.getByRole('textbox', {name: 'Guide markdown'});
  await editor.fill('# Draft\n\n```player\n');
  await editor.press('$');
  const suggestion = page.getByRole('option', {name: /\$Sune/});
  await suggestion.waitFor();
  await editor.press('Escape');
  await suggestion.waitFor({state: 'hidden'});
  await editor.press('Backspace');
  await editor.press('$');
  await editor.press('ArrowDown');
  await editor.press('Enter');
  assert.ok((await editor.inputValue()).endsWith('$Sune'));
  const body = "# Sune guide\n\n```player\n$sune'\n---\n$sune\n```\n\n```result\n$sune\n```\n";
  await editor.fill(body);
  const guidePath = new URL(page.url()).pathname;
  const guideId = guidePath.split('/').at(-1)!;
  const collectionLink = nav.getByRole('link', {name: 'collection', exact: true});
  await collectionLink.click();
  await page.waitForURL(u => u.pathname === workspacePath);
  await guidesLink.click();
  await page.waitForURL(u => u.pathname === guidePath && u.search === '?edit=1');
  assert.equal(await editor.inputValue(), body);
  await app.tab('read').click();

  const player = page.locator('.guide-embed.embed-player');
  const result = page.locator('.guide-embed.embed-result');
  for (const embed of [player, result]) {
    assert.equal(await embed.getAttribute('aria-label'), 'cube view');
    assert.equal(await embed.getByRole('heading', {name: 'cube view', exact: true}).count(), 1);
    const toggle = embed.getByRole('button', {name: 'Show viewer', exact: true});
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.getAttribute('title'), 'Show viewer');
    assert.equal(await toggle.textContent(), '');
    assert.equal((await embed.getByLabel('Expanded turns').locator('button').allTextContents()).join(' '), sune);
    assert.equal(await embed.locator('.guide-well, canvas, .well-still').count(), 0);
  }
  await player.getByRole('button', {name: 'Show viewer', exact: true}).click();
  const step = player.getByLabel('Playback step');
  const playerWell = player.getByLabel('Cube view');
  await scrollToLiveWell(playerWell);
  const start = await playerWell.locator('[data-cube]').getAttribute('data-cube');
  assert.ok(start, 'the player renders its setup state');
  assert.equal(await step.textContent(), '00/07');
  // d-pad: reset view returns the embed camera to the workspace default view after stepping
  const guideHome = await settledPose(page, playerWell);
  await player.getByRole('button', {name: 'Rotate view right', exact: true}).click();
  assert.notEqual(await settledPose(page, playerWell), guideHome, 'the embed d-pad moves the camera');
  await player.getByRole('button', {name: 'Reset view', exact: true}).click();
  assert.equal(await settledPose(page, playerWell), guideHome, 'reset view returns the embed to the default view');
  for (const [action, counter] of [['Next turn', '01/07'], ['Go to end', '07/07'], ['Reset to start', '00/07']]) {
    await player.getByRole('button', {name: action, exact: true}).click();
    assert.equal(await step.textContent(), counter);
    await until(`cube state after ${action}`, () => playerWell.locator('[data-cube]').getAttribute('data-cube'),
      state => !!state && (counter === '00/07' ? state === start : state !== start));
  }
  const playerTurns = player.getByLabel('Expanded turns');
  await playerTurns.getByRole('button', {name: /^Turn 3:/}).click();
  assert.equal(await step.textContent(), '03/07');
  assert.match((await playerTurns.locator('.active').getAttribute('aria-label'))!, /^Turn 3:/);
  await player.getByRole('button', {name: 'Previous turn', exact: true}).click();
  assert.equal(await step.textContent(), '02/07');
  assert.match((await playerTurns.locator('.active').getAttribute('aria-label'))!, /^Turn 2:/);
  await player.getByRole('button', {name: 'Hide viewer', exact: true}).click();
  await playerTurns.getByRole('button', {name: /^Turn 4:/}).click();
  assert.equal(await step.textContent(), '04/07');
  assert.match((await playerTurns.locator('.active').getAttribute('aria-label'))!, /^Turn 4:/);
  // copy: the strip icon copies the displayed sequence; turn buttons still scrub instead of copying
  const stubClipboard = () => page.evaluate(() => {
    const copied: string[] = [];
    Reflect.set(window, 'copied', copied);
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async (text: string) => { copied.push(text); }}});
  });
  await stubClipboard();
  const copiedText = () => page.evaluate(() => (Reflect.get(window, 'copied') as string[]).at(-1));
  await player.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await copiedText(), sune);
  assert.equal(await player.getByRole('button', {name: 'Copied'}).count(), 1);
  await playerTurns.getByRole('button', {name: /^Turn 2:/}).click();
  assert.equal(await step.textContent(), '02/07');
  assert.equal(await page.evaluate(() => (Reflect.get(window, 'copied') as string[]).length), 1);
  await playerTurns.click({position: {x: 2, y: 2}});
  assert.equal(await page.evaluate(() => (Reflect.get(window, 'copied') as string[]).length), 1, 'blank strip does not copy');
  await player.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await page.evaluate(() => (Reflect.get(window, 'copied') as string[]).length), 2);
  await playerTurns.getByRole('button', {name: /^Turn 4:/}).click();
  // the unified viewer: player opens at 0 with analytics off; toggling analytics keeps the step
  const analyticsToggle = (embed: Locator) => embed.getByRole('button', {name: 'analytics', exact: true});
  assert.equal(await analyticsToggle(player).getAttribute('aria-pressed'), 'false');
  assert.equal(await player.locator('g[data-kind]').count(), 0);
  await analyticsToggle(player).click();
  assert.equal(await analyticsToggle(player).getAttribute('aria-pressed'), 'true');
  assert.equal(await step.textContent(), '04/07');
  await player.locator('g[data-kind]').first().waitFor({state: 'attached'});
  await analyticsToggle(player).click();
  await player.locator('g[data-kind]').first().waitFor({state: 'detached'});
  await result.getByRole('button', {name: 'Show viewer', exact: true}).click();
  const canvas = result.locator('canvas');
  await scrollToLiveWell(result.getByLabel('Cube view'));
  // result opens at the end with analytics on, and its turn strip scrubs like the player's
  const resultStep = result.getByLabel('Playback step');
  assert.equal(await resultStep.textContent(), '07/07');
  assert.equal(await analyticsToggle(result).getAttribute('aria-pressed'), 'true');
  // the Sune is already minimal, so the default drop-rotations keeps its seven turns; scrub the simplified strip first
  assert.equal(await result.locator('.simplify-btn .dropdown-value').textContent(), 'simplify: drop rotations');
  const simplifiedTurns = result.getByLabel('Simplified turns');
  await simplifiedTurns.getByRole('button', {name: /^Turn 3:/}).click();
  assert.equal(await resultStep.textContent(), '03/07');
  assert.match((await simplifiedTurns.locator('.active').getAttribute('aria-label'))!, /^Turn 3:/);
  assert.equal(await analyticsToggle(result).getAttribute('aria-pressed'), 'true');
  await simplifiedTurns.getByRole('button', {name: /^Turn 7:/}).click();
  assert.equal(await resultStep.textContent(), '07/07');
  // then clear it to scrub the raw strip
  await chooseSimplify(result, 'off');
  assert.equal(await resultStep.textContent(), '07/07');
  const resultTurns = result.getByLabel('Expanded turns');
  await resultTurns.getByRole('button', {name: /^Turn 3:/}).click();
  assert.equal(await resultStep.textContent(), '03/07');
  assert.equal(await analyticsToggle(result).getAttribute('aria-pressed'), 'true');
  await analyticsToggle(result).click();
  assert.equal(await resultStep.textContent(), '03/07');
  await result.locator('g[data-kind]').first().waitFor({state: 'detached'});
  await analyticsToggle(result).click();
  await result.getByRole('button', {name: 'Go to end', exact: true}).click();
  assert.equal(await resultStep.textContent(), '07/07');
  // analytics draws the effect of the played prefix relative to each embed's own start: the player (setup sune') and the
  // result (no setup) play the same main turns, so at every step, and after the same transform, they draw the same overlay
  const overlay = (embed: Locator) => embed.locator('[data-furl="overlay"] g[data-kind]').evaluateAll(groups => groups
    .map(g => [(g as HTMLElement).dataset.kind, (g as HTMLElement).dataset.orbit, (g as HTMLElement).dataset.cycle ?? (g as HTMLElement).dataset.piece].join(':'))
    .sort().join('|'));
  const seek = async (embed: Locator, k: number) => {
    if (k === 0) await embed.getByRole('button', {name: 'Reset to start', exact: true}).click();
    else await embed.getByLabel('Expanded turns').getByRole('button', {name: new RegExp(`^Turn ${k}:`)}).click();
  };
  const mirrorPlane = async (embed: Locator, plane: string) => {
    await embed.locator('.mirror-btn').click();
    await embed.locator('.mirror-menu').getByRole('option', {name: plane, exact: true}).click();
  };
  const agree = (what: string, check: (sig: string) => boolean) =>
    until(`overlays agree ${what}`, async () => [await overlay(player), await overlay(result)] as const, ([a, b]) => a === b && check(a));
  await scrollToLiveWell(playerWell);
  await analyticsToggle(player).click();
  const signatures: string[] = [];
  for (const k of [0, 3, 7]) {
    await seek(player, k);
    await seek(result, k);
    assert.equal(await step.textContent(), `0${k}/07`);
    assert.equal(await resultStep.textContent(), `0${k}/07`);
    // step 0 draws nothing although the player's cube is scrambled by its setup
    const [a] = await agree(`at step ${k}`, sig => k === 0 ? sig === '' : sig !== '');
    signatures.push(a);
  }
  assert.notEqual(signatures[1], signatures[2], 'the overlay follows the playback step');
  // invert and mirror change the effect; simplify keeps it (the Sune is already minimal) but still recomputes the overlay
  for (const [name, apply, undo, changes] of [
    ['invert', (e: Locator) => e.getByRole('button', {name: 'invert', exact: true}).click(), (e: Locator) => e.getByRole('button', {name: 'invert', exact: true}).click(), true],
    ['mirror', (e: Locator) => mirrorPlane(e, 'left–right'), (e: Locator) => mirrorPlane(e, 'off'), true],
    ['simplify', (e: Locator) => chooseSimplify(e, 'keep rotations'), (e: Locator) => chooseSimplify(e, 'off'), false],
  ] as const) {
    for (const embed of [player, result]) {
      await apply(embed);
      assert.equal(await analyticsToggle(embed).getAttribute('aria-pressed'), 'true', `${name} keeps analytics on`);
      await embed.getByRole('button', {name: 'Go to end', exact: true}).click();
    }
    await agree(`after ${name}`, sig => sig !== '' && (sig !== signatures[2]) === changes);
    if (name === 'simplify') {
      // the simplified strip controls playback: stepping back redraws the shorter prefix
      for (const embed of [player, result]) await seek(embed, 0);
      await agree('at the simplified start', sig => sig === '');
    }
    for (const embed of [player, result]) await undo(embed);
  }
  for (const embed of [player, result]) await embed.getByRole('button', {name: 'Go to end', exact: true}).click();
  await agree('back at the end', sig => sig === signatures[2]);
  await analyticsToggle(player).click();
  assert.equal(await resultStep.textContent(), '07/07');
  const cycleDot = result.locator('g[data-kind="cycle"] circle[r="3.3"]').first();
  await cycleDot.waitFor({state: 'attached'});
  const position = await cycleDot.evaluate(dot => ({x: Number(dot.getAttribute('cx')), y: Number(dot.getAttribute('cy'))}));
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const selectCycle = async () => {
    if (touch) await canvas.tap({position});
    else {
      await canvas.click({position});
      // Leave the cube so the overlay reflects the locked selection rather than mouse hover.
      await result.getByRole('heading', {name: 'cube view'}).hover();
    }
  };
  const unfocused = result.locator('g[data-kind][data-focused="false"]');
  assert.ok(await unfocused.count() > 0);
  await selectCycle();
  const focused = result.locator('g[data-kind="cycle"][data-focused="true"]').first();
  await focused.waitFor({state: 'attached'});
  assert.equal(await unfocused.count(), 0);
  await selectCycle();
  await focused.waitFor({state: 'detached'});
  for (const embed of [player, result]) {
    const toggle = embed.getByRole('button', {name: 'Hide viewer', exact: true});
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await toggle.getAttribute('title'), 'Hide viewer');
    const actions = embed.locator('.actions');
    assert.deepEqual(await actions.locator(':scope > button, .mirror-btn, .simplify-btn').evaluateAll(buttons => buttons.map(button => (button as HTMLElement).dataset.action)), ['invert', 'mirror', 'simplify']);
    assert.ok(await actions.evaluate(row => {
      const rowRight = row.getBoundingClientRect().right;
      const buttonRight = row.lastElementChild!.getBoundingClientRect().right;
      return Math.abs(rowRight - buttonRight) < 1;
    }), 'the simplify button meets the right edge of the actions row');
    assert.equal(await embed.locator('select, .embed-source').count(), 0);
    const cube = embed.locator('[data-cube]');
    await scrollToLiveWell(embed.locator('.guide-well'));
    const end = embed.getByRole('button', {name: 'Go to end'});
    if (embed === player) await end.click();
    const baseEnd = await cube.getAttribute('data-cube');
    const invert = embed.getByRole('button', {name: 'invert', exact: true});
    await invert.click();
    assert.equal(await turnsText(embed), "R U2' R' U' R U' R'");
    await embed.getByRole('button', {name: /^Copy sequence|^Copied/}).click();
    assert.equal(await copiedText(), "R U2' R' U' R U' R'");
    if (embed === player) {
      assert.equal(await step.textContent(), '00/07');
      assert.equal(await cube.getAttribute('data-cube'), start);
      await end.click();
    }
    const inverseEnd = await cube.getAttribute('data-cube');
    assert.notEqual(inverseEnd, baseEnd);
    const mirror = actions.locator('.mirror-btn');
    assert.deepEqual(await controlStyle(embed.locator('.speed-btn')), await controlStyle(mirror));
    const menu = actions.locator('.mirror-menu');
    await mirror.click();
    assert.equal(await mirror.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await menu.getByRole('option').allTextContents(), ['off', 'left–right', 'top–bottom', 'front–back']);
    await menu.getByRole('option', {name: 'left–right'}).click();
    assert.equal(await mirror.getAttribute('aria-expanded'), 'false');
    assert.equal(await turnsText(embed), "L' U2' L U L' U L");
    await embed.getByRole('button', {name: /^Copy sequence|^Copied/}).click();
    assert.equal(await copiedText(), "L' U2' L U L' U L", 'copy takes the mirrored sequence');
    if (embed === player) {
      assert.equal(await cube.getAttribute('data-cube'), start);
      await end.click();
    }
    assert.notEqual(await cube.getAttribute('data-cube'), inverseEnd);
    await toggle.click();
    assert.equal(await turnsText(embed), "L' U2' L U L' U L");
    assert.equal(await embed.getByRole('button', {name: 'Show viewer', exact: true}).getAttribute('aria-expanded'), 'false');
    assert.equal(await embed.locator('.guide-well, canvas, .well-still').count(), 0);
    assert.ok(await embed.getByLabel('Expanded turns').isVisible());
  }

  const row = async () => (await furlOp(server, ['list', 'guides'])).find((guide: {id: string}) => guide.id === guideId);
  await until('guide body reaches SQLite', row, value => value?.guide?.body === body);
  assert.equal((await row()).guide.workspaceId, workspaceId);
  await page.getByRole('link', {name: /^« /}).click();
  await page.waitForURL(u => u.pathname === workspacePath);
  await drawnOnMount('after the guide');
  await page.reload(NAV);
  await drawnOnMount('after reload');
  await app.pickCubeSticker();
  await stickerLabel.fill('');
  await until('empty label clears storage', storedLabels, v => v === null);
  await deselect();
  await until('cleared label leaves the cube', cubeShot, shot => shot.equals(bareShot));
  await guidesLink.click();
  await page.locator(`main a[href="${guidePath}"]`).click();
  await page.reload(NAV);
  await page.getByRole('heading', {name: 'Sune guide', exact: true}).waitFor();
  assert.equal(await app.tab('read').getAttribute('aria-selected'), 'true');
  assert.equal(await step.count(), 0);
  await app.tab('edit').click();
  assert.equal(await editor.inputValue(), body);

  const banner = page.locator('.undo-banner');
  const card = page.locator(`main a[href="${guidePath}"]`);
  await guidesLink.click();
  await page.waitForURL(/\/guides$/);
  await card.click();
  await app.tab('edit').click();
  await app.button('delete guide').click();
  await page.waitForURL(/\/guides$/);
  await banner.waitFor();
  await card.waitFor({state: 'detached'});
  assert.equal(await banner.locator('.notice-text').textContent(), 'guide deleted');
  await banner.getByRole('button', {name: 'undo', exact: true}).click();
  await card.waitFor();

  await card.click();
  await page.getByRole('link', {name: /^« /}).click();
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await app.button('delete workspace').click();
  await page.waitForURL(/\/collection$/);
  const workspaceCard = page.locator(`main a[href="${workspacePath}"]`);
  await workspaceCard.waitFor({state: 'detached'});
  await guidesLink.click();
  await page.getByText('create a workspace first.', {exact: false}).waitFor();
  await card.waitFor({state: 'detached'});
  await until('guide cascade reaches SQLite', row, value => value === undefined, 3500);
  assert.equal(await banner.locator('.notice-text').textContent(), 'workspace deleted');
  await banner.getByRole('button', {name: 'undo', exact: true}).click({timeout: 5000});
  await card.waitFor();
  await nav.getByRole('link', {name: 'collection', exact: true}).click();
  await workspaceCard.waitFor();
  await until('workspace undo restores its guide on SQLite', row, value => value?.guide?.body === body);

  await guidesLink.click();
  await card.click();
  await app.tab('edit').click();
  await editor.fill("# Simplify guide\n\n```player\nU\n---\nR R'\n```\n\n```result\nU\n---\nR R'\n```");
  await app.tab('read').click();
  const viewport = page.viewportSize()!;
  for (const width of [1280, 390]) {
    await page.setViewportSize({width, height: viewport.height});
    for (const embed of [player, result]) {
      await embed.getByRole('button', {name: 'Show viewer', exact: true}).click();
      const well = embed.locator('.guide-well');
      await scrollToLiveWell(well);
      const cube = well.locator('[data-cube]');
      const setup = await cube.getAttribute('data-cube');
      if (embed === player) {
        await embed.getByRole('button', {name: 'Next turn'}).click();
        assert.notEqual(await cube.getAttribute('data-cube'), setup);
      }
      await chooseSimplify(embed, 'keep rotations');
      assert.equal(await embed.getByRole('button', {name: 'simplify: keep rotations'}).getAttribute('aria-pressed'), 'true');
      assert.equal(await embed.getByLabel('Simplified turns').textContent(), '(empty)');
      assert.ok(await embed.getByLabel('Expanded turns').evaluate(node => node.classList.contains('muted')));
      await chooseSimplify(embed, 'drop rotations');
      assert.equal(await embed.getByLabel('Simplified turns').textContent(), '(empty)');
      assert.equal(await cube.getAttribute('data-cube'), setup);
      if (embed === player) assert.equal(await step.textContent(), '00/00');
      assert.ok(await embed.evaluate(element => element.scrollWidth <= element.clientWidth), 'embed fits its box');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'guide fits the viewport');
      await chooseSimplify(embed, 'off');
      assert.equal(await turnsText(embed), "R R'");
      await embed.getByRole('button', {name: 'Hide viewer', exact: true}).click();
    }
  }
  await page.setViewportSize(viewport);

  // 0073: a result embed starts simplified (drop rotations); a player embed starts raw
  await app.tab('edit').click();
  await editor.fill("# Default guide\n\n```player\nR R' U\n```\n\n```result\nR R' U\n```");
  await app.tab('read').click();
  assert.equal(await result.getByLabel('Simplified turns').textContent(), 'U', 'the result strip is simplified before expanding');
  assert.ok(await result.getByLabel('Expanded turns').evaluate(node => node.classList.contains('muted')));
  await stubClipboard();
  await result.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await copiedText(), 'U', 'copy takes the simplified sequence');
  assert.equal(await turnsText(player), "R R' U");
  assert.equal(await player.getByLabel('Simplified turns').isHidden(), true);
  await result.getByRole('button', {name: 'Show viewer', exact: true}).click();
  await player.getByRole('button', {name: 'Show viewer', exact: true}).click();
  await scrollToLiveWell(result.locator('.guide-well'));
  assert.equal(await result.getByLabel('Playback step').textContent(), '01/01');
  assert.equal(await analyticsToggle(result).getAttribute('aria-pressed'), 'true');
  assert.equal(await result.locator('.simplify-btn .dropdown-value').textContent(), 'simplify: drop rotations');
  assert.equal(await player.getByLabel('Playback step').textContent(), '00/03');
  assert.equal(await analyticsToggle(player).getAttribute('aria-pressed'), 'false');
  assert.equal(await player.locator('.simplify-btn .dropdown-value').textContent(), 'simplify');
  await chooseSimplify(result, 'off');
  assert.equal(await turnsText(result), "R R' U");
  assert.equal(await result.getByLabel('Simplified turns').isHidden(), true);
  await result.getByRole('button', {name: 'Hide viewer', exact: true}).click();
  await player.getByRole('button', {name: 'Hide viewer', exact: true}).click();

  // ::scratchpad: the reader's x plays from x' back to solved
  await app.tab('edit').click();
  await editor.fill('# Scratch guide\n\n::scratchpad\n');
  await app.tab('read').click();
  const scratch = page.getByRole('region', {name: 'scratchpad', exact: true});
  const input = scratch.getByRole('textbox', {name: 'Scratchpad sequence'});
  await input.waitFor({state: 'visible'});
  assert.equal(await scratch.getByLabel('Expanded turns').textContent(), '(empty)');
  assert.equal(await scratch.locator('.guide-well').count(), 0);
  await scratch.getByRole('button', {name: 'Show viewer', exact: true}).click();
  const scratchWell = scratch.getByLabel('Cube scratchpad');
  await scrollToLiveWell(scratchWell);
  const scratchCube = scratchWell.locator('[data-cube]');
  const scratchStep = scratch.getByLabel('Playback step');
  const solved = await scratchCube.getAttribute('data-cube');
  assert.equal(await scratchStep.textContent(), '00/00');
  assert.equal(await analyticsToggle(scratch).getAttribute('aria-pressed'), 'false');
  await input.fill('$sune');
  assert.equal(await turnsText(scratch), sune);
  assert.equal(await scratchStep.textContent(), '00/07');
  await until('scratchpad starts at the inverse', () => scratchCube.getAttribute('data-cube'), state => !!state && state !== solved);
  await scratch.getByRole('button', {name: 'Play', exact: true}).click();
  await until('scratchpad plays to the end', () => scratchStep.textContent(), text => text === '07/07', 12000);
  await until('scratchpad returns to solved', () => scratchCube.getAttribute('data-cube'), state => state === solved);
  await scratch.getByLabel('Expanded turns').getByRole('button', {name: /^Turn 2:/}).click();
  assert.equal(await scratchStep.textContent(), '02/07');
  await stubClipboard();
  await scratch.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await copiedText(), await turnsText(scratch), 'copy takes the scratchpad sequence');
  assert.notEqual(await copiedText(), '');
  await input.fill('R (');
  const scratchDiagnostic = scratch.locator('.scratchpad-input .diagnostic');
  assert.equal(await scratchDiagnostic.textContent(), '■ missing close');
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.equal(await scratch.getByRole('button', {name: 'Play', exact: true}).isDisabled(), true);
  assert.ok(await scratch.getByLabel('Expanded turns').evaluate(node => node.classList.contains('muted')));
  assert.equal(await scratchWell.evaluate(node => node.classList.contains('is-stale')), true);
  // a long x wraps on a phone; the input grows to its wrapped lines instead of clipping them
  const long = Array.from({length: 6}, () => "R U R' U' R' F R2 U' R' U' R U R' F'").join(' ');
  const fits = () => input.evaluate(area => area.scrollHeight <= area.clientHeight + 1 && area.scrollTop === 0);
  await page.setViewportSize({width: 390, height: viewport.height});
  await input.fill(long);
  assert.ok(await input.evaluate(area => area.clientHeight > 60), 'the long input wraps to several lines');
  await until('long input fits at 390px', fits);
  await input.fill(long + ' (');
  await until('long input with a diagnostic fits at 390px', fits);
  await page.setViewportSize(viewport);
  await until('long input fits on desktop', fits);
  await input.fill("R U R'");
  assert.ok(await input.evaluate(area => area.clientHeight < 40), 'the input shrinks back to one line');
  assert.equal(await scratchDiagnostic.textContent(), '');
  assert.equal(await turnsText(scratch), "R U R'");
  assert.equal(await scratchStep.textContent(), '00/03');
  await scratch.getByRole('button', {name: 'Hide viewer', exact: true}).click();
  await scratch.getByLabel('Expanded turns').getByRole('button', {name: /^Turn 3:/}).click();
  assert.equal(await scratchStep.textContent(), '03/03');
  await until('scratchpad end is solved', () => scratchCube.getAttribute('data-cube'), state => state === solved);

  // latex: inline and display math typeset offline; hostile html and forged slots stay inert; a wide equation scrolls inside itself
  await page.setViewportSize({width: 390, height: viewport.height});
  await app.tab('edit').click();
  const wide = Array.from({length: 40}, (_, i) => `x_{${i}}`).join(' + ');
  await editor.fill([
    '# Math guide', '', 'inline $E = mc^2$ and costs $5 and $10 and \\$x\\$ and `$code$`.', '',
    '$$\\int_0^1 x\\,dx = \\frac{1}{2}$$', '', `$$${wide}$$`, '',
    '<span data-math-slot="0" class="katex">forged</span> <span data-math-nonce="fake:0">fake</span>$a+b$ $\\href{javascript:alert(1)}{bad}$', '',
    '```player', '$sune', '```', '',
  ].join('\n'));
  await app.tab('read').click();
  const doc = page.locator('.guide-doc');
  const annotations = (selector: string) => doc.locator(`${selector} annotation`).allTextContents();
  await until('latex renders', () => doc.locator('[data-math-slot] .katex-mathml').count(), count => count >= 4);
  assert.deepEqual(await annotations('p:first-of-type > [data-math-slot]'), ['E = mc^2']);
  assert.equal(await doc.locator('div[data-math-slot] > .katex-display').count(), 2);
  const displayTex = await annotations('div[data-math-slot]');
  assert.deepEqual([displayTex[0], displayTex[1]], ['\\int_0^1 x\\,dx = \\frac{1}{2}', wide]);
  assert.ok((await doc.locator('p').first().textContent())!.includes('costs $5 and $10 and $x$ and $code$'));
  // raw html next to math: the forged class stays a plain span with no typeset content, the fake nonce renders nothing
  const forged = doc.locator('span', {hasText: /^forged$/});
  assert.equal(await forged.count(), 1);
  assert.equal(await forged.evaluate(node => node.hasAttribute('data-math-slot') || node.querySelector('.katex-mathml, .katex-html') !== null), false);
  const fake = doc.locator('span', {hasText: /^fake$/});
  assert.equal(await fake.evaluate(node => node.attributes.length === 0 && node.children.length === 0), true);
  assert.equal(await doc.locator('[data-math-nonce]').count(), 0);
  assert.deepEqual(await annotations('p > span[data-math-slot]'), ['E = mc^2', 'a+b', '\\href{javascript:alert(1)}{bad}']);
  assert.equal(await doc.locator('[href^="javascript:"]').count(), 0);
  assert.equal(await doc.locator('.guide-embed').count(), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wide math fits the 390px viewport');
  assert.ok(await doc.locator('.katex-display').last().evaluate(node => node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX === 'auto'), 'wide display math scrolls inside its box at 390px');
  await page.setViewportSize(viewport);

  await app.tab('edit').click();
  const blocks = Array.from({length: 18}, (_, i) => `\n## Example ${i + 1}\n\n\`\`\`${i % 2 ? 'result' : 'player'}\n$sune\n\`\`\`\n`).join('');
  await editor.fill('# Long guide\n' + blocks);
  await app.tab('read').click();
  const wells = page.locator('.guide-well');
  const toggles = page.getByRole('button', {name: 'Show viewer', exact: true});
  await until('all 18 embeds start collapsed', () => toggles.count(), count => count === 18);
  assert.equal(await wells.count(), 0);
  const embeds = page.locator('.guide-embed');
  for (let i = 0; i < 18; i++) await embeds.nth(i).getByRole('button', {name: 'Show viewer', exact: true}).click();
  assert.equal(await wells.count(), 18);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'guide fits the viewport');
  for (const i of [...Array.from({length: 18}, (_, index) => index), 0]) {
    const well = wells.nth(i);
    await scrollToLiveWell(well);
    assert.ok(await wells.locator('canvas').count() <= 3, 'live guide canvases stay within the pool budget');
  }

  // 0049: an uploaded png and svg render through blob urls, the svg's scripts never run, and both survive a reload
  // and a guide delete + undo; a dropped file inserts at the caret too
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="window.svgRan=1"><script>window.svgRan=2</script>'
    + '<rect width="40" height="20" fill="#2457d6"/><foreignObject><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="window.svgRan=3"/></foreignObject></svg>';
  const assetRows = async () => ((await furlOp(server, ['list', 'guide_assets'])) as {asset: {guideId: string; mime: string; data: string}}[])
    .filter(row => row.asset.guideId === guideId);
  const images = page.locator('.guide-doc img.guide-image:not([alt="forged"])');
  const imagesLoaded = (count: number) => until(`${count} guide images load from blob urls`, () => images.evaluateAll(list =>
    list.map(img => (img as HTMLImageElement).currentSrc.startsWith('blob:') && (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0
      && !img.hasAttribute('srcset') && !img.closest('picture'))),
  loaded => loaded.length === count && loaded.every(Boolean));
  await app.tab('edit').click();
  await editor.fill('# Pictures\n\n![gone](asset:00000000-0000-4000-8000-000000000000)\n');
  assert.equal(await app.button('upload image').isVisible(), true);
  await page.getByTestId('guide-image-input').setInputFiles([
    {name: 'dot.png', mimeType: 'image/png', buffer: png},
    {name: 'evil.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg)},
  ]);
  await until('upload inserts two asset images', () => editor.inputValue(), value => (value.match(/!\[[^\]]+\]\(asset:[0-9a-f-]{36}\)/g) ?? []).length === 3);
  assert.match(await editor.inputValue(), /\n!\[dot\.png\]\(asset:[0-9a-f-]{36}\)\n!\[evil\.svg\]\(asset:[0-9a-f-]{36}\)\n$/);
  // a too-large or unsupported file is refused with a notice and inserts nothing
  const before = await editor.inputValue();
  await page.getByTestId('guide-image-input').setInputFiles({name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi')});
  await page.locator('.notice-text', {hasText: 'unsupported image type'}).waitFor();
  assert.equal(await editor.inputValue(), before);
  await editor.evaluate((area, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], 'dropped.png', {type: 'image/png'}));
    const after = (area as HTMLTextAreaElement).value.indexOf('\n') + 1;
    (area as HTMLTextAreaElement).setSelectionRange(after, after);
    area.dispatchEvent(new DragEvent('drop', {dataTransfer: data, bubbles: true, cancelable: true}));
  }, [...png]);
  await until('drop inserts at the caret', () => editor.inputValue(), value => value.startsWith('# Pictures\n![dropped.png](asset:'));
  // author html can neither forge a placeholder (`data-asset-id` + `srcset`) nor wrap a real one in a `<picture>`
  const dotId = /!\[dot\.png\]\(asset:([0-9a-f-]{36})\)/.exec(await editor.inputValue())![1]!;
  const decoy = `data:image/png;base64,${png.toString('base64')}`;
  await editor.fill(await editor.inputValue() + `\n<img class="guide-image" data-asset-id="${dotId}" srcset="${decoy} 1x" alt="forged">\n\n`
    + `<picture><source srcset="${decoy}">\n\n![pic](asset:${dotId} "dot title")\n\n</picture>\n`);
  await app.tab('read').click();
  await imagesLoaded(4);
  await page.locator('.guide-image-missing', {hasText: 'missing image: gone'}).waitFor();
  assert.equal(await page.locator('.guide-doc picture, .guide-doc [data-asset-id]').count(), 0);
  assert.equal(await page.locator('.guide-doc img[alt="forged"]').evaluate(img => (img as HTMLImageElement).currentSrc.startsWith('blob:')), false);
  assert.equal(await page.locator('.guide-doc img.guide-image[title="dot title"]').count(), 1);
  assert.equal(await page.evaluate(() => Reflect.get(window, 'svgRan')), undefined);
  assert.ok(await images.evaluateAll(list => list.every(img => (img as HTMLImageElement).getBoundingClientRect().width <= img.parentElement!.getBoundingClientRect().width + 1)));
  await until('assets reach SQLite', assetRows, rows => rows.length === 3);
  const storedSvg = (await assetRows()).find(row => row.asset.mime === 'image/svg+xml')!;
  assert.doesNotMatch(Buffer.from(storedSvg.asset.data, 'base64').toString(), /script|onload|foreignObject|onerror/i);
  await page.reload(NAV);
  await imagesLoaded(4);
  assert.equal(await page.evaluate(() => Reflect.get(window, 'svgRan')), undefined);
  await app.tab('edit').click();
  await app.button('delete guide').click();
  await page.waitForURL(/\/guides$/);
  await banner.waitFor();
  await until('guide delete cascades its assets on SQLite', assetRows, rows => rows.length === 0, 3500);
  await banner.getByRole('button', {name: 'undo', exact: true}).click();
  await card.waitFor();
  await until('undo restores the assets on SQLite', assetRows, rows => rows.length === 3);
  await card.click();
  await imagesLoaded(4);
  assert.equal(await page.evaluate(() => Reflect.get(window, 'svgRan')), undefined);

  // regression 0070: every route and pane remembers its own scroll across tab switches
  await guidesLink.click();
  await app.button('new guide').click();
  const lines = Array.from({length: 120}, (_, i) => `line ${i} of the long scroll guide`);
  await editor.fill(['# Scroll guide', '', ...lines.flatMap(line => [line, ''])].join('\n'));
  const area = () => editor.evaluate(node => node.scrollTop);
  const winY = () => page.evaluate(() => Math.round(window.scrollY));
  const settled = () => page.evaluate(() => new Promise<void>(done => { let n = 0; const tick = () => (++n > 30 ? done() : requestAnimationFrame(tick)); tick(); }));
  const near = (got: number, want: number) => Math.abs(got - want) <= 2;
  assert.ok(await editor.evaluate(node => node.scrollHeight > node.clientHeight + 400), 'the editor scrolls inside itself');
  await editor.evaluate(node => { node.scrollTop = 300; });
  const editTop = await area();
  assert.ok(near(editTop, 300), 'the editor scrolled to 300');
  await app.tab('read').click();
  await app.tab('edit').click();
  await until('editor scrollTop survives read -> edit', area, top => near(top, editTop));
  const mirrored = () => editor.evaluate(node => node.scrollTop === (node.parentElement!.querySelector('pre') as HTMLElement).scrollTop);
  await until('the highlight layer follows the restored textarea', mirrored, ok => ok);
  await nav.getByRole('link', {name: 'puzzles', exact: true}).click();
  await page.waitForURL(u => u.pathname === '/puzzles');
  assert.equal(await winY(), 0, 'a fresh route starts at the top');
  await guidesLink.click();
  await editor.waitFor();
  await until('editor scrollTop survives leaving and returning', area, top => near(top, editTop));
  await until('the highlight layer follows after returning', mirrored, ok => ok);
  await app.tab('read').click();
  await page.locator('.guide-doc').waitFor();
  await settled();
  await page.evaluate(() => window.scrollTo(0, 500));
  const readY = await winY();
  assert.ok(near(readY, 500), 'the read view scrolled to 500');
  await nav.getByRole('link', {name: 'collection', exact: true}).evaluate((link: HTMLElement) => link.click()); // a real click would first scroll the page to the link
  await page.waitForURL(u => u.pathname === '/collection');
  await until('collection starts at the top', winY, y => y === 0);
  await guidesLink.click();
  await page.locator('.guide-doc').waitFor();
  await until('read scroll survives leaving and returning', winY, y => near(y, readY));
  // script clicks: a real click would first scroll the page up to the tab
  const press = (name: 'read' | 'edit') => app.tab(name).evaluate((tab: HTMLElement) => tab.click());
  await press('edit');
  await until('edit starts at its own window scroll', winY, y => y < readY);
  await press('read');
  await until('read scroll survives edit -> read', winY, y => near(y, readY));
  await app.tab('edit').click();
  await app.button('delete guide').click();
  await page.waitForURL(/\/guides$/);

  // workspace turn strip: raw, then simplified (the displayed strip), copy the displayed sequence
  await app.open();
  await stubClipboard();
  await app.newSequence();
  await app.type("R R' U");
  await page.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await copiedText(), "R R' U");
  await chooseSimplify(page, 'drop rotations');
  await app.simplified.waitFor();
  await page.getByRole('button', {name: 'Copy sequence'}).click();
  assert.equal(await copiedText(), 'U', 'workspace copy takes the simplified sequence');

  assert.deepEqual(await page.evaluate(() => Reflect.get(window, 'unexpectedWebGLLosses')), []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(errors, []);
}
