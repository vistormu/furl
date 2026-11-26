import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';

export default async function smoke(page: Page, url: string, errors: string[]) {
  await page.goto(url);
  await page.waitForSelector('#app[data-ready="true"]');
  assert.equal(await page.locator('#app').textContent(), 'furl');
  assert.equal(await page.locator('#app').getAttribute('data-smoke'), '[3,0,1,2]');
  assert.deepEqual(errors, []);
}
