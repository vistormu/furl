import {test, expect} from 'bun:test';
import {chromium} from 'playwright';

test('dropdown selection, keys, outside click, disabled and disposal', async () => {
  const build = await Bun.build({entrypoints: ['src/ui/dropdown.ts'], target: 'browser'});
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<label for="choice">choice</label><button id="choice"></button><button id="outside">outside</button>');
    await page.addScriptTag({type: 'module', content: (await build.outputs[0]!.text()).replace(/export\s*\{[^}]*\};?/, '') + `\nwindow.dropdown = mountDropdown(document.querySelector('#choice'), [{value:'a',label:'alpha'},{value:'b',label:'beta'}]);`});
    const trigger = page.locator('#choice'), options = page.getByRole('option', {includeHidden: true});
    expect(await page.getByLabel('choice', {exact: true}).count()).toBe(1);
    expect(await page.getByRole('button', {name: 'choice alpha', exact: true}).count()).toBe(1);
    await trigger.click(); expect(await options.count()).toBe(2);
    expect(await page.getByRole('listbox', {name: 'choice options', exact: true}).count()).toBe(1);
    expect(await options.nth(0).getAttribute('aria-selected')).toBe('true');
    expect(await options.nth(1).getAttribute('aria-selected')).toBe('false');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('b');
    expect(await options.nth(0).getAttribute('aria-selected')).toBe('false');
    expect(await options.nth(1).getAttribute('aria-selected')).toBe('true');
    await trigger.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press(' ');
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('a');
    await trigger.click(); await page.keyboard.press('Escape');
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
    await trigger.click(); await page.locator('#outside').click();
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
    await page.evaluate(() => { const d = (window as any).dropdown; d.value = 'b'; d.disabled = true; });
    expect(await trigger.isDisabled()).toBe(true);
    expect(await trigger.evaluate(e => (e as HTMLButtonElement).value)).toBe('b');
    expect(await options.nth(0).getAttribute('aria-selected')).toBe('false');
    expect(await options.nth(1).getAttribute('aria-selected')).toBe('true');
    await page.evaluate(() => { (window as any).dropdown.disabled = false; });
    await page.setViewportSize({width: 400, height: 200});
    await page.addStyleTag({content: '.dropdown {position:fixed;top:150px;left:8px} .dropdown-menu {position:absolute;top:100%;overflow:auto} .dropdown-menu button {display:block;height:40px} .dropdown-up .dropdown-menu {top:auto;bottom:100%}'});
    await trigger.click();
    expect(await trigger.locator('..').evaluate(e => e.classList.contains('dropdown-up'))).toBe(true);
    expect(await page.getByRole('listbox').evaluate(e => e.style.maxHeight)).toBe('150px');
    await page.keyboard.press('Escape');
    await page.addStyleTag({content: '.dropdown {top:70px}'});
    await trigger.click();
    expect(await trigger.locator('..').evaluate(e => e.classList.contains('dropdown-up'))).toBe(false);
    const available = await trigger.evaluate(e => window.innerHeight - e.getBoundingClientRect().bottom);
    expect(await page.getByRole('listbox').evaluate(e => e.style.maxHeight)).toBe(`${available}px`);
    await page.evaluate(() => { (window as any).dropdown.dispose(); });
    await trigger.click(); await trigger.press('ArrowDown');
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
  } finally { await browser.close(); }
});
