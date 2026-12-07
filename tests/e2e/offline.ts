import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import {controlWithServiceWorker, NAV, ready} from './kit.mts';

export default async function offline(page: Page, url: string, errors: string[]) {
  const context = page.context();
  const origin = new URL(url).origin;
  const externalRequests: string[] = [];
  context.on('request', request => {
    const target = new URL(request.url());
    if (/^https?:$/.test(target.protocol) && target.origin !== origin) externalRequests.push(target.href);
  });
  await page.addInitScript(() => {
    let requested = false;
    Object.defineProperty(navigator.storage, 'persist', {
      value: async () => {
        requested = true;
        throw new Error('test persistence rejection');
      },
    });
    Object.defineProperty(window, 'storagePersistenceRequested', {get: () => requested});
  });

  await page.goto(url, NAV);
  await ready(page);
  assert.equal(await page.evaluate(() => Reflect.get(window, 'storagePersistenceRequested')), true);
  await controlWithServiceWorker(page);

  await context.setOffline(true);
  try {
    const response = await page.goto(new URL('/collection', url).href, NAV);
    assert.ok(response?.ok(), 'the offline client route returns the shell');
    await ready(page);
    const unavailable = await page.evaluate(async () => {
      const fontStyles = [
        '400 16px Arimo', '700 16px Arimo',
        '400 16px Cousine', '700 16px Cousine',
        '400 16px Gelasio', '700 16px Gelasio',
        'italic 400 16px Gelasio', 'italic 700 16px Gelasio',
      ];
      const results = await Promise.all(fontStyles.map(async style => {
        const faces = await document.fonts.load(style, style.includes('Cousine') ? 'Furl α' : 'Furl');
        return faces.length > 0 && faces.every(face => face.status === 'loaded') ? null : style;
      }));
      return results.filter(Boolean);
    });
    assert.deepEqual(unavailable, [], 'all self-hosted font faces load offline');
  } finally {
    await context.setOffline(false);
  }
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);
}
