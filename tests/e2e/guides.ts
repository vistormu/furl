import {strict as assert} from 'node:assert';
import type {Locator, Page} from 'playwright';
import {App, furlOp, NAV, serverEntry, type Server, until} from './kit.mts';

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

  const nav = page.getByRole('navigation', {name: 'Main navigation'});
  const guidesLink = nav.getByRole('link', {name: 'guides', exact: true});
  await guidesLink.click();
  await page.getByRole('combobox', {name: 'workspace', exact: true}).selectOption(workspaceId);
  await app.button('+ new guide').click();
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

  const player = page.getByRole('region', {name: 'player', exact: true});
  const result = page.getByRole('region', {name: 'result', exact: true});
  for (const [embed, source] of [[player, "$sune'\n---\n$sune"], [result, '$sune']] as const) {
    assert.equal(await embed.getByRole('button', {name: 'show viewer'}).getAttribute('aria-expanded'), 'false');
    assert.equal(await embed.locator('.embed-source').textContent(), source);
    assert.equal(await embed.locator('.guide-well, canvas, .well-still').count(), 0);
  }
  await player.getByRole('button', {name: 'show viewer'}).click();
  const step = player.getByLabel('Playback step');
  const playerWell = player.getByLabel('Cube player');
  await scrollToLiveWell(playerWell);
  const start = await playerWell.locator('[data-cube]').getAttribute('data-cube');
  assert.ok(start, 'the player renders its setup state');
  assert.equal(await step.textContent(), '00/07');
  for (const [action, counter] of [['Next turn', '01/07'], ['Go to end', '07/07'], ['Reset to start', '00/07']]) {
    await player.getByRole('button', {name: action, exact: true}).click();
    assert.equal(await step.textContent(), counter);
    await until(`cube state after ${action}`, () => playerWell.locator('[data-cube]').getAttribute('data-cube'),
      state => !!state && (counter === '00/07' ? state === start : state !== start));
  }
  await result.getByRole('button', {name: 'show viewer'}).click();
  const canvas = result.locator('canvas');
  await scrollToLiveWell(result.getByLabel('Cube result with analytics'));
  const cycleDot = result.locator('g[data-kind="cycle"] circle[r="3.3"]').first();
  await cycleDot.waitFor({state: 'attached'});
  const position = await cycleDot.evaluate(dot => ({x: Number(dot.getAttribute('cx')), y: Number(dot.getAttribute('cy'))}));
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const selectCycle = async () => {
    if (touch) await canvas.tap({position});
    else {
      await canvas.click({position});
      // Leave the cube so the overlay reflects the locked selection rather than mouse hover.
      await result.getByRole('heading', {name: 'result'}).hover();
    }
  };
  await selectCycle();
  const focused = result.locator('g[data-kind="cycle"][data-focused="true"]').first();
  await focused.waitFor({state: 'attached'});
  await selectCycle();
  await focused.waitFor({state: 'detached'});
  for (const embed of [player, result]) {
    await embed.getByRole('button', {name: 'hide viewer'}).click();
    assert.equal(await embed.getByRole('button', {name: 'show viewer'}).getAttribute('aria-expanded'), 'false');
    assert.equal(await embed.locator('.guide-well, canvas, .well-still').count(), 0);
    assert.ok(await embed.locator('.embed-source').isVisible());
  }

  const row = async () => (await furlOp(server, ['list', 'guides'])).find((guide: {id: string}) => guide.id === guideId);
  await until('guide body reaches SQLite', row, value => value?.guide?.body === body);
  assert.equal((await row()).guide.workspaceId, workspaceId);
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
  await page.getByRole('link', {name: 'settings', exact: true}).click();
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
  const blocks = Array.from({length: 18}, (_, i) => `\n## Example ${i + 1}\n\n\`\`\`${i % 2 ? 'result' : 'player'}\n$sune\n\`\`\`\n`).join('');
  await editor.fill('# Long guide\n' + blocks);
  await app.tab('read').click();
  const wells = page.locator('.guide-well');
  const toggles = page.getByRole('button', {name: 'show viewer'});
  await until('all 18 embeds start collapsed', () => toggles.count(), count => count === 18);
  assert.equal(await wells.count(), 0);
  const embeds = page.locator('.guide-embed');
  for (let i = 0; i < 18; i++) await embeds.nth(i).getByRole('button', {name: 'show viewer'}).click();
  assert.equal(await wells.count(), 18);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'guide fits the viewport');
  for (const i of [...Array.from({length: 18}, (_, index) => index), 0]) {
    const well = wells.nth(i);
    await scrollToLiveWell(well);
    assert.ok(await wells.locator('canvas').count() <= 3, 'live guide canvases stay within the pool budget');
  }
  assert.deepEqual(await page.evaluate(() => Reflect.get(window, 'unexpectedWebGLLosses')), []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(errors, []);
}
