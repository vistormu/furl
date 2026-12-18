import {mountAgentsPanel} from '../agent/panel.ts';
import {startAgentBridge} from '../agent/bridge.ts';
import furlCubeSvg from '../assets/furl-cube.svg?raw';
import furlWordmarkSvg from '../assets/furl-wordmark.svg?raw';
import {StorageClient, bindWorkspaces, bindGuides, ensureLegacyWorkspaces, migrateLegacyStickerLabels, getWorkspace, getGuide, onGuidesChanged, onWorkspacesChanged} from '../storage/index.ts';
import * as D from '../domain/index.ts';
import {NAV_ICONS} from './icons.ts';
import {version} from '../../package.json';
import {GITHUB_URL} from './links.ts';
import {mountHome, mountPuzzles, mountCollection, mountGuides, mountNotFound} from './pages.ts';
import {mountGuide} from './guides.ts';
import {mountSettings} from './settings.ts';
import {bindPalette, mountPaletteBox} from './palette.ts';
import {createBanner, type NoticeBanner} from './undo.ts';
import {mountWorkspace} from './workspace.ts';
import {panesToRestore, recallWindow, rememberPanes, rememberWindow, retryScroll} from './scroll.ts';


export type Crumb = {text: string; href?: string};
export type PageContext = {
  /** the `<main>` the page owns */
  readonly root: HTMLElement;
  readonly storage: StorageClient;
  navigate(path: string): void;
  replaceRoute(path: string): void;
  /** re-renders the current route, e.g. after an undo restored data */
  refresh(): void;
  setCrumbs(trail: readonly Crumb[], right?: Crumb): void;
  /** rewrites the last crumb in place (the workspace tab name) */
  setCurrent(text: string): void;
  readonly banner: NoticeBanner;
  readonly undo: NoticeBanner;
};
/** A mounted page; `dispose` runs when the route changes. */
export type Page = {dispose(): void} | (() => void) | void;

type Route =
  | {name: 'home'} | {name: 'puzzles'} | {name: 'collection'} | {name: 'agents'} | {name: 'appSettings'}
  | {name: 'setup'; puzzleId: string} | {name: 'workspace'; id: string} | {name: 'settings'; id: string}
  | {name: 'guides'} | {name: 'guide'; id: string} | {name: 'missing'};

export function parseRoute(path: string): Route {
  const parts = path.replace(/\/+$/, '').split('/').slice(1).map(decodeURIComponent);
  const [a, b, c] = parts;
  if (parts.length === 0) return {name: 'home'};
  if (a === 'puzzles' && parts.length === 1) return {name: 'puzzles'};
  if (a === 'puzzles' && c === 'setup' && parts.length === 3) return {name: 'setup', puzzleId: b!};
  if (a === 'collection' && parts.length === 1) return {name: 'collection'};
  if (a === 'guides' && parts.length === 1) return {name: 'guides'};
  if (a === 'guides' && b && parts.length === 2) return {name: 'guide', id: b};
  if (a === 'agents' && parts.length === 1) return {name: 'agents'}; // legacy alias, redirected to /settings
  if (a === 'settings' && parts.length === 1) return {name: 'appSettings'};
  if (a === 'workspace' && b && parts.length === 2) return {name: 'workspace', id: b};
  if (a === 'workspace' && b && c === 'settings' && parts.length === 3) return {name: 'settings', id: b};
  return {name: 'missing'};
}

const TABS = [
  {id: 'home', label: 'home', href: '/'},
  {id: 'puzzles', label: 'puzzles', href: '/puzzles'},
  {id: 'collection', label: 'collection', href: '/collection'},
  {id: 'guides', label: 'guides', href: '/guides'},
] as const;
const activeTab = (route: Route) =>
  route.name === 'home' ? 'home' : route.name === 'puzzles' || route.name === 'setup' ? 'puzzles'
  : route.name === 'collection' || route.name === 'workspace' || route.name === 'settings' ? 'collection'
  : route.name === 'guides' || route.name === 'guide' ? 'guides' : route.name === 'appSettings' || route.name === 'agents' ? 'settings' : '';

