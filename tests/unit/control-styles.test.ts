import {expect, test} from 'bun:test';
import {chromium} from 'playwright';

test('icon actions in banners and rows stay transparent while pressed', async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="picker-head"><button class="picker-close">×</button></div><div class="agent-row"><button class="agent-revoke">revoke</button></div><div class="library-row is-selected"><button class="row-delete">delete</button></div><div class="prim-row"><button class="row-edit">edit</button><button class="row-remove">remove</button></div><div class="embed-header"><button class="embed-toggle">expand</button></div>');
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
    const revoke = page.locator('.agent-revoke');
    expect(await revoke.evaluate(e => getComputedStyle(e).textDecorationLine)).toContain('underline');
    const normalWeight = await revoke.evaluate(e => getComputedStyle(e).fontWeight);
    await revoke.evaluate(e => e.classList.add('is-confirming'));
    expect(await revoke.evaluate(e => getComputedStyle(e).fontWeight)).not.toBe(normalWeight);
    const toggle = page.locator('.embed-toggle');
    await toggle.hover();
    expect(await toggle.evaluate(e => getComputedStyle(e).opacity)).toBe('0.8');
  } finally { await browser.close(); }
});


test('standalone controls and table headers keep their bevels and fills', async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div class=dpad><button>up</button></div><button data-action=invert>invert</button><button class=analytics-toggle>analytics</button><button class=mirror-btn>mirror</button><div class=library-head><span>name</span></div>');
    await page.addStyleTag({content: await Bun.file('src/styles/workspace.css').text()});
    for (const control of await page.locator('button, .library-head span').all()) {
      const style = await control.evaluate(e => ({background: getComputedStyle(e).backgroundColor, shadow: getComputedStyle(e).boxShadow}));
      expect(style.background).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.shadow).not.toBe('none');
    }
    for (const control of await page.locator('.dpad button, [data-action=invert], .analytics-toggle, .mirror-btn').all()) {
      const raised = await control.evaluate(e => getComputedStyle(e).boxShadow);
      await control.evaluate(e => e.setAttribute('aria-pressed', 'true'));
      expect(await control.evaluate(e => getComputedStyle(e).boxShadow)).not.toBe(raised);
      expect(await control.evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    }
  } finally { await browser.close(); }
});
