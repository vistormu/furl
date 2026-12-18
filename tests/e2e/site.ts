import {assertRaisedAction, chooseDropdown, controlStyle} from './dropdown.mts';
// Site shell, issue 0008 (kebab-case names), 0009 (home portal) and 0010 (puzzles, setup, collection, workspace settings).
import {strict as assert} from 'node:assert';
import type {Browser, Locator, Page} from 'playwright';
import * as D from '../../src/domain/index.ts';
import {changelogHeadings, loadChangelog} from '../../src/domain/changelog.ts';
import {App, chooseSimplify, NAV, deleteEntry, furlOp, isMobile, putEntry, ready, serverEntry, serverWorkspaces, settledPose, suffix, until, type Server} from './kit.mts';

const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const columns = (page: Page, selector: string) => page.locator(selector).evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length);
const go = async (page: Page, url: string, path: string) => {
  await page.goto(new URL(path, url).href, NAV);
  await ready(page);
};
const crumbs = async (page: Page) => (await page.locator('.breadcrumb').innerText()).replace(/\s+/g, ' ').trim();
const nav = (page: Page) => page.getByRole('navigation', {name: 'Main navigation'});
const banner = (page: Page) => page.locator('.undo-banner');
const errorBanner = (page: Page) => page.locator('.notice-banner[data-kind="error"]');

async function homePage(page: Page, url: string) {
  const mobile = isMobile(page);
  await go(page, url, '');
  assert.equal(await page.getByRole('heading', {level: 1}).textContent(), 'explore twisty-puzzle algorithms before trying them by hand');
  assert.equal(await crumbs(page), 'you are here: furl » home');
  // Labeled navigation and right-aligned icon links, each with its own svg icon.
  const tabs = await nav(page).getByRole('link').evaluateAll(els => els.map(e => ({text: e.textContent!.trim(), svg: e.querySelectorAll('svg').length, href: e.getAttribute('href'), label: e.getAttribute('aria-label'), title: e.getAttribute('title'), current: e.getAttribute('aria-current')})));
  assert.deepEqual(tabs.map(t => t.text), ['home', 'puzzles', 'collection', 'guides', '', '']);
  assert.ok(tabs.every(t => t.svg === 1), 'each tab has its own icon');
  assert.equal(tabs[0]!.current, 'page');
  assert.deepEqual([tabs[4]!.href, tabs[4]!.label, tabs[4]!.title], ['/settings', 'settings', 'settings']);
  assert.deepEqual([tabs[5]!.href, tabs[5]!.label, tabs[5]!.title], ['https://github.com/vistormu/furl', 'GitHub', 'GitHub']);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({width: 390, height: 844});
  const bounds = await nav(page).getByRole('link').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return {left:r.left, right:r.right, top:r.top, bottom:r.bottom}; }));
  assert.ok(bounds.every(r => r.left >= 0 && r.right <= 390 && r.top === bounds[0]!.top && r.bottom === bounds[0]!.bottom), 'mobile nav fits on one row');
  await page.setViewportSize(viewport);
  await nav(page).getByRole('link', {name:'guides'}).click();
  assert.equal(await nav(page).getByRole('link', {name:'guides'}).getAttribute('aria-current'), 'page');
  await nav(page).getByRole('link', {name:'settings'}).click();
  assert.equal(await nav(page).getByRole('link', {name:'settings'}).getAttribute('aria-current'), 'page');
  await go(page, url, '');
  assert.equal(await nav(page).getByRole('link', {name: 'home'}).evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 215, 0)', 'active tab is yellow');
  // sections of the portal
  for (const name of ['welcome to furl', 'what furl does', 'sequence notation', 'news', 'specs', 'visitors'])
    assert.equal(await page.getByRole('region', {name, exact: true}).count(), 1, name);
  assert.equal(await page.getByRole('link', {name: 'open puzzles »', exact: true}).count(), 1);
  assert.equal(await page.getByRole('link', {name: mobile ? 'GitHub & donate' : 'GitHub & donations', exact: true}).count(), 1);
  assert.equal(await page.getByText('offline pwa, runs locally in your browser, no accounts or ads', {exact: true}).count(), 1);
  assert.equal(await page.getByRole('link', {name: 'support furl on GitHub »', exact: true}).getAttribute('href'), 'https://github.com/vistormu/furl');
  assert.equal(await page.locator('.card-note').count(), 5); // v0.4.0 added the agent card
  assert.equal(await page.locator('.notation tbody tr').count(), 5);
  assert.equal(await page.locator('.spec-table tr').count(), 5);
  // static analytics preview: a canvas plus drawn overlay arrows, not interactive
  const preview = page.getByTestId('home-preview');
  assert.equal(await preview.locator('canvas').count(), 1);
  await until('analytics overlay drawn', () => preview.locator('[data-furl="overlay"] [data-kind]').count(), n => n > 0);
  assert.equal(await preview.evaluate(e => getComputedStyle(e).pointerEvents), 'none');
  // footer badge names the product, not one puzzle
  const badges = await page.locator('.badges').textContent();
  assert.ok(badges!.includes('TWISTY PUZZLES') && !badges!.includes('3×3×3 ready'));
  // layout: portal columns on desktop, main content before the sidebar on a phone
  const at = async (name: string) => (await page.getByRole('region', {name, exact: true}).boundingBox())!;
  const [does, news] = [await at('what furl does'), await at('news')];
  if (mobile) {
    assert.ok(does.y < news.y, 'phone: main content before the sidebar');
    assert.ok(Math.abs(does.x - news.x) < 2, 'phone: one column');
  } else {
    assert.ok(news.x < does.x && Math.abs(news.y - does.y) < 40, 'desktop: sidebar on the left of the main column');
    assert.ok((await at('visitors')).y > (await at('specs')).y);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal overflow');
  assert.ok(!(await page.locator('body').innerText()).includes('·'), 'no centered middots');
  // nav and history
  await nav(page).getByRole('link', {name: 'puzzles'}).click();
  await page.waitForURL(/\/puzzles$/);
  assert.equal(await nav(page).getByRole('link', {name: 'puzzles'}).getAttribute('aria-current'), 'page');
  await page.goBack();
  await page.waitForURL(u => u.pathname === '/');
  assert.equal(await page.getByRole('heading', {level: 1}).count(), 1);
}