function routeExists(route: Route): boolean {
  switch (route.name) {
    case 'guide': return !!getGuide(route.id);
    case 'workspace':
    case 'settings': return !!getWorkspace(route.id);
    case 'setup': return !!D.getPuzzle(route.puzzleId);
    default: return route.name !== 'missing';
  }
}

const esc = (text: string) => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);

function mountAppSettings(ctx: PageContext): Page {
  const palette = mountPaletteBox(ctx.root, ctx.storage);
  const agents = mountAgentsPanel(ctx.root);
  return () => { palette(); agents(); };
}

export async function mountApp(root: HTMLElement, storage: StorageClient) {
  // history navigation never moves the viewport on its own: pages restore their own scroll
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  root.innerHTML = `<div class="shell">
    <div class="site-band"><strong>Welcome to furl!</strong><span class="sep">|</span>v${version}<span class="hide-mobile"><span class="sep">|</span>best viewed in any browser</span></div>
    <div class="page">
      <header class="banner">
        <div class="wordmark-wrap">
          <div class="brand">
            <span class="brand-cube" role="img" aria-label="furl cube">${furlCubeSvg}</span>
            <span class="brand-text" role="img" aria-label="furl">${furlWordmarkSvg}</span>
          </div>
          <p class="tagline">twisty puzzle algorithms, tried on screen before your hands</p>
        </div>
      </header>
      <div class="stickers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="sticky-chrome"><nav class="nav-bar" aria-label="Main navigation">
        ${TABS.map(t => `<a href="${t.href}" class="nav-item" data-link data-tab="${t.id}"><span class="nav-icon" aria-hidden="true">${NAV_ICONS[t.id]}</span><span>${t.label}</span></a>`).join('')}
        <a href="/settings" class="nav-item nav-settings" data-link data-tab="settings" aria-label="settings" title="settings"><span class="nav-icon" aria-hidden="true">${NAV_ICONS.settings}</span></a>
        <a href="${GITHUB_URL}" class="nav-item nav-github" aria-label="GitHub" title="GitHub" target="_blank" rel="noopener noreferrer"><span class="nav-icon" aria-hidden="true">${NAV_ICONS.github}</span></a>
      </nav>
      <div class="breadcrumb" aria-label="Breadcrumb"></div></div>
      <main id="view"></main>
      <footer class="page-footer">
        <div class="badges" aria-hidden="true">
          <div class="badge badge-furl"><span class="badge-top">furl</span><span class="badge-sub">TWISTY PUZZLES</span></div>
          <div class="badge badge-any"><span class="badge-top">any</span><span class="badge-sub">BROWSER OK</span></div>
          <div class="badge badge-free"><span class="badge-top">free</span><span class="badge-sub">NO ADS, EVER</span></div>
        </div>
      </footer>
    </div>
    <div class="site-band site-band-bottom"><strong>furl v${version}</strong><span class="sep">|</span>powered by Bend &amp; Three.js<span class="sep">|</span>no ads, ever</div>
    <div class="undo-slot notice-slot"></div>
  </div>`;

  let main = root.querySelector<HTMLElement>('#view')!;
  const nav = root.querySelector('nav')!;
  let crumbBar = root.querySelector<HTMLElement>('.breadcrumb')!;
  const banner = createBanner(root.querySelector<HTMLElement>('.notice-slot')!);
  let dispose: (() => void) | undefined;
  let renderId = 0;
  let currentPath = location.pathname + location.search; // route of the page on screen; location already moves on during popstate
  const remembered = new Map<string, {route: Route; path: string}>();
  const remember = () => {
    const route = parseRoute(location.pathname);
    const tab = activeTab(route);
    if (tab && routeExists(route)) remembered.set(tab, {route, path: location.pathname + location.search});
  };
  const forgetMissing = () => {
    for (const [tab, {route}] of remembered) {
      if (!routeExists(route)) remembered.delete(tab);
    }
  };

  const makeCrumbs = (crumbBar: HTMLElement) => {
    const setCrumbs = (trail: readonly Crumb[], right?: Crumb) => {
      crumbBar.classList.toggle('trail-long', trail.length >= 4);
      const link = (c: Crumb) => `<a class="breadcrumb-link" href="${esc(c.href!)}" data-link>${esc(c.text)}</a>`;
      crumbBar.innerHTML =
        `<span class="crumb-lead">you are here:</span>` +
        trail.map((c, i) => {
          const last = i === trail.length - 1;
          const node = c.href ? link(c) : `<span class="${last ? 'breadcrumb-current' : 'breadcrumb-plain'}">${esc(c.text)}</span>`;
          return (i ? '<span class="crumb-sep">»</span>' : '') + `<span class="crumb${i === 0 ? ' crumb-root' : ''}">${node}</span>`;
        }).join('') +
        (right ? `<span class="crumb-right">${link(right)}</span>` : '');
    };
    const setCurrent = (text: string) => {
      const current = crumbBar.querySelector('.breadcrumb-current');
      if (current) current.textContent = text;
    };

    return {setCrumbs, setCurrent};
  };

  const makeContext = (view: HTMLElement, crumbs: HTMLElement): PageContext => ({
    root: view, storage, banner, undo: banner, ...makeCrumbs(crumbs),
    navigate: path => go(path),
    replaceRoute(path) {
      history.replaceState(history.state, '', path);
      currentPath = location.pathname + location.search;
      remember();
    },
    refresh: () => void render(),
  });

  async function render(): Promise<void> {
    const id = ++renderId;
    banner.clearNotices();
    const next = document.createElement('main');
    // Connected staging lets renderers measure their wells and guides finish mounting.
    // Mount code must stay root-scoped while staging coexists with #view.
    Object.assign(next.style, {position: 'fixed', visibility: 'hidden', pointerEvents: 'none', top: '0', left: '0', width: `${main.getBoundingClientRect().width}px`});
    root.append(next);
    const nextCrumbs = crumbBar.cloneNode(false) as HTMLElement;
    const ctx = makeContext(next, nextCrumbs);
    const {setCrumbs, setCurrent} = ctx;
    root.dataset.ready = 'false';
    let route = parseRoute(location.pathname);
    if (route.name === 'agents') { // old bookmarks
      history.replaceState(history.state, '', '/settings' + location.search + location.hash);
      route = {name: 'appSettings'};
    }
    forgetMissing();
    remember();
    let page: Page = undefined;
    const furl: Crumb = {text: 'furl', href: '/'};
    try {
    switch (route.name) {
      case 'home':
        setCrumbs([furl, {text: 'home'}]);
        page = await mountHome(ctx);
        break;
      case 'puzzles':
        setCrumbs([furl, {text: 'puzzles'}]);
        page = await mountPuzzles(ctx);
        break;
      case 'collection':
        setCrumbs([furl, {text: 'collection'}]);
        page = await mountCollection(ctx);
        break;
      case 'guides':
        setCrumbs([furl, {text: 'guides'}]);
        page = mountGuides(ctx);
        break;
      case 'guide': {
        if (!getGuide(route.id)) { setCrumbs([furl, {text: 'guides', href: '/guides'}, {text: 'not found'}]); page = mountNotFound(ctx); break; }
        page = await mountGuide(ctx, route.id);
        break;
      }
      case 'appSettings':
        setCrumbs([furl, {text: 'settings'}]);
        page = mountAppSettings(ctx);
        break;
      case 'setup': {
        const puzzle = D.getPuzzle(route.puzzleId);
        if (!puzzle) {
          setCrumbs([furl, {text: 'puzzles', href: '/puzzles'}, {text: 'not found'}]);
          page = mountNotFound(ctx);
          break;
        }
        setCrumbs([furl, {text: 'puzzles', href: '/puzzles'}, {text: puzzle.name, href: undefined}, {text: 'setup'}]);
        page = mountSettings(ctx, {mode: 'setup', puzzle});
        break;
      }
      case 'settings':
      case 'workspace': {
        const workspace = getWorkspace(route.id);
        if (!workspace) {
          setCrumbs([furl, {text: 'collection', href: '/collection'}, {text: 'not found'}]);
          page = mountNotFound(ctx);
          break;
        }
        const trail: Crumb[] = [furl, {text: 'collection', href: '/collection'}, {text: workspace.name, href: route.name === 'settings' ? `/workspace/${workspace.id}` : undefined}];
        if (route.name === 'settings') {
          setCrumbs([...trail, {text: 'settings'}], {text: '« workspace', href: `/workspace/${workspace.id}`});
          page = mountSettings(ctx, {mode: 'settings', workspace});
        } else {
          setCrumbs([...trail, {text: 'composer'}], {text: 'settings', href: `/workspace/${workspace.id}/settings`});
          page = await mountWorkspace(next, storage, workspace, {setCrumb: setCurrent}, banner);
        }
        break;
      }
      default:
        setCrumbs([furl, {text: 'not found'}]);
        page = mountNotFound(ctx);
    }
    } catch (error) {
      // e.g. saved workspaces written by a newer version: say so in the banner, and leave them untouched
      setCrumbs([furl, {text: 'error'}]);
      banner.error(error instanceof Error ? error.message : String(error));
      page = mountNotFound(ctx);
    }
    const stop = typeof page === 'function' ? page : page ? () => page.dispose() : undefined;
    if (id !== renderId) { stop?.(); next.remove(); return; } // a newer navigation superseded this one while it mounted
    (stop as {commit?: () => void} | undefined)?.commit?.(); // this view is the visible one now: its state is the one to keep
    dispose?.();
    next.removeAttribute('style');
    next.id = 'view';
    main.replaceWith(next);
    main = next;
    crumbBar.replaceWith(nextCrumbs);
    crumbBar = nextCrumbs;
    dispose = stop;
    for (const tab of nav.querySelectorAll<HTMLAnchorElement>('[data-tab]')) {
      if (tab.dataset.tab === activeTab(route)) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    if (route.name !== 'guide' || !main.querySelector('.guide-page')) document.title = route.name === 'home' ? 'furl' : `furl: ${route.name === 'appSettings' ? 'settings' : route.name}`;
    root.dataset.ready = 'true';
    startSettle(); // only the render that won gets to put the scroll back
  }

  // `scrollRestoration` is manual, so each history entry keeps its own scroll position: recorded while it is shown, put back on popstate
  const positions = new Map<string, {x: number; y: number}>();
  const entryKey = () => {
    const state = history.state as {furlKey?: unknown} | null;
    if (typeof state?.furlKey === 'string') return state.furlKey;
    const furlKey = crypto.randomUUID();
    history.replaceState({...(state && typeof state === 'object' ? state : {}), furlKey}, '');
    return furlKey;
  };
  let currentKey = entryKey();
  let tracking = true; // off while a route is being swapped, so the shrinking page never overwrites a saved position
  window.addEventListener('scroll', () => { if (tracking) positions.set(currentKey, {x: window.scrollX, y: window.scrollY}); }, {passive: true});
  // A navigation carries its scroll target while mounting, unless the reader takes over.
  // The winning render restores the window and visible panes in the same task as the swap.
  type Session = {x: number; y: number; route: string; moved: boolean; mounted: boolean; done: boolean; stop(): void};
  let session: Session | undefined;
  const INPUT = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  let activePanes: {pane: HTMLElement; top: number}[] = [];
  const beginSession = (x: number, y: number, route: string): Session => {
    session?.stop();
    const onInput = (event: Event) => {
      const hit = activePanes.find(p => p.pane.contains(event.target as Node | null));
      if (hit) activePanes = activePanes.filter(p => p !== hit); // the reader took over that pane
      else s.moved = true;
    };
    for (const type of INPUT) window.addEventListener(type, onInput, {passive: true, capture: true});
    const s: Session = {x, y, route, moved: false, mounted: false, done: false, stop() {
      if (s.done) return;
      s.done = true;
      for (const type of INPUT) window.removeEventListener(type, onInput, {capture: true} as EventListenerOptions);
      if (session === s) { session = undefined; activePanes = []; }
    }};
    session = s;
    return s;
  };
  function startSettle() {
    const s = session;
    if (!s || s.mounted || s.done) return;
    s.mounted = true;
    activePanes = panesToRestore(s.route, main);
    retryScroll(() => {
      if (s.done || s.moved) return true;
      if (Math.abs(window.scrollX - s.x) > 1 || Math.abs(window.scrollY - s.y) > 1) window.scrollTo(s.x, s.y);
      for (const p of activePanes) if (Math.abs(p.pane.scrollTop - p.top) > 1) p.pane.scrollTop = p.top;
      return Math.abs(window.scrollX - s.x) <= 1 && Math.abs(window.scrollY - s.y) <= 1 &&
        activePanes.every(p => Math.abs(p.pane.scrollTop - p.top) <= 1);
    }, () => {
      if (s.done) return;
      s.stop();
      tracking = true;
      positions.set(currentKey, {x: window.scrollX, y: window.scrollY});
    });
  }
  // saves the page being left; while it is still settling, its target stands in for the temporarily clamped window
  const leave = () => {
    const settling = session && !session.done ? session : undefined;
    const pos = settling && !settling.moved ? {x: settling.x, y: settling.y} : {x: window.scrollX, y: window.scrollY};
    positions.set(currentKey, pos);
    rememberWindow(currentPath, pos);
    if (!settling || settling.moved) rememberPanes(currentPath, main);
  };

  function go(path: string) {
    const url = new URL(path, location.origin);
    if (parseRoute(url.pathname).name === 'agents') path = '/settings' + url.search + url.hash; // canonical before the same-URL check
    if (path === location.pathname + location.search) return;
    leave();
    tracking = false;
    currentKey = crypto.randomUUID();
    history.pushState({furlKey: currentKey}, '', path);
    currentPath = location.pathname + location.search;
    const saved = recallWindow(currentPath); // a route seen before comes back where it was left, a fresh one starts at the top
    beginSession(saved?.x ?? 0, saved?.y ?? 0, currentPath);
    void render();
  }

  root.addEventListener('click', event => {
    const a = (event.target as Element).closest<HTMLAnchorElement>('a[data-link]');
    if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    forgetMissing();
    const url = new URL(a.href);
    const tab = nav.contains(a) ? a.dataset.tab : undefined;
    const previous = tab && tab !== activeTab(parseRoute(location.pathname)) ? remembered.get(tab) : undefined;
    go(previous?.path ?? url.pathname + url.search);
  });
  window.addEventListener('popstate', () => {
    leave(); // snapshot the entry being left before its key changes
    tracking = false;
    currentKey = entryKey();
    currentPath = location.pathname + location.search;
    const saved = positions.get(currentKey) ?? recallWindow(currentPath);
    beginSession(saved?.x ?? 0, saved?.y ?? 0, currentPath);
    void render();
  });
  bindWorkspaces(storage);
  bindGuides(storage);
  onGuidesChanged(() => {
    forgetMissing();
    const route = parseRoute(location.pathname);
    if (route.name === 'guides') void render();
    // a direct load before sync shows not found until the guide arrives; a guide deleted elsewhere leaves the view
    else if (route.name === 'guide' && !!getGuide(route.id) !== !!main.querySelector('.guide-page')) void render();
  });
  storage.onWorkspaceWriteFailed = () => banner.error('local workspace save failed');
  bindPalette(storage);
  // thumbnail pages redraw in the new preset; a mounted workspace repaints itself, other pages pick it up on the next visit
  D.onPaletteChanged(() => {
    const route = parseRoute(location.pathname).name;
    if (route === 'home' || route === 'puzzles' || route === 'collection' || route === 'guides') void render();
  });
  window.addEventListener('focus', () => void storage.sync());
  onWorkspacesChanged(() => {
    forgetMissing();
    const route = parseRoute(location.pathname);
    if (route.name === 'collection' || route.name === 'guides') void render();
    else if (route.name === 'workspace' || route.name === 'settings') {
      const exists = !!getWorkspace(route.id);
      const mounted = !!main.querySelector('.sequences, .workspace-box');
      if (exists !== mounted || route.name === 'settings') void render();
    }
  });
  storage.onSynced = () => {
    void ensureLegacyWorkspaces(storage).catch(() => banner.error('local workspace save failed'));
    // only after a sync: the authoritative record decides whether legacy localStorage labels may fill it
    void migrateLegacyStickerLabels(storage).catch(() => banner.error('local workspace save failed'));
  };
  await ensureLegacyWorkspaces(storage);
  await startAgentBridge(storage);
  await render();
}
