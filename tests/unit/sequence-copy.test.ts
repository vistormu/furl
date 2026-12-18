import {expect, test} from 'bun:test';
import {chromium} from 'playwright';

test('sequence copy: only the icon copies, turn buttons scrub, fallback and disabled states', async () => {
  const build = await Bun.build({entrypoints: ['src/ui/sequence-copy.ts'], target: 'browser'});
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="host"></div>');
    await page.addStyleTag({content: await Bun.file('src/styles/workspace.css').text()});
    await page.addStyleTag({content: await Bun.file('src/styles/pages.css').text()});
    const code = (await build.outputs[0]!.text()).replace(/export\s*\{[^}]*\};?/, '');
    await page.addScriptTag({type: 'module', content: `${code}
      window.writes = []; window.scrubs = [];
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async t => { window.writes.push(t); }}});
      host.innerHTML = sequenceStripsHtml('<div class="turns"></div>');
      const root = host.firstElementChild, strip = root.querySelector('.turns');
      let labels = ["R", "U", "R'"];
      window.copy = bindSequenceCopy(root, () => labels.join(' '));
      window.setLabels = next => { labels = next; strip.replaceChildren(...labels.map((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.ariaLabel = 'Turn ' + (i + 1) + ': ' + l; b.onclick = () => window.scrubs.push(i + 1); return b; })); window.copy.paint(labels.length > 0); };
      window.setLabels(labels);`});
    const icon = page.getByRole('button', {name: 'Copy sequence'});
    await icon.click();
    expect(await page.evaluate(() => (window as any).writes)).toEqual(["R U R'"]);
    expect(await page.getByRole('button', {name: 'Copied'}).count()).toBe(1);
    expect(await page.getByRole('status').textContent()).toBe('copied');
    // clicking a turn scrubs and does not copy
    await page.getByRole('button', {name: /^Turn 2:/}).click();
    expect(await page.evaluate(() => (window as any).scrubs)).toEqual([2]);
    expect(await page.evaluate(() => (window as any).writes.length)).toBe(1);
    // blank strip area does not copy
    await page.locator('.turns').click({position: {x: 2, y: 2}});
    expect(await page.evaluate(() => (window as any).writes.length)).toBe(1);
    await icon.click();
    expect(await page.evaluate(() => (window as any).writes.length)).toBe(2);
    // legacy fallback when the async clipboard is missing
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: undefined});
      (document as any).execCommand = (cmd: string) => { (window as any).legacy = [cmd, (document.activeElement as HTMLTextAreaElement).value]; return true; };
    });
    await page.locator('.seq-copy').click();
    expect(await page.evaluate(() => (window as any).legacy)).toEqual(['copy', "R U R'"]);
    // an empty or invalid sequence disables copying
    await page.evaluate(() => (window as any).setLabels([]));
    expect(await page.locator('.seq-copy').isDisabled()).toBe(true);
  } finally { await browser.close(); }
});