async function homeChangelog(page: Page, url: string) {
  const releases = loadChangelog();
  const portal = page.locator('.portal-main');
  const changelog = portal.getByRole('region', {name: 'changelog'});
  const news = page.getByRole('region', {name: 'news'});
  const sidebar = page.locator('.portal-side');
  const showOverview = async () => {
    await portal.getByRole('heading', {name: 'what furl does'}).waitFor();
    assert.equal(await portal.getByRole('heading', {name: 'sequence notation'}).count(), 1);
    assert.equal(await changelog.count(), 0);
    assert.equal(await sidebar.getByRole('link', {name: 'see more'}).getAttribute('aria-expanded'), 'false');
  };
  await go(page, url, '');
  const latest = releases[0]!;
  assert.equal(await news.locator('.news-title').textContent(), `${latest.version} (${latest.date})`);
  assert.equal(await news.locator('.news-summary').textContent(), latest.summary);
  const preview = page.getByTestId('home-preview');
  await preview.evaluate(e => e.setAttribute('data-changelog-test', 'mounted'));
  const viewport = page.viewportSize()!;
  await page.setViewportSize({width: 390, height: 844});
  const fitsPhone = (locator: Locator) => locator.evaluate(e => {
    const {left, right, width} = e.getBoundingClientRect();
    return width > 0 && left >= 0 && right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
  });
  const seeMore = news.locator('.box-body').getByRole('link', {name: 'see more'});
  assert.ok(await fitsPhone(seeMore), 'phone: see more fits without horizontal overflow');
  const supportLink = page.locator('.visitors .support a');
  assert.deepEqual(await controlStyle(seeMore), await controlStyle(supportLink));
  assert.deepEqual(await controlStyle(seeMore.locator('..')), await controlStyle(supportLink.locator('..')));
  assert.equal(await news.locator('.box-body .support a').count(), 1);
  assert.deepEqual(await seeMore.evaluate(e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.boxShadow]; }), ['rgb(26, 63, 204)', 'rgba(0, 0, 0, 0)', 'none']);
  await page.evaluate(() => window.scrollTo(0, 100));
  const beforeChangelog = await page.evaluate(() => window.scrollY);
  assert.ok(beforeChangelog > 0);
  await seeMore.evaluate((e: HTMLElement) => e.click());
  await page.waitForURL(/\/#changelog$/);
  await changelog.waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), beforeChangelog);
  assert.ok(await fitsPhone(changelog), 'phone: changelog fits without horizontal overflow');
  // `back` (history.back) returns to the overview at the same scroll position instead of jumping to the top
  assert.equal(await page.evaluate(() => history.scrollRestoration), 'manual');
  await sidebar.getByRole('link', {name: 'back'}).evaluate((e: HTMLElement) => e.click());
  await page.waitForURL(u => !u.hash);
  await showOverview();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.scrollY), beforeChangelog, 'back keeps the scroll position');
  await page.goForward();
  await changelog.waitFor();
  await page.goBack();
  await showOverview();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.scrollY), beforeChangelog, 'browser back keeps the scroll position');
  // leaving for another page and coming back with the browser's back button restores the scroll position of the entry
  await nav(page).getByRole('link', {name: 'puzzles'}).evaluate((e: HTMLElement) => e.click());
  await page.waitForURL(/\/puzzles$/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.goBack();
  await page.waitForURL(u => u.pathname === '/');
  await showOverview();
  await until('scroll restored on popstate', () => page.evaluate(() => window.scrollY), y => y === beforeChangelog);
  // the home page was mounted again: mark the new mount so the later same-page checks still prove it is kept
  await preview.evaluate(e => e.setAttribute('data-changelog-test', 'mounted'));
  await sidebar.getByRole('link', {name: 'see more'}).evaluate((e: HTMLElement) => e.click());
  await page.waitForURL(/\/#changelog$/);
  await changelog.waitFor();
  await page.setViewportSize(viewport);
  assert.equal(await portal.getByRole('heading', {name: 'what furl does'}).count(), 0);
  assert.equal(await portal.getByRole('heading', {name: 'sequence notation'}).count(), 0);
  assert.equal(await preview.getAttribute('data-changelog-test'), 'mounted');
  assert.deepEqual(await changelog.getByRole('heading', {level: 3}).allTextContents(),
    releases.map(r => `${r.version} (${r.date})`));
  for (const name of changelogHeadings) {
    assert.ok(await changelog.getByRole('heading', {name, exact: true, level: 4}).count(), name);
  }
  const back = sidebar.getByRole('link', {name: 'back'});
  assert.equal(await back.getAttribute('aria-expanded'), 'true');
  assert.equal(await back.evaluate(e => getComputedStyle(e).color), 'rgb(26, 63, 204)');
  assert.equal(await back.getAttribute('href'), '/');
  assert.equal(await changelog.locator('header button').count(), 0);
  await page.goBack();
  await showOverview();
  assert.equal(await preview.getAttribute('data-changelog-test'), 'mounted');
  await page.goForward();
  await changelog.waitFor();
  await page.reload(NAV);
  await ready(page);
  await changelog.waitFor();
  assert.equal(await changelog.locator('header button').count(), 0);
  await news.locator('.box-body .support').getByRole('link', {name: 'back'}).click();
  await page.waitForURL(u => !u.hash);
  await showOverview();

  await go(page, url, '?from=site#changelog');
  await changelog.waitFor();
  await sidebar.getByRole('link', {name: 'back'}).click();
  await page.waitForURL(u => u.search === '?from=site' && !u.hash);
  await showOverview();
}

async function visitors(page: Page, url: string) {
  const viewport = page.viewportSize()!;
  await go(page, url, '');
  await page.setViewportSize({width: 390, height: 600});
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
  const near = (got: number, want: number) => Math.abs(got - want) <= 2;
  // Allow the initial page to finish rendering before setting a test position.
  const settled = () => page.evaluate(() => new Promise<void>(done => { let n = 0; const tick = () => (++n > 30 ? done() : requestAnimationFrame(tick)); tick(); }));
  const press = (name: string) => nav(page).getByRole('link', {name, exact: true}).evaluate((e: HTMLElement) => e.click());
  await settled();
  await page.evaluate(() => window.scrollTo(0, 100));
  const homeY = await scrollY();
  assert.ok(near(homeY, 100), 'home scrolled to 100');
  await page.evaluate(() => window.scrollTo(0, 250));
  const chrome = await page.locator('.sticky-chrome').boundingBox();
  const navBox = await nav(page).boundingBox();
  const crumbBox = await page.locator('.breadcrumb').boundingBox();
  assert.ok(chrome && navBox && crumbBox && Math.abs(chrome.y) < 1 && Math.abs(navBox.y) < 1 && Math.abs(crumbBox.y - navBox.y - navBox.height) < 1, 'navigation and breadcrumb stick together at the top');
  assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) >= chrome!.height, 'scroll targets clear the sticky header');
  assert.ok((await page.locator('.banner').boundingBox())!.y < 0, 'banner scrolls away');
  await page.evaluate(() => window.scrollTo(0, 100));
  await page.evaluate(() => {
    const view = document.querySelector('#view')!;
    (window as any).__emptiedView = false;
    new MutationObserver(() => { if (!view.children.length) (window as any).__emptiedView = true; }).observe(view, {childList: true});
  });
  await press('puzzles');
  await page.waitForURL(/\/puzzles$/);
  await ready(page);
  assert.equal(await scrollY(), 0, 'a route not seen before starts at the top');
  assert.equal(await page.evaluate(() => (window as any).__emptiedView), false, 'the previous view stays populated until the swap');
  await settled();
  await page.evaluate(() => window.scrollTo(0, 250));
  const puzzlesY = await scrollY();
  assert.ok(near(puzzlesY, 250), 'puzzles scrolled to 250');
  await press('collection');
  await page.waitForURL(/\/collection$/);
  await ready(page);
  assert.equal(await scrollY(), 0, 'collection starts at the top');
  // each history entry gets its own position back
  await page.goBack();
  await page.waitForURL(/\/puzzles$/);
  await until('back restores the puzzles entry', scrollY, y => near(y, puzzlesY));
  await page.goBack();
  await page.waitForURL(u => u.pathname === '/');
  await until('back restores the home entry', scrollY, y => near(y, homeY));
  await page.goForward();
  await page.waitForURL(/\/puzzles$/);
  await until('forward restores the puzzles entry', scrollY, y => near(y, puzzlesY));
  await press('home');
  await until('home tab comes back where it was left', scrollY, y => near(y, homeY));
  await page.setViewportSize(viewport);
  const browser = page.context().browser() as Browser;
  const count = async (p: Page) => ((await (await p.request.get(new URL('api/visitors', url).href)).json()) as {count: number}).count;
  const read = async (p: Page) => Number(await p.getByTestId('visitor-count').textContent());
  const before = await count(page);
  const fresh = await (await browser.newContext(page.context().browser() ? {viewport: page.viewportSize() ?? undefined} : {})).newPage();
  try {
    await go(fresh, url, '');
    await until('led shows the counted visit', () => fresh.getByTestId('visitor-count').textContent(), t => /^\d{6}$/.test(t!) && Number(t) === before + 1);
    assert.equal(await count(fresh), before + 1, 'first home visit of a session counts once');
    await fresh.reload(NAV);
    await ready(fresh);
    await until('led still shows the count', () => read(fresh), n => n === before + 1);
    await go(fresh, url, 'puzzles');
    await go(fresh, url, '');
    assert.equal(await count(fresh), before + 1, 'reloads and navigation inside one session do not recount');
  } finally { await fresh.context().close(); }
  const other = await (await browser.newContext()).newPage();
  try {
    await go(other, url, '');
    await until('a new session counts', () => count(other), n => n === before + 2);
  } finally { await other.context().close(); }
  // the counter is server state: a cross-origin write is refused
  const refused = await page.request.post(new URL('api/visitors', url).href, {headers: {origin: 'https://evil.example'}});
  assert.equal(refused.status(), 403);
}

