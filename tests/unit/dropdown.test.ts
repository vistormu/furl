import {test, expect} from 'bun:test';
import {chromium} from 'playwright';

test('dropdown selection, keys, outside click, disabled and disposal', async () => {
  const build = await Bun.build({entrypoints: ['src/ui/dropdown.ts'], target: 'browser'});
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<button id="choice" aria-label="choice"></button><button id="outside">outside</button>');
    await page.addScriptTag({type: 'module', content: (await build.outputs[0]!.text()).replace(/export\s*\{[^}]*\};?/, '') + `\nwindow.dropdown = mountDropdown(document.querySelector('#choice'), [{value:'a',label:'alpha'},{value:'b',label:'beta'}]);`});
    const trigger = page.locator('#choice'), options = page.getByRole('option');
    await trigger.click(); expect(await options.count()).toBe(2);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('b');
    await trigger.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press(' ');
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('a');
    await trigger.click(); await page.keyboard.press('Escape');
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
    await trigger.click(); await page.locator('#outside').click();
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
    await page.evaluate(() => { const d = (window as any).dropdown; d.value = 'b'; d.disabled = true; });
    expect(await trigger.isDisabled()).toBe(true);
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('b');
    await page.evaluate(() => { const d = (window as any).dropdown; d.disabled = false; d.dispose(); });
    await trigger.click(); await trigger.press('ArrowDown');
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
  } finally { await browser.close(); }
});
