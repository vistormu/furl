import {strict as assert} from 'node:assert';
import type {BrowserContext, Page} from 'playwright';
import {App, controlWithServiceWorker, NAV, ready} from './kit.mts';

async function checkWorkerUpdate(context: BrowserContext, appURL: string) {
  const worker = await fetch(new URL('/sw.js', appURL));
  assert.ok(worker.ok);
  let script = await worker.text();
  // Serve two revisions of the built worker at the same origin. Only the cache version changes.
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request) {
      const {pathname} = new URL(request.url);
      if (pathname === '/sw.js') return new Response(script, {
        headers: {'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache'},
      });
      if (pathname === '/') return new Response('<!doctype html><title>worker lifecycle</title>', {
        headers: {'Content-Type': 'text/html'},
      });
      return fetch(new URL(pathname, appURL));
    },
  });
  const observer = await context.newPage();
  const client = await context.newPage();
  const url = server.url.href;
  try {
    // The observer stays uncontrolled while the client installs and uses the first worker.
    await observer.goto(url, NAV);
    await observer.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); });
    await observer.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
    await client.goto(url, NAV);
    await client.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const [oldCache] = await client.evaluate(() => caches.keys());
    assert.ok(oldCache && script.includes(oldCache));
    const nextCache = oldCache + '-update';
    script = script.replace(oldCache, nextCache);

    await client.evaluate(async () => {
      Reflect.set(window, 'initialController', navigator.serviceWorker.controller);
      const registration = await navigator.serviceWorker.getRegistration();
      await registration!.update();
    });
    await client.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state === 'installed');
    assert.ok(await client.evaluate(() => {
      const initial = Reflect.get(window, 'initialController');
      return initial?.state === 'activated' && navigator.serviceWorker.controller === initial;
    }), 'the new worker waits while the old worker controls the page');
    assert.deepEqual((await client.evaluate(() => caches.keys())).sort(), [oldCache, nextCache].sort());

    assert.equal(await observer.evaluate(() => navigator.serviceWorker.controller === null), true);
    await client.close();
    await observer.waitForFunction(async cache => {
      const registration = await navigator.serviceWorker.getRegistration();
      const keys = await caches.keys();
      return registration?.active?.state === 'activated' && keys.length === 1 && keys[0] === cache;
    }, nextCache);
    await observer.goto(url, NAV);
    assert.ok(await observer.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  } finally {
    await client.close();
    await observer.close();
    await server.stop(true);
  }
}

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
    const persist = async () => {
      requested = true;
      throw new Error('test persistence rejection');
    };
    const original = navigator.storage;
    const wrapped = original
      ? new Proxy(original, {
          get(target, prop, receiver) {
            if (prop === 'persist') return persist;
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        })
      : {persist};
    Object.defineProperty(navigator, 'storage', {configurable: true, value: wrapped});
    Object.defineProperty(window, 'storagePersistenceRequested', {get: () => requested});
  });

  await page.goto(new URL('/collection', url).href, NAV);
  await ready(page);
  assert.equal(await page.evaluate(() => Reflect.get(window, 'storagePersistenceRequested')), true);
  await controlWithServiceWorker(page);

  const app = await new App(page, url).open();
  const guidesURL = new URL('/guides', url).href;
  await page.goto(guidesURL, NAV);
  await app.button('+ new guide').click();
  const editor = page.getByRole('textbox', {name: 'Guide markdown'});
  const initial = '# Offline guide\n\nAvailable without a connection.';
  const edited = '# Edited offline\n\nSaved without a connection.';
  await editor.fill(initial);
  const guideURL = new URL(new URL(page.url()).pathname, url).href;
  await app.tab('read').click();
  await page.getByRole('heading', {name: 'Offline guide', exact: true}).waitFor();
  const nav = page.getByRole('navigation', {name: 'Main navigation'});
  const guidesLink = nav.getByRole('link', {name: 'guides', exact: true});
  await guidesLink.click();
  await page.getByRole('link', {name: /^Offline guide/}).waitFor();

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
        const gelasio = style.includes('Gelasio');
        const faces = await document.fonts.load(style, gelasio ? 'Furl Ł' : 'Furl Ł α');
        return faces.length === (gelasio ? 2 : 3) && faces.every(face => face.status === 'loaded') ? null : style;
      }));
      return results.filter(Boolean);
    });
    assert.deepEqual(unavailable, [], 'all self-hosted font faces load offline');

    assert.ok((await page.goto(guidesURL, NAV))?.ok(), 'the offline guides index returns the shell');
    await page.getByRole('link', {name: /^Offline guide/}).waitFor();
    assert.ok((await page.goto(guideURL, NAV))?.ok(), 'the offline guide deep link returns the shell');
    await page.getByRole('tabpanel', {name: 'read'}).getByText('Available without a connection.').waitFor();
    await app.tab('edit').click();
    assert.equal(await editor.inputValue(), initial);
    await editor.fill(edited);
    await app.tab('read').click();
    await page.getByRole('heading', {name: 'Edited offline', exact: true}).waitFor();
    await guidesLink.click();
    await page.getByRole('link', {name: /^Edited offline/}).waitFor();

    await page.reload(NAV);
    await page.getByRole('link', {name: /^Edited offline/}).click();
    await page.getByRole('tabpanel', {name: 'read'}).getByText('Saved without a connection.').waitFor();
    await app.tab('edit').click();
    assert.equal(await editor.inputValue(), edited);
  } finally {
    await context.setOffline(false);
  }
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);
  await checkWorkerUpdate(context, url);
}