/** 0069: a window collapses through its flat header chevron, stays collapsed across reload and navigation, and expands again. */
async function collapsibleWindow(page: Page, url: string, route: string, name: string, content: string) {
  const window = () => page.getByRole('region', {name, exact: true});
  const toggle = () => window().getByRole('button', {name: `Collapse ${name}`, exact: true});
  const expand = () => window().getByRole('button', {name: `Expand ${name}`, exact: true});
  const body = () => window().locator('.box-body');
  assert.equal(await window().getByRole('heading', {name, exact: true}).count(), 1, 'the heading name excludes the toggle');
  assert.equal(await window().locator('.box-head > h2 button').count(), 0);
  assert.equal(await toggle().getAttribute('aria-expanded'), 'true', 'windows start expanded');
  assert.equal(await toggle().getAttribute('aria-controls'), await body().getAttribute('id'));
  assert.equal(await toggle().evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'the banner toggle has no fill');
  assert.equal(await toggle().evaluate(e => getComputedStyle(e).boxShadow), 'none');
  assert.ok(await window().locator(content).first().isVisible());
  await toggle().focus();
  await page.keyboard.press('Enter');
  assert.equal(await expand().getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Space');
  assert.equal(await toggle().getAttribute('aria-expanded'), 'true', 'Space expands again');
  await page.keyboard.press('Space');
  assert.equal(await expand().getAttribute('aria-expanded'), 'false');
  assert.equal(await body().isVisible(), false, 'a collapsed window hides its body');
  assert.equal(await window().locator(content).first().isVisible(), false);
  await go(page, url, route);
  assert.equal(await body().isVisible(), false, 'collapsed windows persist across reload');
  await nav(page).getByRole('link', {name: route === 'puzzles' ? 'collection' : 'puzzles', exact: true}).click();
  await page.waitForURL(route === 'puzzles' ? /\/collection$/ : /\/puzzles$/);
  await nav(page).getByRole('link', {name: route, exact: true}).click();
  await page.waitForURL(new RegExp(`/${route}$`));
  assert.equal(await body().isVisible(), false, 'collapsed windows persist across navigation');
  await expand().click();
  assert.equal(await toggle().getAttribute('aria-expanded'), 'true');
  assert.ok(await window().locator(content).first().isVisible(), 'expanding restores the window');
  await go(page, url, route);
  assert.ok(await window().locator(content).first().isVisible(), 'expanded stays expanded');
}

async function puzzlesAndSetup(page: Page, url: string) {
  const mobile = isMobile(page);
  await go(page, url, 'puzzles');
  assert.equal(await crumbs(page), 'you are here: furl » puzzles');
  const tiles = page.locator('.tile');
  await collapsibleWindow(page, url, 'puzzles', 'cuboids', '.tile');
  assert.deepEqual(await page.locator('.puzzle-category h2').allInnerTexts(), ['nxnxn', 'cuboids', '3x3x3 modifications', 'bandaged']);
  const named = async (category: string) => (await page.getByRole('region', {name: category}).locator('.tile').allInnerTexts()).map(t => t.trim());
  assert.deepEqual(await named('nxnxn'), ['2×2×2', '3×3×3', '4×4×4', '5×5×5', '6×6×6', '7×7×7', '8×8×8', '9×9×9'], 'each puzzle tile shows only its name');
  assert.deepEqual(await named('cuboids'), ['2×2×3', '2×3×4', '3×3×2', '3×3×4', '3×4×5']);
  assert.deepEqual(await named('3x3x3 modifications'), ['mixup 3×3×3', 'super 3×3×3']);
  const ORES = ['amethyst', 'cobalt', 'coal', 'copper', 'diamond', 'emerald', 'gold', 'iron', 'nickel', 'obsidian', 'opal', 'platinum', 'quartz', 'ruby', 'sapphire', 'silver', 'tin', 'topaz'];
  assert.deepEqual(await named('bandaged'), ['mondrian cube', 'pocket cube', ...ORES.map(o => `${o} ore`)].sort((a, b) => a.localeCompare(b, undefined, {numeric: true})));
  assert.equal(await tiles.first().locator('.thumb-well').count(), 1);
  assert.equal(await tiles.locator('.thumb-well img').count(), await tiles.count(), 'every puzzle has a rendered thumbnail');
  assert.ok(await tiles.locator('.thumb-well img').evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)), 'puzzle thumbnails decode cleanly');
  // Retain the solved image across navigation to detect preview/solved cache collisions.
  const solvedThumbnail = await page.locator('.tile[data-puzzle="3x3x3"] img').getAttribute('src');
  await nav(page).getByRole('link', {name: 'collection'}).click();
  await nav(page).getByRole('link', {name: 'puzzles'}).click();
  assert.equal(await page.locator('.tile[data-puzzle="3x3x3"] img').getAttribute('src'), solvedThumbnail);
  for (const category of ['nxnxn', 'cuboids', '3x3x3 modifications', 'bandaged']) assert.equal(await columns(page, `.puzzle-category[aria-label="${category}"] .grid`), mobile ? 2 : 3, category);
  await page.locator('.tile[data-puzzle="3x3x3"]').click();
  await page.waitForURL(/\/puzzles\/3x3x3\/setup$/);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await crumbs(page), mobile ? 'you are here: puzzles » 3×3×3 » setup' : 'you are here: furl » puzzles » 3×3×3 » setup');
  assert.equal(await nav(page).getByRole('link', {name: 'puzzles'}).getAttribute('aria-current'), 'page');

  // workspace box
  assert.equal(await page.getByRole('region', {name: 'workspace', exact: true}).count(), 1);
  const name = page.getByLabel('name', {exact: true});
  assert.equal(await name.inputValue(), 'my 3×3×3');
  assert.equal(await page.locator('#ws-view').evaluate(e => (e as HTMLButtonElement).value), 'iso-ufr');
  assert.equal(await page.locator('#ws-view').locator('span').first().textContent(), 'UFR');
  await page.locator('#ws-view').click();
  assert.deepEqual(await page.locator(`#${await page.locator('#ws-view').getAttribute('aria-controls')}`).getByRole('option').allTextContents(),
    ['UFR', 'UFL', 'UBR', 'UBL', 'DFR', 'DFL', 'DBR', 'DBL', 'F', 'B', 'R', 'L', 'U', 'D']);
  await page.keyboard.press('Escape');
  assert.equal(await page.getByTestId('color-trigger').locator('.swatch').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#e7f0fb'));
  assert.equal(await page.getByRole('button', {name: 'create workspace »', exact: true}).count(), 1);
  assert.equal(await page.getByRole('button', {name: 'reset defaults', exact: true}).count(), 0, 'setup has no destructive actions');

  // primitives: defaults, selection, readout and playback of the selected primitive
  const symbols = () => page.locator('.prim-row .sym').allTextContents();
  assert.deepEqual((await symbols()).slice(0, 6), ['U', 'R', 'F', 'D', 'L', 'B']);
  const readout = page.getByTestId('primitive-readout');
  assert.equal(await readout.textContent(), 'R: right face, 90°');
  assert.equal(await page.locator('.prim-row.is-selected .sym').textContent(), 'R');
  await page.locator('.prim-row[data-symbol="Rw"]').click();
  assert.equal(await readout.textContent(), 'Rw: right 2 layers, 90°');
  await page.getByRole('button', {name: 'Play primitive', exact: true}).click();
  await page.getByRole('button', {name: 'Rotate view right', exact: true}).click();
  assert.equal(await page.locator('.prim-row .row-remove').count(), await page.locator('.prim-row').count(), 'every primitive, defaults included, can be removed');
  assert.equal(await page.locator('.prim-row .row-edit').count(), 0);
  assert.equal(await page.getByRole('button', {name: 'save', exact: true}).count(), 0);

  // custom primitives use a separate add mode and inline validation
  const add = page.getByRole('button', {name: mobile ? 'add primitive' : 'add', exact: true});
  const problem = page.locator('.prim-error');
  const symbol = page.getByRole('textbox', {name: 'Primitive symbol', exact: true});
  const legal = page.getByRole('button', {name: 'Legal move', exact: true});
  await add.click();
  await symbol.fill('u2');
  await chooseDropdown(legal, 'Uw2');
  await add.click();
  assert.equal(await problem.textContent(), 'a symbol is letters only');
  await symbol.fill('R');
  await add.click();
  assert.equal(await problem.textContent(), 'R is already a primitive');
  await symbol.fill('flip');
  await add.click();
  assert.equal(await errorBanner(page).count(), 0);
  await add.click();
  await symbol.fill('top');
  await chooseDropdown(legal, 'U');
  await add.click();
  assert.deepEqual((await symbols()).slice(-2), ['flip', 'top']);
  const flip = page.locator('.prim-row[data-symbol="flip"]');
  assert.equal(await flip.locator('.mv').textContent(), 'top 2 layers, 180°');
  assert.equal(await flip.locator('.sym').evaluate(e => getComputedStyle(e).color), 'rgb(30, 158, 74)', 'custom rows are green');
  assert.equal(await page.locator('.prim-row.is-selected .sym').textContent(), 'top');
  assert.equal(await readout.textContent(), 'top: top face, 90°');
  assert.equal(await page.locator('.prim-row[data-symbol="top"] .row-remove').getAttribute('aria-label'), 'Remove primitive top');

  // 2000s colour picker
  await page.getByTestId('color-trigger').click();
  const picker = page.getByRole('dialog', {name: 'background color', exact: true});
  await picker.waitFor();
  assert.equal(await picker.locator('.preset').count(), 8);
  assert.equal(await picker.locator('.sv').count(), 1);
  assert.equal(await picker.locator('.hue').count(), 1);
  const swatch = picker.getByLabel('selected color');
  const hex = picker.getByLabel('hex color');
  await hex.fill('123456');
  assert.equal(await swatch.getAttribute('data-color'), '#123456');
  assert.equal(await page.getByTestId('color-trigger').locator('.swatch').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#123456'));
  await picker.getByRole('button', {name: 'preset #def0e4', exact: true}).click();
  assert.equal(await hex.inputValue(), '#def0e4');
  assert.equal(await page.getByTestId('color-trigger').locator('.swatch').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#def0e4'));
  assert.equal(await page.getByTestId('primitive-preview').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#def0e4'), 'preview well takes the background');
  const sv = (await picker.locator('.sv').boundingBox())!;
  await page.mouse.click(sv.x + sv.width * 0.5, sv.y + sv.height * 0.5);
  const picked = await swatch.getAttribute('data-color');
  assert.match(picked!, /^#[0-9a-f]{6}$/);
  assert.notEqual(picked, '#def0e4', 'clicking the square picks a colour');
  const hue = (await picker.locator('.hue').boundingBox())!;
  await page.mouse.click(hue.x + hue.width / 2, hue.y + hue.height * 0.66);
  assert.notEqual(await swatch.getAttribute('data-color'), picked, 'the hue slider changes the colour');
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button, main select, main input, main [role=option]')]
    .filter(e => e.offsetParent !== null && !e.closest('[hidden]'))
    .map(e => ({name: e.getAttribute('aria-label') ?? e.textContent!.trim().slice(0, 20), box: e.getBoundingClientRect()}))
    .filter(({box}) => box.width > 0 && (box.height < 24 || box.width < 24))
    .map(({name, box}) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`));
  assert.deepEqual(small, [], 'setup and picker touch targets are at least 24px');
  await picker.getByRole('button', {name: 'preset #efe7d2', exact: true}).click();
  await picker.getByRole('button', {name: 'Close color picker', exact: true}).click();
  assert.equal(await picker.isHidden(), true);
  await chooseDropdown(page.locator('#ws-view'), 'front');

  const workspaceName = `wide-${suffix()}`;
  await name.fill(workspaceName);
  await page.evaluate(() => window.scrollTo(0, 100));
  assert.ok(await page.evaluate(() => window.scrollY) > 0);
  await page.getByRole('button', {name: 'create workspace »', exact: true}).evaluate((e: HTMLElement) => e.click());
  await page.locator('.sequences').waitFor();
  await ready(page);
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'programmatic navigation starts at the top');
  const wsPath = new URL(page.url()).pathname;
  assert.match(wsPath, /^\/workspace\/[0-9a-f-]{36}$/);
  assert.equal(await crumbs(page), mobile ? `you are here: collection » ${workspaceName} » library settings` : `you are here: furl » collection » ${workspaceName} » library settings`);
  assert.equal(await nav(page).getByRole('link', {name: 'collection'}).getAttribute('aria-current'), 'page');
  return {wsPath, workspaceName};
}

async function workspaceUsesSetup(page: Page, url: string, wsPath: string) {
  const app = new App(page, url);
  const well = page.getByTestId('cube-well');
  assert.equal(await well.evaluate(e => getComputedStyle(e).backgroundColor), rgb('#efe7d2'), 'well takes the workspace background');
  assert.equal(await well.getAttribute('data-view'), 'front');
  await page.getByRole('button', {name: 'new sequence', exact: true}).click();
  await app.editor.waitFor();
  await app.type('top flip R');
  await app.waitExpansion('top flip R');
  await until('custom symbols highlight as moves', () => page.locator('.highlight .token-move').allTextContents(), t => t.join(' ') === 'top flip R');
  await app.type('top flip D2');
  assert.equal(await app.diagnostic.textContent(), '', 'a custom symbol takes a count like any move');
  await app.type("top2");
  await until('digits after a custom symbol are a count', () => app.expansion(), v => v === 'top2');
  await app.type('Z');
  await until('unknown symbol flagged', () => page.locator('.highlight .token-invalid').count(), n => n > 0);
  await app.type('top flip');
  await app.waitExpansion('top flip');
  await app.button('Next turn').click();
  await app.button('Next turn').click();
  assert.equal(await app.step(), '02/02');
  // each open sequence keeps its own position across tab switches
  await page.getByRole('tab', {name: 'Open library', exact: true}).click();
  await page.getByRole('button', {name: 'new sequence', exact: true}).click();
  await app.type("R U R'");
  await app.waitExpansion("R U R'");
  await app.button('Go to end').click();
  assert.equal(await app.step(), '03/03');
  await app.button('Previous turn').click();
  const tabButton = () => page.locator('.sequence-tabs .seq-tab-btn').first();
  await tabButton().click();
  assert.equal(await app.editor.inputValue(), 'top flip');
  assert.equal(await app.step(), '02/02', 'the first sequence keeps its position');
  await tabButton().click();
  assert.equal(await app.step(), '02/03', 'the second sequence keeps its position');
  await tabButton().click();
  assert.equal(await app.step(), '02/02');
  // a second workspace keeps its own tabs
  await go(page, url, 'puzzles/3x3x3/setup');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  assert.equal(await page.locator('.library').isVisible(), true, 'the new workspace has its own empty tab state');
  assert.equal(await page.getByTestId('cube-well').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#e7f0fb'));
  assert.equal(await app.step(), '00/00');
  await go(page, url, wsPath.slice(1));
  assert.equal(await app.editor.inputValue(), 'top flip', 'the first workspace restores its tab after a full reload');
  await app.waitExpansion('top flip');
}

async function collection(page: Page, url: string, workspaceName: string) {
  const mobile = isMobile(page);
  await nav(page).getByRole('link', {name: 'collection'}).click();
  await page.waitForURL(/\/collection$/);
  await until('collection rendered', () => crumbs(page), t => t === 'you are here: furl » collection');
  const tile = page.locator('.tile').filter({hasText: workspaceName});
  assert.equal(await tile.count(), 1);
  const previewThumbnail = await tile.locator('img').getAttribute('src');
  await nav(page).getByRole('link', {name: 'puzzles'}).click();
  assert.notEqual(await page.locator('.tile[data-puzzle="3x3x3"] img').getAttribute('src'), previewThumbnail, 'solved puzzle image differs from the collection scramble, even with cached previews');
  await nav(page).getByRole('link', {name: 'collection'}).click();
  assert.equal(await tile.locator('.tile-tag').textContent(), '3×3×3');
  assert.equal(await tile.locator('.tile-name').textContent(), workspaceName);
  assert.equal(await tile.locator('.thumb-well').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#efe7d2'), 'each tile shows its workspace background');
  assert.ok((await page.locator('.tile .thumb-well').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundColor))).includes(rgb('#e7f0fb')), 'the second workspace keeps the default background');
  assert.ok((await page.locator('.tile').count()) >= 2);
  assert.equal(await columns(page, '.collection .grid'), mobile ? 2 : 3);
  assert.equal(await page.getByRole('link', {name: 'new puzzle', exact: true}).getAttribute('href'), '/puzzles');
  await page.getByRole('link', {name: 'new puzzle', exact: true}).click();
  await page.waitForURL(/\/puzzles$/);
  await nav(page).getByRole('link', {name: 'collection'}).click();
  await tile.click();
  await page.locator('.sequences').waitFor();
}

async function collectionCategories(page: Page, url: string, wsPath: string, workspaceName: string) {
  const heads = () => page.locator('.box.collection h2, .box.collection-category h2').allTextContents();
  const section = (name: string) => page.locator('.box.collection-category, .box.collection').filter({has: page.locator('h2', {hasText: new RegExp(`^${name}$`)})});
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const category = () => page.getByLabel('category', {exact: true});
  await go(page, url, 'collection');
  assert.deepEqual(await heads(), ['collection'], 'no categories keeps the single window');
  assert.equal(await page.locator('.categories-box').count(), 0, 'there is no categories box');
  await collapsibleWindow(page, url, 'collection', 'collection', '.tile');
  assert.equal(await page.locator('.box.collection .grid-actions').getByRole('link', {name: 'new puzzle', exact: true}).count(), 1);
  // workspace settings: free text, saved on input
  await go(page, url, `${wsPath.slice(1)}/settings`);
  await category().focus();
  assert.equal(await page.locator('#ws-categories').isVisible(), false, 'no suggestions without categories');
  await category().fill('Alpha');
  await go(page, url, 'collection');
  assert.deepEqual(await heads(), ['Alpha', 'uncategorized'], 'a category appears on the fly');
  assert.equal(await section('Alpha').locator('.tile').filter({hasText: workspaceName}).count(), 1);
  // setup suggests existing categories, matches case-insensitively and keeps it on reset defaults
  await go(page, url, 'puzzles/3x3x3/setup');
  await category().focus();
  const menu = page.locator('#ws-categories');
  assert.deepEqual(await menu.locator('[role=option]').allTextContents(), ['Alpha']);
  const input = (await category().boundingBox())!;
  const popup = (await menu.locator('..').boundingBox())!;
  assert.ok(Math.abs(popup.x - input.x) <= 1 && Math.abs(popup.width - input.width) <= 1);
  assert.ok(Math.abs(popup.y - input.y - input.height - 4) <= 1 || Math.abs(popup.y + popup.height - input.y + 4) <= 1);
  await page.keyboard.press('Escape');
  assert.equal(await menu.isVisible(), false);
  await category().fill('zzz');
  assert.equal(await menu.isVisible(), false, 'no matches hides the menu');
  await page.getByRole('button', {name: 'Show categories'}).click();
  await menu.locator('[role=option]', {hasText: 'Alpha'}).click();
  assert.equal(await category().inputValue(), 'Alpha', 'clicking a suggestion selects it');
  assert.equal(await menu.isVisible(), false);
  await category().fill('al');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await category().inputValue(), 'Alpha', 'keyboard selects a suggestion');
  await category().fill('alpha');
  await page.getByLabel('name', {exact: true}).fill('categorised setup');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await page.getByRole('button', {name: 'reset defaults', exact: true}).click();
  assert.equal(await category().inputValue(), 'alpha');
  await go(page, url, 'collection');
  assert.deepEqual(await heads(), ['Alpha', 'uncategorized'], 'groups merge case-insensitively with the first-seen casing');
  // 0064: neighbouring category windows wear different banner tones of the active palette
  const tones = await page.locator('.box.collection-category').evaluateAll(els => els.map(e => [e.className, getComputedStyle(e.querySelector('h2')!).backgroundColor]));
  assert.deepEqual(tones.map(([c]) => c!.match(/tone-(\w+)/)?.[1]), ['green', 'navy']);
  assert.notEqual(tones[0]![1], tones[1]![1], 'category banners differ');
  assert.equal(await section('Alpha').locator('.tile').count(), 2);
  await collapsibleWindow(page, url, 'collection', 'Alpha', '.tile');
  await collapsibleWindow(page, url, 'collection', 'uncategorized', '.tile');
  assert.equal(await page.locator('.box.collection-category .grid-actions').count(), 0);
  assert.equal(await page.locator('.grid-actions').getByRole('link', {name: 'new puzzle', exact: true}).count(), 1);
  // a 60-character name wraps without horizontal overflow
  const long = 'm'.repeat(60);
  await go(page, url, `${wsPath.slice(1)}/settings`);
  await category().fill(long);
  await go(page, url, 'collection');
  assert.equal(await section(long).count(), 1);
  const wide = page.viewportSize()!;
  await page.setViewportSize({width: 390, height: 844});
  assert.equal(await overflow() <= 0, true, 'a 60-character category name does not overflow at 390px');
  await page.setViewportSize(wide);
  // "uncategorized" and empty clear the category
  await go(page, url, `${wsPath.slice(1)}/settings`);
  await category().fill('UnCategorized');
  await go(page, url, 'collection');
  assert.equal(await section(long).count(), 0, 'clearing the category removes its window');
  assert.deepEqual(await heads(), ['alpha', 'uncategorized']);
  await page.locator('.tile').filter({hasText: 'categorised setup'}).click();
  await page.locator('.sequences').waitFor();
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await category().fill('');
  await page.getByRole('button', {name: 'delete workspace', exact: true}).click();
  await page.waitForURL(/\/collection$/);
  assert.deepEqual(await heads(), ['collection'], 'no categories left: single window again');
  assert.equal(await overflow() <= 0, true);
  await go(page, url, wsPath.slice(1));
}

async function settingsPage(page: Page, url: string, wsPath: string, workspaceName: string, server: Server) {
  const mobile = isMobile(page);
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await page.waitForURL(u => u.pathname === `${wsPath}/settings`);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await crumbs(page), mobile ? `you are here: collection » ${workspaceName} » settings « workspace` : `you are here: furl » collection » ${workspaceName} » settings « workspace`);
  assert.equal(await page.getByRole('link', {name: '« workspace', exact: true}).getAttribute('href'), wsPath);
  assert.equal(await nav(page).getByRole('link', {name: 'collection'}).getAttribute('aria-current'), 'page');
  assert.equal(await page.getByRole('button', {name: 'create workspace »', exact: true}).count(), 0);
  assert.equal(await page.getByRole('button', {name: 'reset defaults', exact: true}).count(), 1);
  assert.equal(await page.getByRole('button', {name: 'delete workspace', exact: true}).count(), 1);
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), workspaceName);
  assert.equal(await page.getByTestId('primitive-preview').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#efe7d2'));
  assert.equal(await page.locator('#ws-view').evaluate(e => (e as HTMLButtonElement).value), 'front');
  assert.deepEqual((await page.locator('.prim-row .sym').allTextContents()).slice(-2), ['flip', 'top'], 'custom primitives persisted');

  // every change saves immediately
  const renamed = `${workspaceName}-x`;
  await page.getByLabel('name', {exact: true}).fill(renamed);
  await chooseDropdown(page.locator('#ws-view'), 'iso-dbl');
  await page.getByTestId('color-trigger').click();
  await page.getByRole('button', {name: 'preset #e9e7fa', exact: true}).click();
  await page.getByRole('button', {name: 'Close color picker', exact: true}).click();
  await page.locator('.prim-row[data-symbol="top"] .row-remove').click();
  assert.equal(await banner(page).locator('span').textContent(), 'primitive "top" removed');
  assert.equal(await page.locator('.prim-row[data-symbol="top"]').count(), 0);
  await banner(page).getByRole('button', {name: 'undo', exact: true}).click();
  assert.equal(await page.locator('.prim-row[data-symbol="top"]').count(), 1, 'undo restores the removed primitive');
  assert.deepEqual((await page.locator('.prim-row .sym').allTextContents()).slice(-2), ['flip', 'top'], 'restored in its place');
  await page.locator('.prim-row[data-symbol="top"] .row-remove').click();
  await until('removal reaches the server', async () => (await serverWorkspaces(server)).find(w => w.id === wsPath.split('/').filter(Boolean).at(-1))?.workspace?.primitives?.some((p: {symbol: string}) => p.symbol === 'top'), has => has === false, 15000);
  await page.reload(NAV);
  await ready(page);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), renamed, 'name saved');
  assert.equal(await page.locator('#ws-view').evaluate(e => (e as HTMLButtonElement).value), 'iso-dbl', 'default view saved');
  assert.equal(await page.getByTestId('color-trigger').locator('.swatch').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#e9e7fa'), 'background saved');
  assert.deepEqual((await page.locator('.prim-row .sym').allTextContents()).slice(-1), ['flip'], 'removed primitive saved');

  // reset defaults runs at once and is undoable for ~5 s
  await page.getByRole('button', {name: 'reset defaults', exact: true}).click();
  assert.equal(await banner(page).count(), 1);
  assert.equal(await banner(page).locator('span').textContent(), 'primitives reset to defaults');
  assert.equal(await banner(page).evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(27, 42, 92)', 'navy banner');
  assert.match(await banner(page).evaluate(e => getComputedStyle(e).borderTopColor), /^rgb\(255, 215, 0\)$/, 'yellow border');
  assert.equal(await banner(page).getByRole('button').count(), 1);
  assert.equal(await page.locator('.prim-row[data-symbol="flip"]').count(), 0);
  assert.equal(await page.locator('.prim-row').count(), 18);
  await banner(page).getByRole('button', {name: 'undo', exact: true}).click();
  assert.equal(await banner(page).count(), 0);
  assert.equal(await page.locator('.prim-row[data-symbol="flip"]').count(), 1, 'undo restores the primitives');
  await page.getByRole('button', {name: 'reset defaults', exact: true}).click();
  await banner(page).waitFor();
  await banner(page).waitFor({state: 'detached', timeout: 8000});
  assert.equal(await page.locator('.prim-row[data-symbol="flip"]').count(), 0, 'the banner expires without undoing');

  // delete workspace runs at once and is undoable
  const before = (await go(page, url, 'collection'), await page.locator('.tile').count());
  await page.locator('.tile').filter({hasText: renamed}).click();
  await page.locator('.sequences').waitFor();
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await page.getByRole('button', {name: 'delete workspace', exact: true}).waitFor();
  await page.getByRole('button', {name: 'delete workspace', exact: true}).click();
  await page.waitForURL(/\/collection$/);
  assert.equal(await banner(page).locator('span').textContent(), 'workspace deleted');
  assert.equal(await page.locator('.tile').count(), before - 1);
  assert.equal(await page.locator('.tile').filter({hasText: renamed}).count(), 0);
  await banner(page).getByRole('button', {name: 'undo', exact: true}).click();
  await page.locator('.tile').filter({hasText: renamed}).waitFor();
  assert.equal(await page.locator('.tile').count(), before, 'undo restores the workspace');
  await page.locator('.tile').filter({hasText: renamed}).click();
  await page.locator('.sequences').waitFor();
  assert.equal(await page.getByTestId('cube-well').evaluate(e => getComputedStyle(e).backgroundColor), rgb('#e9e7fa'));
  // a deleted workspace's address is a dead end, not a crash
  await go(page, url, 'workspace/00000000-0000-0000-0000-000000000000');
  assert.equal(await page.getByRole('region', {name: 'not found', exact: true}).count(), 1);
}

async function phoneInputs(page: Page, url: string) {
  if (!isMobile(page)) return;
  await go(page, url, 'puzzles/3x3x3/setup');
  const sizes = await page.evaluate(() => ['#ws-name', '#ws-view', '#ws-category', '.symbol-input', '.prim-add .legal-move'].map(sel => ({sel, size: parseFloat(getComputedStyle(document.querySelector(sel)!).fontSize)})));
  for (const {sel, size} of sizes) assert.ok(size >= 16, `mobile ${sel} font-size >= 16px to prevent zoom-on-focus (got ${size}px)`);
  for (const path of ['', 'puzzles', 'puzzles/3x3x3/setup', 'collection']) {
    await go(page, url, path);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `/${path}: no horizontal overflow`);
  }
}

async function kebabCase(page: Page, url: string) {
  const app = await new App(page, url).open();
  await app.newSequence();
  const saved = `sune-left-${suffix()}`;
  await app.name(saved, "R U R' U'");
  await app.newSequence();
  await app.type('F ');
  await app.link(saved);
  assert.ok((await app.editor.inputValue()).includes(`$${saved}`), 'completion inserts the hyphenated name');
  await app.waitExpansion("F R U R' U'");
  await until('linked hyphen name highlights as one token', () => page.locator('.highlight .token-linked').allTextContents(), t => t.join('') === `$${saved}`);
  assert.equal(await app.diagnostic.textContent(), '');
  await app.type('$my-alg = R U\n$my-alg F $my-alg\'');
  await app.waitExpansion("R U F U' R'");
  await until('local hyphen name is one definition token', () => page.locator('.highlight .token-definition').allTextContents(), t => t.length === 3 && t.every(x => x === '$my-alg'));
  // a hyphen may start a dollar-prefixed name. Repetition counts are unsigned.
  await app.type('(R U)-1');
  await until('negative count rejected', () => app.diagnostic.textContent(), t => t!.startsWith('■'));
  assert.equal(await app.button('Play').isDisabled(), true);
  await app.type('$-lead = R\n$-lead');
  await app.waitExpansion('R');
  assert.equal(await app.diagnostic.textContent(), '');
  await app.type('R');
}

const cubeOf = async (locator: Locator) => JSON.parse((await locator.getAttribute('data-cube'))!);
const after = (...moves: D.Move[]) => JSON.parse(JSON.stringify(D.applyMoves(D.SOLVED_3X3, moves)));
const turn = (family: string, amount = 1, reversed = false): D.Move => ({family: D.CUBE_3X3_FAMILIES.indexOf(family as never), amount, reversed});
const viewSelect = (page: Page) => page.locator('#ws-view');
const luminance = (rgbText: string) => {
  const [r, g, b] = rgbText.match(/\d+/g)!.slice(0, 3).map(n => { const c = Number(n) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };
async function undoButtonIsReadable(page: Page) {
  const style = await banner(page).getByRole('button', {name: 'undo', exact: true}).evaluate(e => ({color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor}));
  assert.notEqual(style.color, 'rgb(255, 255, 255)', 'the undo button is not white on paper');
  assert.ok(contrast(style.color, style.background) >= 7, `undo button contrast ${JSON.stringify(style)}`);
}

/** Fixes: the primitive preview keeps its moved state, every primitive can be edited and removed, and the undo button is readable. */
async function primitivePreviewAndEditing(page: Page, url: string) {
  await go(page, url, 'puzzles/3x3x3/setup');
  await page.locator('.prim-row').first().waitFor();
  const preview = page.getByTestId('primitive-preview');
  const play = page.getByRole('button', {name: 'Play primitive', exact: true});
  assert.deepEqual(await cubeOf(preview), after(), 'the preview starts solved');
  // the moved state stays after playing, and playing again restarts from solved
  await page.locator('.prim-row[data-symbol="U"]').click();
  await play.click();
  await until('U played', () => cubeOf(preview), s => JSON.stringify(s) === JSON.stringify(after(turn('U'))));
  await page.waitForTimeout(800);
  assert.deepEqual(await cubeOf(preview), after(turn('U')), 'the cube stays in the moved state');
  await play.click();
  await until('replayed from solved', () => cubeOf(preview), s => JSON.stringify(s) === JSON.stringify(after(turn('U'))));
  await page.locator('.prim-row[data-symbol="R"]').click();
  assert.deepEqual(await cubeOf(preview), after(), 'a different primitive resets the preview');
  // the primitive is read relative to the default view: in the right view F turns the world R face
  await chooseDropdown(viewSelect(page), 'right');
  // reset view returns the preview camera to the updated draft default view after stepping the d-pad
  const previewHome = await settledPose(page, preview);
  await page.getByRole('button', {name: 'Rotate view down', exact: true}).click();
  assert.notEqual(await settledPose(page, preview), previewHome, 'the d-pad moves the preview camera');
  await page.getByRole('button', {name: 'Reset view', exact: true}).click();
  assert.equal(await settledPose(page, preview), previewHome, 'reset view returns the preview to the draft default view');
  await page.locator('.prim-row[data-symbol="F"]').click();
  await play.click();
  await until('F played in the right view', () => cubeOf(preview), s => JSON.stringify(s) === JSON.stringify(after(turn('R'))));
  await chooseDropdown(viewSelect(page), 'iso-ufr');
  assert.deepEqual(await cubeOf(preview), after(), 'a new default view resets the preview');
  await page.locator('.prim-row[data-symbol="F"]').click();
  await play.click();
  await until('F played in the front view', () => cubeOf(preview), s => JSON.stringify(s) === JSON.stringify(after(turn('F'))));

  // any primitive, a default one included, can be removed and restored in place
  const symbols = () => page.locator('.prim-row .sym').allTextContents();
  const original = await symbols();
  await page.getByRole('button', {name: 'Remove primitive F', exact: true}).click();
  assert.equal(await banner(page).locator('span').textContent(), 'primitive "F" removed');
  assert.equal(await page.locator('.prim-row[data-symbol="F"]').count(), 0);
  await undoButtonIsReadable(page);
  await banner(page).getByRole('button', {name: 'undo', exact: true}).click();
  assert.deepEqual(await symbols(), original, 'undo restores the default primitive at its index');

  // any primitive can be edited directly
  const symbol = page.getByRole('textbox', {name: 'Primitive symbol', exact: true});
  const legal = page.getByRole('button', {name: 'Legal move', exact: true});
  await page.locator('.prim-row[data-symbol="U"]').click();
  assert.equal(await symbol.inputValue(), 'U');
  assert.equal(await legal.evaluate(e => (e as HTMLButtonElement).value), 'U');
  await legal.click();
  await page.keyboard.press('Escape');
  assert.equal(await legal.getAttribute('aria-expanded'), 'false');
  await symbol.fill('R');
  assert.deepEqual(await symbols(), original, 'typing does not commit an intermediate symbol');
  await symbol.press('Enter');
  assert.equal(await page.locator('.prim-error').textContent(), 'R is already a primitive');
  assert.deepEqual(await symbols(), original);
  await legal.focus();
  assert.equal(await symbol.inputValue(), 'U', 'invalid text is restored on blur');
  await symbol.fill('up');
  await chooseDropdown(legal, 'R2');
  assert.equal(await errorBanner(page).count(), 0);
  assert.equal((await symbols())[0], 'up', 'edited in place');
  assert.equal(await page.locator('.prim-row[data-symbol="up"] .mv').textContent(), 'right face, 180°');
  assert.equal(await page.locator('.prim-row[data-symbol="U"]').count(), 0);
  await page.getByRole('button', {name: 'Play primitive', exact: true}).click();
  await until('edited primitive plays its new move', () => cubeOf(preview), s => JSON.stringify(s) === JSON.stringify(after(turn('R', 2))));

  // A move can be changed without touching the symbol.
  await chooseDropdown(legal, 'U2');
  assert.equal(await page.locator('.prim-row[data-symbol="up"] .mv').textContent(), 'top face, 180°');

  const add = page.getByRole('button', {name: isMobile(page) ? 'add primitive' : 'add', exact: true});
  await add.click();
  assert.equal(await page.locator('.prim-row.is-selected').count(), 0);
  assert.equal(await page.locator('.prim-row[aria-selected="true"]').count(), 0);
  await symbol.fill('draft');
  await page.getByRole('button', {name: 'cancel', exact: true}).click();
  assert.equal(await symbol.inputValue(), 'up');
  await add.click();
  await symbol.fill('draft');
  await symbol.press('Escape');
  assert.equal(await symbol.inputValue(), 'up');
  await add.click();
  await symbol.fill('new');
  assert.equal(await page.locator('.prim-error').textContent(), '');
  await chooseDropdown(legal, 'U');
  await page.getByRole('button', {name: 'Remove primitive F', exact: true}).click();
  assert.equal(await symbol.inputValue(), 'new', 'removal preserves the add draft');
  await symbol.press('Enter');
  assert.equal(await page.locator('.prim-row[data-symbol="new"]').count(), 1);

  // Removing the final row enters add mode without requiring an extra click.
  while (await page.locator('.prim-row').count()) await page.locator('.prim-row .row-remove').first().click();
  assert.equal(await page.getByRole('button', {name: 'cancel', exact: true}).isHidden(), true);
  await symbol.fill('fresh');
  await chooseDropdown(legal, 'R');
  await add.click();
  assert.equal(await page.locator('.prim-row[data-symbol="fresh"]').count(), 1);
}

/** Fixes: workspace primitives drive notation and view-relative turns, libraries are per workspace, and deleting a sequence is undoable. */
async function workspaceNotationAndLibraries(page: Page, url: string, server: Server) {
  await go(page, url, 'puzzles/3x3x3/setup');
  await page.locator('.prim-row').first().waitFor();
  await chooseDropdown(viewSelect(page), 'right');
  await page.getByRole('button', {name: isMobile(page) ? 'add primitive' : 'add', exact: true}).click();
  await page.getByRole('textbox', {name: 'Primitive symbol', exact: true}).fill('r');
  await chooseDropdown(page.getByRole('button', {name: 'Legal move', exact: true}), 'R2');
  await page.getByRole('button', {name: isMobile(page) ? 'add primitive' : 'add', exact: true}).click();
  await page.getByLabel('name', {exact: true}).fill(`commutators-${suffix()}`);
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);
  const wsPath = new URL(page.url()).pathname;
  const app = new App(page, url);
  const cube = page.getByTestId('cube-well');
  await page.getByRole('button', {name: 'new sequence', exact: true}).click();
  await app.editor.waitFor();
  const lastTurn = async (text: string, expected: D.Move[]) => {
    await app.type(text);
    await app.waitExpansion(text);
    await app.button('Reset to start').click();
    await app.button('Next turn').click();
    await until(`${text} applied`, () => cubeOf(cube), s => JSON.stringify(s) === JSON.stringify(after(...expected)));
  };
  // moves are named from the workspace's default view (right): F turns the world R face, R the world B face
  await lastTurn('F', [turn('R')]);
  await lastTurn('R', [turn('B')]);
  // r = R2 keeps its own symbol and turns the face half a turn, relative to the same view
  await app.type("r r'");
  await app.waitExpansion("r r'");
  assert.deepEqual(await page.locator('.highlight .token-move').allTextContents(), ['r', 'r']);
  await lastTurn('r', [turn('B', 2)]);
  await app.type('r2');
  await app.waitExpansion('r2');
  await app.type('R R');
  await chooseSimplify(page, 'keep rotations');
  await until('simplified turns shown in workspace primitives', () => app.simplified.getByRole('button').allTextContents(), t => t.join(' ') === 'R2');
  await chooseSimplify(page, 'off');
  // a workspace without F rejects it
  await app.type('F');
  await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
  await page.locator('.prim-row').first().waitFor();
  await page.getByRole('button', {name: 'Remove primitive F', exact: true}).click();
  // the workspace write is asynchronous: reload only once the removal reached the server
  const wsId = wsPath.split('/').filter(Boolean).at(-1)!;
  await until('F removed on the server', async () => (await furlOp(server, ['get', 'workspaces', wsId])).workspace.primitives.map((p: {symbol: string}) => p.symbol),
    (symbols: string[]) => symbols.length > 0 && !symbols.includes('F'), 15000);
  await page.goto(new URL(wsPath.slice(1), url).href, NAV);
  await ready(page);
  await app.editor.waitFor();
  assert.equal(await app.editor.inputValue(), 'F', 'the restored tab keeps its expression');
  const marked = page.locator('.highlight .token-unknown-move, .highlight .token-invalid');
  await until('F is an unknown primitive', () => marked.allTextContents(), t => t.length > 0);
  assert.deepEqual((await marked.allTextContents()).map(t => t.trim()), ['F'], 'the diagnostic marks the F token');
  assert.ok((await app.diagnostic.textContent())!.startsWith('■'));
  await app.type('r');
  await app.waitExpansion('r');

  // libraries are per workspace
  const kept = `lib${suffix()}`;
  await app.name(kept, 'R U');
  await app.openLibrary();
  assert.equal(await app.row(kept).count(), 1);
  await go(page, url, 'puzzles/3x3x3/setup');
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);
  const otherPath = new URL(page.url()).pathname;
  assert.notEqual(otherPath, wsPath);
  await new Promise(r => setTimeout(r, 400));
  await app.openLibrary().catch(() => {});
  assert.equal(await app.row(kept).count(), 0, 'a second 3×3×3 workspace does not see the first one\'s sequences');
  assert.equal(await page.locator('.library-row').count(), 0);
  const other = `lib${suffix()}`;
  await app.newSequence();
  await app.name(other, 'F');
  await go(page, url, wsPath.slice(1));
  await app.openLibrary();
  assert.equal(await app.row(kept).count(), 1);
  assert.equal(await app.row(other).count(), 0, 'and neither the other way round');

  // the library delete affordance uses the same flat icon as primitive removal
  const remove = app.row(kept).getByRole('button', {name: `delete ${kept}`, exact: true});
  assert.equal(await remove.textContent(), '×');
  const removeStyle = await controlStyle(remove);
  assert.equal(removeStyle.height, '24px');
  assert.equal(removeStyle.backgroundColor, 'rgba(0, 0, 0, 0)');
  assert.equal(removeStyle.boxShadow, 'none');
  await assertRaisedAction(page.getByRole('button', {name: 'new sequence', exact: true}));
  await remove.click();
  await until('deleted', () => app.row(kept).count(), n => n === 0);
  assert.equal(await banner(page).locator('span').textContent(), `sequence "${kept}" deleted`);
  await undoButtonIsReadable(page);
  await banner(page).getByRole('button', {name: 'undo', exact: true}).click();
  await until('restored by undo', () => app.row(kept).count(), n => n === 1);
  assert.equal(await app.row(kept).locator('.notation').textContent(), 'R U');
}

/** v0.1.0 kept one library per puzzle under the bare `3x3x3` key: it moves into one migrated workspace, and new workspaces stay empty. */
async function legacyLibraryMigration(page: Page, url: string, server: Server) {
  const browser = page.context().browser() as Browser;
  const target = {version: 1, id: crypto.randomUUID(), puzzle: '3x3x3', notation: 1, name: `old${suffix()}`, expression: 'R U', bindings: []};
  const caller = {version: 1, id: crypto.randomUUID(), puzzle: '3x3x3', notation: 1, name: `oldcall${suffix()}`, expression: '$t F', bindings: [{kind: 'saved', name: 't', targetId: target.id}]};
  // another device saved these through the server before this device first opened the app
  await putEntry(server, target);
  await putEntry(server, caller);
  // workspaces sync since issue 0030: the first device to sync the bare-key records migrates them, here this one;
  // every other device then lists that same workspace and must not migrate a second copy
  const bare = async () => (await serverWorkspaces(server)).filter(w => w.workspace.libraryKey === '3x3x3');
  await go(page, url, 'collection');
  const [migrated] = await until('one migrated workspace on the server', bare, rows => rows.length > 0, 15000);
  const fresh = await browser.newContext({viewport: page.viewportSize() ?? undefined});
  try {
    const device = await fresh.newPage();
    const app = new App(device, url);
    await go(device, url, 'collection');
    const tile = device.locator(`.tile[data-workspace="${migrated!.id}"]`);
    for (let i = 0; i < 20 && !(await tile.count()); i++) { await device.waitForTimeout(300); await go(device, url, 'collection'); }
    await device.waitForTimeout(500);
    await go(device, url, 'collection');
    assert.equal(await tile.count(), 1, 'the earlier library appears as the migrated workspace');
    assert.equal(await tile.locator('.tile-tag').textContent(), '3×3×3');
    assert.deepEqual((await bare()).map(w => w.id), [migrated!.id], 'the earlier library is migrated into exactly one workspace');
    const listed = await device.locator('.tile').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.workspace!));
    assert.deepEqual(listed.sort(), (await serverWorkspaces(server)).map(w => w.id).sort(), 'the device lists exactly the synced workspaces');
    await tile.click();
    await device.locator('.sequences').waitFor();
    await ready(device);
    await app.openLibrary();
    await until('old sequences listed', () => app.row(caller.name).count(), n => n === 1, 15000);
    assert.equal(await app.row(target.name).count(), 1);
    await app.row(caller.name).click();
    await app.waitExpansion('R U F');
    // a new workspace of the same puzzle starts with its own empty library
    await go(device, url, 'puzzles/3x3x3/setup');
    await device.getByRole('button', {name: 'create workspace »', exact: true}).click();
    await device.locator('.sequences').waitFor();
    await ready(device);
    await app.openLibrary().catch(() => {});
    await device.waitForTimeout(500);
    assert.equal(await device.locator('.library-row').count(), 0, 'a new workspace does not see the migrated sequences');
  } finally {
    await fresh.close();
    await deleteEntry(server, caller.id);
    await deleteEntry(server, target.id);
  }
}

/** End-to-end check of the 3×3×2 Domino Cube: setup, workspace creation, notation, exact state, simplify and analytics. */
async function domino3x3x2(page: Page, url: string) {
  await go(page, url, 'puzzles');
  await page.locator('.tile[data-puzzle="3x3x2"]').click();
  await page.waitForURL(/\/puzzles\/3x3x2\/setup$/);
  await page.locator('.prim-row').first().waitFor();
  assert.equal(await page.getByLabel('name', {exact: true}).inputValue(), 'my 3×3×2');
  const syms = await page.locator('.prim-row .sym').allTextContents();
  assert.deepEqual(syms.slice(0, 6), ['U', 'D', 'R', 'L', 'F', 'B']);
  await page.getByRole('button', {name: 'Play primitive', exact: true}).click();
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.locator('.sequences').waitFor();
  await ready(page);

  const app = new App(page, url);
  await app.newSequence();
  await app.type('(R U2)3');
  await app.waitExpansion('R U2 R U2 R U2');
  await page.getByTestId('expanded-turns').locator('button').last().click();
  const state = await cubeOf(page.getByTestId('cube-well')) as {CORNERS: {pieces: number[]}; EDGES: {pieces: number[]}; CENTERS: {orientation: number[]}};
  assert.deepEqual(state.CORNERS.pieces, [0, 1, 2, 3, 4, 5, 6, 7], 'all corners restored by (R2 U2)3');
  assert.deepEqual(state.EDGES.pieces, [2, 1, 0, 3, 4, 5, 6, 7], 'UF and UB edges swapped by (R2 U2)3');
  assert.deepEqual(state.CENTERS.orientation, [2, 0], 'U center half-turned');

  await page.getByRole('button', {name: 'analytics', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'analytics', exact: true}).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', {name: 'analytics', exact: true}).click();

  await app.type("R R U U' R");
  await app.waitExpansion("R R U U' R");
  await chooseSimplify(page, 'keep rotations');
  await until('3×3×2 simplify reduces to R', () => page.getByTestId('simplified-turns').locator('button').allTextContents(), t => t.join(' ') === 'R');
}

export default async function site(page: Page, url: string, errors: string[], server: Server) {
  await homePage(page, url);
  await homeChangelog(page, url);
  await visitors(page, url);
  await phoneInputs(page, url);
  await kebabCase(page, url);
  await primitivePreviewAndEditing(page, url);
  await workspaceNotationAndLibraries(page, url, server);
  await legacyLibraryMigration(page, url, server);
  await domino3x3x2(page, url);
  const {wsPath, workspaceName} = await puzzlesAndSetup(page, url);
  // the created workspace syncs to the server under the id in its path
  const wsId = wsPath.split('/').filter(Boolean).at(-1);
  await until('workspace on the server', async () => (await serverWorkspaces(server)).find(w => w.id === wsId)?.workspace?.name, n => n === workspaceName, 15000);
  await workspaceUsesSetup(page, url, wsPath);
  await collection(page, url, workspaceName);
  await collectionCategories(page, url, wsPath, workspaceName);
  await settingsPage(page, url, wsPath, workspaceName, server);
  await defaultViewRewrite(page, url, server);
  await syncedStickerLabels(page, url, wsPath, server);
  await canonicalControls(page, url, wsPath);
  await palettePresets(page, url, wsPath, server);
  await statefulWorkspace(page, url, wsPath);
  assert.deepEqual(errors, []);
}

/** 0065: labels live in the synced record; legacy localStorage labels fill an empty record after sync and never overwrite one. */
async function syncedStickerLabels(page: Page, url: string, wsPath: string, server: Server) {
  const id = wsPath.split('/').filter(Boolean).at(-1)!;
  const app = new App(page, url);
  const legacyKey = 'furl:sticker-labels:' + id;
  const record = async () => (await serverWorkspaces(server)).find(w => w.id === id)!.workspace;
  const synced = async () => (await record()).stickerLabels ?? null;
  const putLabels = async (labels?: Record<string, string>) => {
    const {stickerLabels: _, ...rest} = await record();
    await furlOp(server, ['put', 'workspaces', id, '-'], JSON.stringify(labels ? {...rest, stickerLabels: labels} : rest));
  };
  const legacy = () => page.evaluate(key => localStorage.getItem(key), legacyKey);
  const label = page.getByRole('textbox', {name: 'Sticker label', exact: true});
  const reload = async (legacyLabels?: Record<string, string>) => {
    if (legacyLabels) await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [legacyKey, JSON.stringify(legacyLabels)]);
    await page.reload(NAV);
    await ready(page);
  };
  /** the label the loaded workspace shows for `sticker` */
  const shown = async (sticker: string, expected: string, what: string) => {
    assert.equal(await app.pickCubeSticker(), sticker);
    await until(what, () => label.inputValue(), v => v === expected);
  };
  const nudge = () => page.evaluate(() => dispatchEvent(new Event('focus')));
  await putLabels();
  await go(page, url, wsPath.slice(1));
  const sticker = await app.pickCubeSticker();

  // an empty record takes the legacy labels once synced; the legacy key goes after the server confirms them
  await reload({[sticker]: 'legacy'});
  await until('legacy labels synced', synced, labels => labels?.[sticker] === 'legacy', 15000);
  await until('legacy key removed once confirmed', async () => { await nudge(); return legacy(); }, v => v === null, 15000);
  await reload();
  await shown(sticker, 'legacy', 'migrated label shown after reload');

  // a stale legacy copy never overwrites a label the server already has
  await putLabels({[sticker]: 'remote'});
  await reload({[sticker]: 'stale'});
  await shown(sticker, 'remote', 'server label shown over the stale legacy copy');
  await until('stale legacy key dropped', async () => { await nudge(); return legacy(); }, v => v === null, 15000);
  assert.deepEqual(await synced(), {[sticker]: 'remote'});

  // a label set on another device appears in the open workspace after sync
  await putLabels({[sticker]: 'other'});
  await nudge();
  await until('remote edit reaches the open workspace', async () => { await nudge(); return label.inputValue(); }, v => v === 'other', 15000);

  // an edit survives an immediate reload, then syncs; clearing it drops the field
  await label.fill('typed');
  await reload();
  await shown(sticker, 'typed', 'edit kept across an immediate reload');
  await until('edit synced', synced, labels => labels?.[sticker] === 'typed', 15000);
  await label.fill('');
  await until('labels cleared', synced, labels => labels === null, 15000);
}

/** 0063: the palette preset in /settings recolours the sticker strip, banners and cubes, persists and syncs. */
async function palettePresets(page: Page, url: string, wsPath: string, server: Server) {
  const styleOf = (selector: string, prop: 'backgroundColor' | 'color') => page.locator(selector).first().evaluate((e, p) => getComputedStyle(e)[p], prop);
  const synced = async () => (await furlOp(server, ['list', 'settings']))[0]?.settings?.palette ?? null;
  await go(page, url, 'settings');
  const box = page.getByRole('region', {name: 'cube palette'});
  assert.equal(await box.locator('h2').textContent(), 'cube palette');
  const trigger = page.locator('#palette-select');
  assert.match((await trigger.textContent())!, /classic/);
  assert.equal(await styleOf('.stickers i:nth-child(1)', 'backgroundColor'), rgb(D.PALETTES.classic.faces.R));
  for (const id of D.PALETTE_IDS) {
    await chooseDropdown(trigger, id);
    const p = D.PALETTES[id];
    assert.match((await trigger.textContent())!, new RegExp(p.label));
    assert.deepEqual(await box.locator('.face-swatch .swatch').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundColor)), D.STICKER_FACES.map(f => rgb(p.faces[f])));
    assert.equal(await styleOf('.stickers i:nth-child(3)', 'backgroundColor'), rgb(D.paletteHue(p, 'yellow')));
    assert.equal(await styleOf('.palette-box h2', 'backgroundColor'), rgb(p.banners.green));
    assert.equal(await styleOf('.palette-box h2', 'color'), rgb(p.bannerText));
  }
  await chooseDropdown(trigger, 'pastel');
  await until('palette synced', synced, v => v === 'pastel', 15000);
  await page.reload(NAV);
  await ready(page);
  assert.match((await page.locator('#palette-select').textContent())!, /pastel/, 'the preset survives a reload');
  assert.equal(await styleOf('.stickers i:nth-child(1)', 'backgroundColor'), rgb(D.PALETTES.pastel.faces.R));
  // the workspace cube, flat view and banners follow the preset wherever the workspace has no override
  const id = wsPath.split('/').filter(Boolean).at(-1)!;
  const overrides = (await serverWorkspaces(server)).find(w => w.id === id)?.workspace?.stickerColors ?? {};
  await go(page, url, wsPath.slice(1));
  assert.equal(await styleOf('.box.cube h2', 'backgroundColor'), rgb(D.PALETTES.pastel.banners.green));
  const face = D.STICKER_FACES.find(f => !overrides[f])!;
  const [r, g, b] = [1, 3, 5].map(i => parseInt(D.PALETTES.pastel.faces[face].slice(i, i + 2), 16));
  const flatHas = () => page.locator('.flat-well canvas').evaluate((element, [r, g, b]) => {
    const source = element as HTMLCanvasElement, copy = document.createElement('canvas');
    copy.width = source.width; copy.height = source.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    const {data} = ctx.getImageData(0, 0, copy.width, copy.height);
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - r!) <= 1 && Math.abs(data[i + 1]! - g!) <= 1 && Math.abs(data[i + 2]! - b!) <= 1 && data[i + 3] === 255) return true;
    return false;
  }, [r, g, b]);
  await until(`flat view wears the pastel ${face}`, flatHas, Boolean);
  // a preset chosen on another device arrives with the next sync
  await furlOp(server, ['put', 'settings', '00000000-0000-4000-8000-000000000001', '-'], JSON.stringify({id: '00000000-0000-4000-8000-000000000001', palette: 'classic'}));
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await until('remote preset applied', () => styleOf('.stickers i:nth-child(1)', 'backgroundColor'), c => c === rgb(D.PALETTES.classic.faces.R));
}
async function canonicalControls(page: Page, url: string, wsPath: string) {
  const app = new App(page, url);
  const style = (selector: string) => controlStyle(page.locator(selector).first());
  await go(page, url, wsPath.slice(1));
  await app.openLibrary().catch(() => {});
  const libraryCell = await style('.library-head span');
  const libraryWell = await style('.list-well');
  await app.newSequence();
  const mirror = page.locator('.mirror-btn');
  const trigger = await controlStyle(mirror);
  assert.equal(trigger.height, '28px');
  assert.equal(await mirror.locator('.dropdown-caret').textContent(), '▾');
  for (const selector of ['.simplify-btn', '.speed-btn']) assert.deepEqual(await style(selector), trigger);
  await mirror.click();
  const menu = await style('.mirror-menu .dropdown-list');
  const item = await style('.mirror-menu [role="option"]:nth-child(2)');
  await page.keyboard.press('Escape');
  await go(page, url, '');
  for (const selector of ['.sunken-table thead th', '.spec-table th']) {
    const header = await style(selector);
    assert.deepEqual([header.fontFamily, header.fontSize, header.fontWeight, header.backgroundColor, header.boxShadow, header.padding],
      [libraryCell.fontFamily, libraryCell.fontSize, libraryCell.fontWeight, libraryCell.backgroundColor, libraryCell.boxShadow, libraryCell.padding]);
  }
  assert.equal((await style('.notation .table-well')).boxShadow, libraryWell.boxShadow);
  const stripes = await page.locator('.notation tbody tr').evaluateAll(rows => rows.map(row => getComputedStyle(row).backgroundColor));
  assert.notEqual(stripes[0], stripes[1]);
  assert.equal(stripes[0], stripes[2]);

  await go(page, url, `${wsPath.slice(1)}/settings`);
  assert.deepEqual(await style('.prim-head span'), libraryCell);
  assert.equal((await style('.prim-tablewell')).height, (await style('.prim-well')).height);
  if (!isMobile(page)) assert.equal((await page.locator('.prim-add').boundingBox())!.y, (await page.locator('.prim-play').boundingBox())!.y);
  for (const selector of ['#ws-view', '.legal-move', '#ws-category']) {
    const actual = await style(selector);
    assert.deepEqual([actual.height, actual.fontFamily, actual.fontWeight], [trigger.height, trigger.fontFamily, trigger.fontWeight]);
    const shell = selector === '#ws-category' ? await style('.combo') : actual;
    assert.equal(shell.backgroundColor, trigger.backgroundColor);
    assert.equal(shell.boxShadow, trigger.boxShadow);
    assert.equal(await page.locator(selector).locator('..').locator('.dropdown-caret').textContent(), '▾');
  }
  for (const selector of ['.add-btn', '.action-row button:first-child', '.action-row button:last-child'])
    await assertRaisedAction(page.locator(selector));
  await page.locator('.legal-move').click();
  assert.equal((await style('.legal-move + .dropdown-menu .dropdown-list')).boxShadow, menu.boxShadow);
  assert.deepEqual(await style('.legal-move + .dropdown-menu [role="option"]:nth-child(2)'), item);
  await page.keyboard.press('Escape');
  const swatches = () => page.locator('.face-swatch').evaluateAll(els => els.map(e => {
    const s = getComputedStyle(e);
    return [s.width, s.height, s.font, s.boxShadow, e.textContent];
  }));
  const workspaceSwatches = await swatches();
  assert.equal(workspaceSwatches.length, 6);
  await go(page, url, 'settings');
  assert.deepEqual(await swatches(), workspaceSwatches);
  for (const selector of ['#palette-select', '#agent-access', '#agent-vendor']) assert.deepEqual(await style(selector), trigger);
  await assertRaisedAction(page.getByRole('button', {name: 'create', exact: true}));
  assert.equal(await page.locator('button.face-swatch').count(), 0);

  await go(page, url, 'collection');
  await assertRaisedAction(page.getByRole('link', {name: 'new puzzle', exact: true}));
  await go(page, url, 'guides');
  const workspaceTrigger = page.getByRole('button', {name: 'workspace', exact: true});
  assert.deepEqual(await controlStyle(workspaceTrigger), trigger);
  await assertRaisedAction(page.getByRole('button', {name: 'new guide', exact: true}));
}

/** 0066: changing the default view renames every saved move into the new frame; the undo banner restores view, text and guide. */
async function defaultViewRewrite(page: Page, url: string, server: Server) {
  const puzzle = D.getPuzzle('pocket-cube')!;
  const original = "D L' F'";
  await go(page, url, 'puzzles/pocket-cube/setup');
  await page.locator('.prim-row').first().waitFor();
  await page.getByRole('button', {name: 'create workspace »', exact: true}).click();
  await page.waitForURL(/\/workspace\/[^/]+$/);
  await ready(page);
  const workspaceUrl = page.url();
  const wsId = new URL(workspaceUrl).pathname.split('/').at(-1)!;
  const app = new App(page, url);
  await app.newSequence();
  const name = 'vr' + suffix();
  await app.name(name, original);
  await app.waitExpansion(original);
  const physical = (text: string, view: string) => {
    const result = D.compileLibrary([D.composerSource('t', text)], 't', {catalog: D.defaultCatalog(puzzle)});
    assert.ok(result.ok);
    return D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, view, result.moves);
  };
  const rewriteText = D.rewriteSequenceForView(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, 'iso-ubr', original);
  assert.ok(rewriteText.ok);
  const rewritten = rewriteText.text;
  assert.notEqual(rewritten, original);
  assert.deepEqual(physical(rewritten, 'iso-ubr'), physical(original, puzzle.defaultView));

  // a linked guide with the same moves in a player embed
  const guideBody = `# Rewrite guide\n\nTurn ${original} by hand.\n\n\`\`\`player\n${original}\n\`\`\`\n`;
  const rewriteGuide = D.rewriteGuideEmbedsForView(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, 'iso-ubr', guideBody);
  assert.ok(rewriteGuide.ok);
  const rewrittenGuide = rewriteGuide.body;
  assert.notEqual(rewrittenGuide, guideBody);
  const guidesNav = nav(page).getByRole('link', {name: 'guides', exact: true});
  await guidesNav.click();
  await chooseDropdown(page.getByRole('button', {name: 'workspace', exact: true}), wsId);
  await page.getByRole('button', {name: 'new guide', exact: true}).click();
  await page.getByRole('textbox', {name: 'Guide markdown'}).fill(guideBody);
  const guideId = new URL(page.url()).pathname.split('/').at(-1)!;
  const guideRow = async () => (await furlOp(server, ['list', 'guides'])).find((g: {id: string}) => g.id === guideId)?.guide?.body;
  await until('guide body on the server', guideRow, body => body === guideBody, 15000);

  const editorText = async () => {
    await page.goto(workspaceUrl, NAV);
    await ready(page);
    await app.editor.waitFor({state: 'visible'});
    return app.editor.inputValue();
  };
  const settings = async () => {
    await page.locator('.breadcrumb').getByRole('link', {name: 'settings', exact: true}).click();
    await page.locator('#ws-view').waitFor();
  };
  const viewLabel = async () => (await page.locator('#ws-view').textContent())!.replace('▾', '').trim();
  const serverView = async () => (await serverWorkspaces(server)).find(w => w.id === wsId)?.workspace?.defaultView;
  const serverExpression = async () => (await serverEntry(server, name))?.expression;

  await page.goto(workspaceUrl, NAV);
  await ready(page);
  await settings();
  assert.equal(await viewLabel(), 'UFR');
  await chooseDropdown(page.locator('#ws-view'), 'iso-ubr');
  await banner(page).filter({hasText: 'changed default view to UBR'}).waitFor();
  assert.equal(await viewLabel(), 'UBR');
  // the rewritten sequence, guide and view are persisted before undo is used
  await until('rewritten view on the server', serverView, v => v === 'iso-ubr', 15000);
  await until('rewritten sequence on the server', serverExpression, v => v === rewritten, 15000);
  await until('rewritten guide on the server', guideRow, body => body === rewrittenGuide, 15000);
  // undo restores the view, the sequence and the guide
  await banner(page).getByRole('button', {name: 'undo'}).click();
  await until('view restored', viewLabel, v => v === 'UFR');
  await until('view restored on the server', serverView, v => v === puzzle.defaultView, 15000);
  await until('sequence restored on the server', serverExpression, v => v === original, 15000);
  await until('guide restored on the server', guideRow, body => body === guideBody, 15000);
  await until('original text restored', editorText, t => t === original);

  // changing the view again rewrites the saved sequence and its open tab
  await settings();
  assert.equal(await viewLabel(), 'UFR', 'undo restored the stored view');
  await chooseDropdown(page.locator('#ws-view'), 'iso-ubr');
  await banner(page).filter({hasText: 'changed default view to UBR'}).waitFor();
  assert.equal(await editorText(), rewritten);
  await app.waitExpansion(rewritten);
  await app.openLibrary();
  assert.equal(await app.row(name).locator('.notation').textContent(), rewritten);
  await page.reload(NAV);
  await ready(page);
  await app.openLibrary();
  assert.equal(await app.row(name).locator('.notation').textContent(), rewritten);
}

/** 0077: toggles and the playback position of a workspace survive a visit to another tab. */
async function statefulWorkspace(page: Page, url: string, wsPath: string) {
  const app = new App(page, url);
  await go(page, url, wsPath.slice(1));
  await app.openLibrary().catch(() => {});
  await app.newSequence();
  await app.type("R U R' U'");
  await app.waitExpansion("R U R' U'");
  await app.button('Go to end').click();
  await app.button('Previous turn').click();
  await app.button('analytics').click();
  await app.button('invert').click();
  await until('cursor 03', () => app.counter.textContent(), v => v === '03/04');
  const path = new URL(page.url()).pathname;
  const leaveAndReturn = async (settle: boolean) => {
    await nav(page).getByRole('link', {name: 'home'}).click();
    await page.waitForURL(u => new URL(u).pathname !== path);
    if (settle) await page.locator('.hero').waitFor();
    await page.goBack();
    await page.waitForURL(u => new URL(u).pathname === path);
    await ready(page);
    await app.counter.waitFor();
  };
  const expectKept = async () => {
    await until('cursor kept', () => app.counter.textContent(), v => v === '03/04');
    assert.equal(await app.button('analytics').getAttribute('aria-pressed'), 'true');
    assert.equal(await app.button('invert').getAttribute('aria-pressed'), 'true');
  };
  await leaveAndReturn(true);
  await expectKept();
  await leaveAndReturn(false); // a quick return still finds the state
  await expectKept();
}
