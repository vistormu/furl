// Shared helpers for the acceptance and accessibility specs. Not a spec itself: check.ts only runs `*.ts` files.
import {strict as assert} from 'node:assert';
import type {Locator, Page} from 'playwright';

export const suffix = () => crypto.randomUUID().replace(/-/g, '').slice(0, 8);
/** Entry names double as `$` aliases when chosen from completion, so keep them identifier-safe. */
export const uniqueName = (prefix: string) => `${prefix}${suffix()}`;

export async function until<T>(what: string, probe: () => Promise<T>, accept: (value: T) => boolean = Boolean, ms = 8000): Promise<T> {
  const end = Date.now() + ms;
  let last: T;
  for (;;) {
    last = await probe();
    if (accept(last)) return last;
    if (Date.now() > end) assert.fail(`timed out waiting for ${what}; last: ${JSON.stringify(last)}`);
    await new Promise(r => setTimeout(r, 40));
  }
}

/** Screenshot of `target` once the camera snap tween has finished (two frames in a row match), with focus cleared so no ring is drawn. */
export async function settledPose(page: Page, target: Locator): Promise<string> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  let last = '';
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    const now = (await target.screenshot()).toString('base64');
    if (now === last) return now;
    last = now;
  }
  return last;
}

export const NAV = {waitUntil: 'domcontentloaded'} as const;

export const ready = (page: Page) => page.waitForSelector('#app[data-ready="true"]');

export async function controlWithServiceWorker(page: Page) {
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) await page.reload(NAV);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
}

export async function chooseSimplify(scope: Page | Locator, mode: 'off' | 'keep rotations' | 'drop rotations') {
  await scope.locator('[data-action="simplify"]').click();
  await scope.getByRole('listbox', {name: 'Simplify mode options'}).getByRole('option', {name: mode, exact: true}).click();
}

export class App {
  constructor(readonly page: Page, readonly url: string) {}
  get editor() { return this.page.getByRole('textbox', {name: 'Sequence notation'}); }
  get nameField() { return this.page.getByRole('textbox', {name: 'Sequence name'}); }
  get cube() { return this.page.getByTestId('cube-well'); }
  get counter() { return this.page.getByTestId('step-counter'); }
  get expanded() { return this.page.getByTestId('expanded-turns'); }
  get simplified() { return this.page.getByTestId('simplified-turns'); }
  get diagnostic() { return this.page.locator('#sequence-diagnostic'); }
  button(name: string) { return this.page.getByRole('button', {name, exact: true}); }
  tab(name: string) { return this.page.getByRole('tab', {name, exact: true}); }
  get overlay() { return this.page.locator('[data-furl="overlay"]'); }

