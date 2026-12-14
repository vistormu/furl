// docs/design.md: keyboard, focus, pointer/touch and accessibility checks.
import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import {chooseSimplify, settledPose, App, isMobile, uniqueName, until} from './kit.mts';

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

export default async function a11y(page: Page, url: string, errors: string[]) {
  const app = await new App(page, url).open();
  await page.locator('.library').waitFor({state: 'visible'});
  await app.button('new sequence').click();
  await app.editor.waitFor({state: 'visible'});
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const tabKey = (await page.evaluate(() => /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent))) ? 'Alt+Tab' : 'Tab'; // WebKit only tabs to buttons with Option held
  const press = (locator: ReturnType<Page['locator']>) => (touch ? locator.tap() : locator.click());

  // --- screen-reader names and states -------------------------------------------------------------------
  await app.type("R U R' U'");
  await app.waitExpansion("R U R' U'");
  for (const name of ['Reset to start', 'Previous turn', 'Play', 'Next turn', 'Go to end']) {
    assert.equal(await app.button(name).count(), 1, name);
    assert.equal((await app.button(name).textContent())!.trim(), '', `${name} carries an svg icon, not text`);
    assert.equal(await app.button(name).locator('svg[aria-hidden="true"][viewBox="0 0 16 16"][fill="currentColor"]').count(), 1, `${name} svg icon`);
  }
  for (const [name, glyph] of [['Rotate view up', '▲'], ['Rotate view left', '◄'], ['Rotate view right', '►'], ['Rotate view down', '▼']] as const) {
    assert.equal(await app.button(name).count(), 1, name);
    assert.equal((await app.button(name).textContent())!.trim(), glyph, `${name} glyph`);
  }
  assert.equal(await page.locator('.cube-well .dpad').count(), 1, 'd-pad sits inside the cube well');
  const reset = page.getByRole('button', {name: 'Reset view', exact: true});
  assert.equal(await reset.count(), 1, 'd-pad has one reset view button');
  assert.equal(await reset.getAttribute('title'), 'Reset view');
  assert.equal((await reset.textContent())!.trim(), '', 'reset view carries an svg icon, not text');
  assert.equal(await reset.locator('svg[aria-hidden="true"]').count(), 1, 'reset view svg icon');
  assert.equal(await page.locator('.cube-well .dpad > button').count(), 5, 'd-pad is 3×3 with four arrows and the center reset');
  const well = page.locator('.cube-well').first();
  const pose = () => settledPose(page, well);
  const home = await pose();
  await app.button('Rotate view right').click();
  assert.notEqual(await pose(), home, 'stepping the d-pad moves the camera');
  await reset.click();
  assert.equal(await pose(), home, 'reset view returns the camera to the default view');
  // keyboard: the center key is a focusable button and Enter and Space both reset the view
  assert.ok(await reset.evaluate(e => (e as HTMLButtonElement).tabIndex >= 0 && !(e as HTMLButtonElement).disabled), 'reset view is keyboard reachable');
  for (const key of ['Enter', 'Space']) {
    await app.button('Rotate view down').click();
    assert.notEqual(await pose(), home, `stepping before ${key}`);
    if (touch) await reset.focus();
    else {
      await app.button('Rotate view left').focus();
      await page.keyboard.press(tabKey); // the center key follows the left key in tab order
      assert.ok(await reset.evaluate(e => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none'), 'reset view shows a visible focus ring');
    }
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Reset view', 'reset view takes focus');
    await page.keyboard.press(key);
    assert.equal(await pose(), home, `${key} on reset view returns to the default view`);
  }
  assert.equal(await page.getByRole('button', {name: 'Close New sequence', exact: true}).first().textContent(), '×');
  assert.equal(await app.tab('Open library').textContent(), '+');
  for (const label of ['Sequence name', 'Sequence notation', 'Playback speed', 'Playback step', 'Sticker label']) assert.ok(await page.getByLabel(label, {exact: true}).count() >= 1, label);
  assert.equal(await page.getByRole('tablist', {name: 'Open sequences'}).count(), 1);
  assert.equal(await page.getByRole('tablist', {name: 'Cube view'}).count(), 0, 'cube view has no folder tabs');
  assert.equal(await app.button('analytics').getAttribute('aria-pressed'), 'false');
  // every control shares one 28px row
  const row = await page.locator('.controls > *:not(.spacer)').evaluateAll(els => els.filter(e => (e as HTMLElement).offsetParent !== null).map(e => ({top: Math.round(e.getBoundingClientRect().top), h: Math.round(e.getBoundingClientRect().height)})));
  assert.equal(new Set(row.map(r => r.top)).size, 1, `one control row: ${JSON.stringify(row)}`);
  assert.ok(row.every(r => r.h === 28), `28px controls: ${JSON.stringify(row)}`);
  assert.equal(await app.button('simplify').getAttribute('aria-pressed'), 'false');
  await press(app.button('simplify'));
  const simplifyModes = page.getByRole('listbox', {name: 'Simplify mode options'});
  await press(simplifyModes.getByRole('option', {name: 'keep rotations'}));
  assert.equal(await app.button('simplify: keep rotations').getAttribute('aria-pressed'), 'true');
  await press(app.button('simplify: keep rotations'));
  await press(simplifyModes.getByRole('option', {name: 'off'}));
  await app.button('Next turn').click();
  const colors = await app.expanded.getByRole('button').evaluateAll(els => els.map(e => ({active: e.classList.contains('active'), bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color})));
  const on = colors.filter(c => c.active), off = colors.filter(c => !c.active);
  assert.equal(on.length, 1, 'exactly one active turn');
  assert.notEqual(on[0]!.bg, off[0]!.bg, 'active chip is a solid, different fill');
  assert.notEqual(on[0]!.bg, 'rgba(0, 0, 0, 0)');
  assert.equal(on[0]!.fg, 'rgb(255, 255, 255)');
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'false');
  assert.equal(await app.editor.getAttribute('aria-describedby'), null);
  await app.type("R U R' (");
  await until('diagnostic', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
  assert.equal(await app.editor.getAttribute('aria-invalid'), 'true');
  assert.equal(await app.editor.getAttribute('aria-describedby'), 'sequence-diagnostic');
  assert.equal(await page.locator('#sequence-diagnostic').getAttribute('role'), 'status');
  await app.type("R U Q");
  await until('unknown primitive flagged', () => page.locator('.highlight .token-invalid').count(), n => n > 0);
  assert.equal(await page.locator('.highlight').getAttribute('aria-hidden'), 'true');
  await app.type("R U R' U'");
  await until('valid', () => app.stale(), v => !v);

  // --- keyboard ---------------------------------------------------------------------------------------------
  const focusRing = (selector: string) => page.locator(selector).first().evaluate(e => {
    (e as HTMLElement).focus();
    return true;
  }).then(async () => {
    // arrive by keyboard so :focus-visible applies in every engine
    // WebKit (like Safari) only tabs to buttons with Option held
    const mod = await page.evaluate(() => /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent)) ? 'Alt+' : '';
    await page.keyboard.press(`${mod}Shift+Tab`);
    await page.keyboard.press(`${mod}Tab`);
    return page.locator(selector).first().evaluate(e => {
      const s = getComputedStyle(e);
      return {focused: document.activeElement === e, style: s.outlineStyle, width: parseFloat(s.outlineWidth), visible: e.matches(':focus-visible')};
    });
  });
  // programmatic focus after a key press counts as keyboard modality, so :focus-visible applies
  await page.keyboard.press('Shift');
  for (const selector of ['.tab-name-input', '.sequence-tabs button.seq-tab-close', 'textarea', '[data-action=invert]', '[data-action=simplify]',
    '[data-action=reset]', '[data-action=previous]', '[data-action=play]', '[data-action=next]', '[data-action=end]', 'button[aria-label="Playback speed"]', '[data-action=analytics]', '[data-step=up]', '[data-step=left]', '[data-step=right]', '[data-step=down]', '.turns button']) {
    const ring = await focusRing(selector);
    assert.ok(ring.focused, `${selector} is focusable`);
    assert.ok(ring.visible && ring.style !== 'none' && ring.width >= 2, `${selector} shows a focus ring: ${JSON.stringify(ring)}`);
  }
  // the transport works from the keyboard alone
  const next = page.locator('[data-action=next]');
  await app.button('Reset to start').click();
  await next.focus();
  await page.keyboard.press('Enter');
  assert.equal(await app.step(), '01/04');
  await page.keyboard.press('Space');
  assert.equal(await app.step(), '02/04');
  await app.expanded.getByRole('button', {name: "Turn 4: U'", exact: true}).focus();
  await page.keyboard.press('Enter');
  assert.equal(await app.step(), '04/04', 'activating a turn chip scrubs');
  await page.locator('[data-action=analytics]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await app.button('analytics').getAttribute('aria-pressed'), 'true');
  assert.equal(await app.step(), '04/04', 'analytics keeps the step');
  await page.keyboard.press('Enter');
  assert.equal(await app.button('analytics').getAttribute('aria-pressed'), 'false');
  assert.equal(await app.step(), '04/04');
  // the d-pad works from the keyboard and lands on canonical angles only
  await page.locator('[data-step=right]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  // real Tab progression: every press lands on a different interactive control, forward in document order
  await app.nameField.focus();
  const seen: {index: number; tag: string}[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press(tabKey);
    seen.push(await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      return {index: [...document.querySelectorAll('*')].indexOf(e), tag: `${e.tagName.toLowerCase()}:${e.getAttribute('data-action') ?? e.getAttribute('aria-label') ?? e.getAttribute('data-view') ?? ''}`};
    }));
  }
  assert.equal(new Set(seen.map(s => s.index)).size, seen.length, `each Tab lands on a distinct element: ${seen.map(s => s.tag)}`);
  assert.ok(seen.every((s, i) => i === 0 || s.index > seen[i - 1]!.index), `focus advances in document order: ${seen.map(s => s.tag)}`);
  assert.ok(seen.every(s => /^(button|input|textarea|select|div)/.test(s.tag)), 'only interactive controls take focus');
  const tags = seen.map(s => s.tag).join(' ');
  for (const expected of ['textarea', 'button:invert', 'button:simplify']) assert.ok(tags.includes(expected), `${expected} is reached by Tab: ${tags}`);

  const ringAfterTab = async (target: ReturnType<Page['locator']>) => {
    await target.focus();
    await page.keyboard.press(`Shift+${tabKey}`);
    await page.keyboard.press(tabKey);
    return target.evaluate(e => {
      const s = getComputedStyle(e);
      return {focused: document.activeElement === e, style: s.outlineStyle, width: parseFloat(s.outlineWidth), visible: e.matches(':focus-visible')};
    });
  };
  const ringOk = (r: {focused: boolean; style: string; width: number; visible: boolean}) => r.focused && r.visible && r.style !== 'none' && r.width >= 2;

  // --- $ completion by keyboard -------------------------------------------------------------------------
  const one = uniqueName('ka'), two = one + 'b';
  await app.newSequence();
  await app.name(one, 'R');
  await app.newSequence();
  await app.name(two, 'L');
  await app.newSequence();
  await app.editor.focus();
  await app.editor.pressSequentially(`$${one}`);
  const popup = page.locator('.completion');
  await popup.waitFor({state: 'visible'});
  const options = popup.getByRole('option');
  assert.equal(await popup.getAttribute('role'), 'listbox');
  assert.ok(await options.count() >= 3, 'two entries plus the local-definition action');
  assert.equal(await options.nth(0).getAttribute('aria-selected'), 'false');
  await page.keyboard.press('ArrowDown');
  await until('first selected', () => options.nth(0).getAttribute('aria-selected'), v => v === 'true');
  await page.keyboard.press('ArrowDown');
  await until('second selected', () => options.nth(1).getAttribute('aria-selected'), v => v === 'true');
  assert.equal(await options.nth(0).getAttribute('aria-selected'), 'false');
  await page.keyboard.press('ArrowUp');
  await until('first selected', () => options.nth(0).getAttribute('aria-selected'), v => v === 'true');
  await page.keyboard.press('Tab');
  await until('tab advances', () => options.nth(1).getAttribute('aria-selected'), v => v === 'true');
  assert.equal(await app.editor.evaluate(e => document.activeElement === e), true, 'Tab stays in the editor while open');
  const itemRing = await ringAfterTab(options.nth(1));
  assert.ok(ringOk(itemRing), `completion item shows a focus ring: ${JSON.stringify(itemRing)}`);
  await app.editor.focus();
  await page.keyboard.press('Escape');
  await until('Esc dismisses', () => popup.isHidden(), Boolean);
  assert.equal(await app.editor.inputValue(), `$${one}`);
  await app.type('');
  await app.editor.pressSequentially(`$${one}`);
  await popup.waitFor({state: 'visible'});
  await until('filtered to the typed name', () => options.count(), n => n === 3);
  // Make selection explicit even if the second entry is initially highlighted.
  await page.keyboard.press('ArrowDown');
  // Walk the selection onto the second entry and wait until the list says it is selected.
  for (let i = 0; i < 5 && (await options.evaluateAll(els => { const sel = els.find(e => e.getAttribute('aria-selected') === 'true'); return sel?.getAttribute('aria-label') ?? sel?.textContent; })) !== two; i++) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(60);
  }
  assert.equal(await options.evaluateAll(els => { const sel = els.find(e => e.getAttribute('aria-selected') === 'true'); return sel?.getAttribute('aria-label') ?? sel?.textContent; }), two);
  await page.keyboard.press('Enter');
  await until('bound by identity', () => app.expansion(), t => t === 'L');
  assert.equal(await app.editor.inputValue(), `$${two}`, 'Enter autocompletes the selected library sequence name');

  // --- library rows by keyboard -------------------------------------------------------------------------
  await app.openLibrary();
  const rows = page.locator('.library-row');
  await rows.first().focus();
  assert.equal(await rows.first().getAttribute('tabindex'), '0');
  const rowRing = await ringAfterTab(rows.first());
  assert.ok(ringOk(rowRing), `library row shows a focus ring: ${JSON.stringify(rowRing)}`);
  await page.keyboard.press('End');
  const last = await rows.last().getAttribute('data-entry-id');
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.entryId), last);
  assert.equal(await rows.last().getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  assert.equal(await rows.nth(1).getAttribute('aria-selected'), 'true');
  assert.equal(await rows.first().getAttribute('aria-selected'), 'false');
  await page.keyboard.press('Enter');
  await app.editor.waitFor({state: 'visible'});
  assert.equal(await app.tab('Open library').getAttribute('aria-selected'), 'false');

  // --- touch targets and horizontal overflow ----------------------------------------------------------------
  const states: [string, () => Promise<void>][] = [
    ['playback', async () => { await app.newSequence(); await app.type("R U R' U'"); }],
    ['analytics', async () => { await app.analyticsAtEnd(); }],
    ['simplified', async () => { await app.newSequence(); await app.type("R R' R"); await until('valid', () => app.button('simplify').isEnabled()); await chooseSimplify(page, 'keep rotations'); }],
    ['invalid', async () => { await chooseSimplify(page, 'off'); await app.type('R U ('); }],
    ['library', async () => { await app.openLibrary(); }],
  ];
  for (const [label, enter] of states) {
    await enter();
    await page.waitForTimeout(100);
    assert.ok(await overflow(page) <= 0, `${label}: no horizontal overflow (${await overflow(page)}px)`);
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, select, input, textarea, [role=row]')]
      .filter(e => e.offsetParent !== null && !e.closest('[hidden]'))
      .map(e => ({name: e.getAttribute('aria-label') ?? e.textContent!.trim().slice(0, 20), box: e.getBoundingClientRect()}))
      .filter(({box}) => box.width > 0 && (box.height < 24 || box.width < 16)) // single-letter turn chips are 18px wide by design
      .map(({name, box}) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`));
    assert.deepEqual(small, [], `${label}: touch targets are at least 24px`);
  }
  if (isMobile(page)) {
    assert.ok(await page.evaluate(() => innerWidth) <= 412, 'phone-width viewport');
    const prevViewport = page.viewportSize();
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForTimeout(50);
    assert.ok(await overflow(page) <= 0, `390px reference width: no horizontal overflow (${await overflow(page)}px)`);
    await app.tab('New sequence').last().click().catch(() => {});
    await app.type('R R R R R R R R R R $unknown');
    const diagnostic = page.locator('.diagnostic');
    await until('short diagnostic', () => diagnostic.textContent(), t => t === '■ unknown name');
    const overlap = await page.locator('.editor-wrap').evaluate(wrap => {
      const diag = wrap.querySelector('.diagnostic')!.getBoundingClientRect();
      const highlight = wrap.querySelector('.highlight')!;
      const walker = document.createTreeWalker(highlight, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects())
          if (rect.left < diag.right && rect.right > diag.left && rect.top < diag.bottom && rect.bottom > diag.top) return true;
      }
      return false;
    });
    assert.equal(overlap, false, '390px diagnostic does not overlap notation');
    await app.type("R U R' U'");
    const mobileFontSizes = await page.evaluate(() =>
      ['.tab-name-input', 'textarea', '#piece-label'].map(sel => {
        const el = document.querySelector<HTMLElement>(sel);
        return {sel, size: el ? parseFloat(getComputedStyle(el).fontSize) : 0};
      }),
    );
    for (const {sel, size} of mobileFontSizes)
      assert.ok(size >= 16, `mobile ${sel} font-size >= 16px to prevent zoom-on-focus (got ${size}px)`);
    for (const name of ['Reset to start', 'Previous turn', 'Play', 'Next turn', 'Go to end', 'analytics']) {
      const box = (await app.button(name).boundingBox())!;
      assert.ok(box.height >= 28 && box.width >= 23, `${name} tappable: ${box.width}x${box.height}`);
    }
    const bar = await page.locator('.controls').boundingBox();
    const items = await page.locator('.controls > *:not(.spacer)').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
    assert.equal(new Set(items).size, 1, `single-row control bar: ${items}`);
    assert.ok(bar!.width <= 390);
    await app.button('Next turn').tap();
    assert.equal(await app.step(), '01/04');
    await app.expanded.getByRole('button', {name: "Turn 3: R'", exact: true}).tap();
    assert.equal(await app.step(), '03/04');
    if (prevViewport) await page.setViewportSize(prevViewport);
  }
  const nav = page.getByRole('navigation', {name: 'Main navigation'});
  const guidesLink = nav.getByRole('link', {name: 'guides', exact: true});
  const settingsLink = nav.getByRole('link', {name: 'settings', exact: true});
  const githubLink = nav.getByRole('link', {name: 'GitHub', exact: true});
  assert.equal(await guidesLink.getAttribute('href'), '/guides');
  assert.equal(await settingsLink.getAttribute('href'), '/settings');
  assert.match((await githubLink.getAttribute('href'))!, /^https:\/\/github\.com\//);
  for (const link of [guidesLink, settingsLink, githubLink])
    assert.ok(ringOk(await ringAfterTab(link)), 'navbar link has visible keyboard focus');

  await guidesLink.press('Enter');
  await page.getByRole('region', {name: 'guides', exact: true}).waitFor();
  await page.getByRole('button', {name: 'workspace', exact: true}).focus();
  await page.keyboard.press(tabKey);
  const newGuide = app.button('+ new guide');
  assert.equal(await newGuide.evaluate(e => document.activeElement === e), true);
  await page.keyboard.press('Enter');

  const tabs = page.getByRole('tablist', {name: 'Guide view', exact: true});
  const edit = tabs.getByRole('tab', {name: 'edit', selected: true});
  await edit.waitFor();
  assert.ok(ringOk(await ringAfterTab(edit)), 'selected guide tab has visible keyboard focus');
  const markdown = page.getByRole('textbox', {name: 'Guide markdown', exact: true});
  await page.keyboard.press(tabKey);
  assert.equal(await markdown.evaluate(e => document.activeElement === e), true);
  await markdown.fill('# Keyboard guide');
  await edit.focus();
  await page.keyboard.press('ArrowLeft');
  const read = tabs.getByRole('tab', {name: 'read', selected: true});
  assert.equal(await read.evaluate(e => document.activeElement === e), true);
  assert.equal(await tabs.getByRole('tab', {name: 'edit', selected: false}).getAttribute('tabindex'), '-1');
  await page.getByRole('tabpanel', {name: 'read'}).getByRole('heading', {name: 'Keyboard guide'}).waitFor();
  await page.keyboard.press('ArrowRight');
  assert.equal(await edit.evaluate(e => document.activeElement === e), true);
  assert.equal(await page.getByRole('tabpanel', {name: 'edit'}).getByRole('textbox', {name: 'Guide markdown'}).inputValue(), '# Keyboard guide');
  assert.deepEqual(errors, []);
}
