import {expect, test} from 'bun:test';
import {chromium} from 'playwright';

test('icon actions in banners and rows stay transparent while pressed', async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="picker-head"><button class="picker-close">×</button></div><div class="agent-row"><button>revoke</button></div><div class="library-row is-selected"><button class="row-delete">delete</button></div><div class="prim-row"><button class="row-edit">edit</button></div><div class="embed-header"><button class="embed-toggle">expand</button></div>');
    await page.addStyleTag({content: await Bun.file('src/styles/workspace.css').text()});
    await page.addStyleTag({content: await Bun.file('src/styles/pages.css').text()});
    for (const button of await page.locator('button').all()) {
      for (const pressed of [false, true]) {
        if (pressed) { await button.hover(); await page.mouse.down(); }
        expect(await button.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
        expect(await button.evaluate(e => getComputedStyle(e).boxShadow)).toBe('none');
        if (pressed) await page.mouse.up();
      }
    }
  } finally { await browser.close(); }
});