  /** Opens the first saved workspace of this browser context, creating one with the default setup when there is none. */
  async open(like?: App) {
    if (like) return this.mirror(like);
    await this.page.goto(new URL('collection', this.url).href, NAV);
    await ready(this.page);
    const tile = this.page.locator('.tile').first();
    if (!(await tile.count())) {
      await this.page.goto(new URL('puzzles/3x3x3/setup', this.url).href, NAV);
      await ready(this.page);
      await this.page.getByRole('button', {name: 'create workspace »', exact: true}).click();
    } else await tile.click();
    await this.page.locator('.sequences').waitFor();
    await ready(this.page);
    return this;
  }
  /**
   * Opens, on this device, the very workspace `source` has open. Workspaces sync through the server, so this device
   * reloads the workspace path until its first sync has delivered the workspace; its tabs stay its own.
   */
  async mirror(source: App) {
    const path = new URL(source.page.url()).pathname;
    await until(`workspace ${path} synced to this device`, async () => {
      await this.page.goto(new URL(path.slice(1), this.url).href, NAV);
      await ready(this.page);
      return this.page.locator('.sequences').waitFor({timeout: 1500}).then(() => true, () => false);
    }, Boolean, 15000);
    return this;
  }
  /** The library key every sequence of the open workspace carries. */
  get libraryKey() { return `3x3x3:${new URL(this.page.url()).pathname.split('/')[2]}`; }
  async reload() {
    await this.page.reload(NAV);
    await ready(this.page);
  }
  async type(text: string) {
    await this.editor.fill(text);
    // fill may leave the completion popup open; it never changes the text
  }
  async typeAtEnd(text: string) {
    await this.editor.evaluate((e: HTMLTextAreaElement) => { e.focus(); e.setSelectionRange(e.value.length, e.value.length); });
    await this.editor.pressSequentially(text);
  }
  async chips(strip: Locator = this.expanded) {
    return strip.getByRole('button').allTextContents();
  }
  async expansion(strip: Locator = this.expanded) { return (await this.chips(strip)).join(' '); }
  async waitExpansion(text: string, strip: Locator = this.expanded) {
    await until(`expansion "${text}"`, () => this.expansion(strip), v => v === text);
  }
  async step() { return (await this.counter.textContent())!; }
  async stale() { return (await this.cube.getAttribute('data-stale')) === 'true'; }
  /** Names that are visible in the library list, in order. */
  async openLibrary() {
    // many open tabs scroll the bar; activate the control directly so the test does not depend on scroll position
    await this.tab('Open library').evaluate(press);
    await this.page.locator('.library').waitFor({state: 'visible'});
  }
  row(name: string) {
    return this.page.locator('.library-row').filter({has: this.page.getByRole('cell', {name, exact: true})});
  }
  async rowCount() {
    await this.openLibrary();
    const n = await this.page.locator('.library-row').count();
    await this.tab('New sequence').first().evaluate(press).catch(() => {});
    return n;
  }
  /** Presses the analytics toggle until it matches `on`; the step is untouched. */
  async setAnalytics(on: boolean) {
    const toggle = this.page.getByRole('button', {name: 'analytics', exact: true});
    if ((await toggle.getAttribute('aria-pressed')) !== String(on)) await toggle.evaluate(press);
    await until(`analytics ${on ? 'on' : 'off'}`, () => toggle.getAttribute('aria-pressed'), v => v === String(on));
  }
  /** Steps to the last turn (analytics then covers the whole sequence). */
  async gotoEnd() {
    for (let i = 0; i < 80; i++) {
      const [at, of] = (await this.step()).split('/');
      if (at === of) return;
      await this.button('Next turn').evaluate(press);
    }
    assert.fail('could not reach the end of the sequence');
  }
  async analyticsAtEnd() {
    await this.gotoEnd();
    await this.setAnalytics(true);
  }
  async setSpeed(label: string) {
    const btn = this.page.getByRole('button', {name: 'Playback speed', exact: true});
    await btn.click();
    await this.page.locator('.speed-menu').getByRole('option', {name: label, exact: true}).click();
  }
  /** Clicks the sticker at the given fraction of the well and returns its sticker id (`CORNERS:0/U`). */
  async pickCubeSticker(fx = 0.5, fy = 0.5): Promise<string> {
    await this.cube.scrollIntoViewIfNeeded();
    const box = (await this.cube.boundingBox())!;
    await this.cube.click({position: {x: Math.round(box.width * fx), y: Math.round(box.height * fy)}});
    return (await until('sticker selected', () => this.page.getByTestId('piece-swatches').getAttribute('data-sticker-id'), Boolean))!;
  }
  async pickCubePiece(): Promise<string> {
    return (await this.pickCubeSticker()).split('/')[0]!;
  }
  /** Opens the library and starts a fresh sequence tab. */
  async newSequence() {
    await this.openLibrary();
    await this.button('new sequence').click();
    await this.editor.waitFor({state: 'visible'});
    assert.equal(await this.editor.inputValue(), '');
  }
  /** Names the active sequence and waits until the library has stored it. */
  async name(name: string, text?: string) {
    if (text !== undefined) await this.type(text);
    await this.nameField.fill(name);
    await this.tab(name).waitFor();
    await this.settle(name);
  }
  async settle(name: string) {
    await until(`${name} saved`, async () => {
      await this.openLibrary();
      return this.row(name).count();
    }, n => n === 1);
    await this.tab(name).evaluate(press);
  }
  /** Chooses a library sequence through `$` completion, by typing its full name so the alias equals it. */
  async link(name: string) {
    await this.typeAtEnd(`$${name}`);
    const option = this.page.getByRole('option', {name, exact: true});
    await option.waitFor();
    await option.click();
    await until('completion closed', () => this.page.locator('.completion').isHidden());
  }
  async overlayKinds() {
    return this.overlay.locator('[data-kind]').evaluateAll(els => els.map(e => e.getAttribute('data-kind')!));
  }
  async overlaySignature() {
    return (await this.overlay.locator('g[data-kind]').evaluateAll(els =>
      els.map(e => [e.getAttribute('data-kind'), e.getAttribute('data-orbit'), e.getAttribute('data-cycle'), e.getAttribute('data-piece'), e.getAttribute('data-arcs')].join('|')))).sort().join('\n');
  }
  async box(label: string) {
    return (await this.page.getByRole('region', {name: label, exact: true}).boundingBox())!;
  }
}

/** Activates a control directly: a tab bar scrolled by many open tabs can cover its neighbours. */
export const press = (e: Element) => (e as HTMLElement).click();

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) <= 480;

/** The per-spec server `scripts/check.ts` starts: a fresh SQLite database that only this spec uses. */
export type Server = {db: string};
const root = new URL('../..', import.meta.url).pathname;

/** Runs the built `furl op` CLI against the spec's database and returns its JSON output. */
export async function furlOp(server: Server, args: string[], stdin?: string): Promise<any> {
  const child = Bun.spawn(['bun', `${root}dist/server/index.js`, 'op', '--db', server.db, ...args], {
    cwd: root, stdin: stdin === undefined ? 'ignore' : new TextEncoder().encode(stdin), stdout: 'pipe', stderr: 'pipe',
  });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(`furl op ${args.join(' ')} failed: ${err.trim()}`);
  return JSON.parse(out);
}
type Row = {table: string; id: string; rev: number; deleted: boolean; entry?: any; workspace?: any};
/** Live sequence rows on the server. */
export const serverRecords = async (server: Server): Promise<Row[]> => furlOp(server, ['list', 'records']);
export const serverWorkspaces = async (server: Server): Promise<Row[]> => furlOp(server, ['list', 'workspaces']);
/** The live server entry with this name, if any. */
export const serverEntry = async (server: Server, name: string) => (await serverRecords(server)).find(r => r.entry?.name === name)?.entry;
/** Writes an entry as another device would; the app receives it at its next sync. */
export const putEntry = (server: Server, entry: {id: string}) => furlOp(server, ['put', 'records', entry.id, '-'], JSON.stringify(entry));
export const deleteEntry = (server: Server, id: string) => furlOp(server, ['del', 'records', id]);
