// `/guides/<id>`: one guide rendered straight on the page with `read` and `edit` folder tabs (no enclosing window).
import DOMPurify from 'dompurify';
import {Marked, type Tokens} from 'marked';
import * as D from '../domain/index.ts';
import {
  base64ToBytes, deleteGuide, getGuide, getGuideAsset, getWorkspace, guideAssetFromFile, guideAssetMarkdown, guideTitleFromBody, loadGuideAssets,
  loadGuideDrafts, onGuidesChanged, onWorkspacesChanged, putGuide, putGuideAsset, saveGuideDraft, workspaceLibraryKey,
  type Entry, type GuideAsset, type GuideRecord, type Workspace,
} from '../storage/index.ts';
import type {Crumb, Page, PageContext} from './app.ts';
import {guideDefaultTab, guideTitleProblem, mountGuideEditor, type GuideEditor} from './guide-editor.ts';
import {mountGuideEmbeds} from './guide-embeds.ts';

const DRAFT_MS = 250, SYNC_MS = 800;
const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const escAttr = (text: string) => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);

/**
 * Points every `img[data-asset-id]` in `root` at a fresh blob url of its asset (an `<img>` never runs svg scripts),
 * or swaps it for a missing-image box. Returns the cleanup that revokes the urls.
 */
export function paintGuideAssets(root: ParentNode, find: (id: string) => GuideAsset | undefined): () => void {
  const urls: string[] = [];
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-asset-id]')) {
    const id = img.dataset.assetId ?? '';
    const asset = ASSET_ID.test(id) ? find(id) : undefined;
    if (!asset) {
      const missing = document.createElement('span');
      missing.className = 'guide-image-missing';
      missing.dataset.assetId = id;
      missing.dataset.alt = img.alt;
      missing.setAttribute('role', 'img');
      missing.setAttribute('aria-label', `missing image${img.alt ? `: ${img.alt}` : ''}`);
      missing.textContent = `■ missing image${img.alt ? `: ${img.alt}` : ''}`;
      img.replaceWith(missing);
      continue;
    }
    const url = URL.createObjectURL(new Blob([base64ToBytes(asset.data)], {type: asset.mime}));
    urls.push(url);
    img.src = url;
  }
  return () => urls.forEach(url => URL.revokeObjectURL(url));
}

/** Guide markdown as sanitized HTML; each embed fence and `::scratchpad` line becomes an empty `[data-embed-slot]` placeholder. */
export function renderGuideMarkdown(body: string): {html: string; blocks: D.GuideEmbedBlock[]} {
  const blocks: D.GuideEmbedBlock[] = [];
  // placeholders carry a per-render nonce, and author HTML may not carry slot attributes, so raw HTML in the markdown
  // can never stand in for (or reorder) an embed
  const nonce = crypto.randomUUID();
  const slot = (kind: D.GuideEmbedKind, source: string) => {
    blocks.push({index: blocks.length, kind, source});
    return `<div class="embed-slot" data-embed-nonce="${nonce}:${blocks.length - 1}"></div>\n`;
  };
  const md = new Marked({gfm: true}).use(D.scratchpadMarked(() => slot('scratchpad', ''))).use({
    renderer: {
      code(token: Tokens.Code) {
        const kind = token.codeBlockStyle === 'indented' ? null : D.guideEmbedKind(token.lang);
        return kind ? slot(kind, token.text) : false;
      },
      // `![alt](asset:<id>)` gets its blob url after sanitizing, in `paintGuideAssets`
      image(token: Tokens.Image) {
        if (!token.href.startsWith('asset:')) return false;
        return `<img class="guide-image" data-asset-id="${escAttr(token.href.slice(6))}" alt="${escAttr(token.text)}">`;
      },
    },
  });
  const template = document.createElement('template');
  template.innerHTML = DOMPurify.sanitize(md.parse(body, {async: false}) as string, {FORBID_ATTR: ['data-embed-slot']});
  for (const el of template.content.querySelectorAll<HTMLElement>('[data-embed-nonce]')) {
    const [token, index] = (el.dataset.embedNonce ?? '').split(':');
    el.removeAttribute('data-embed-nonce');
    if (token === nonce && index && !el.hasAttribute('data-embed-slot')) el.dataset.embedSlot = index;
  }
  return {html: template.innerHTML, blocks};
}

export async function mountGuide(ctx: PageContext, id: string): Promise<Page> {
  const initial = getGuide(id)!;
  const workspaceId = initial.workspaceId;
  // a draft still on this device is unsynced typing (sync clears drafts it delivers), whatever its timestamp
  const draft = loadGuideDrafts().find(d => d.id === id);
  let body = draft?.body ?? initial.body;
  let saved = initial.body;
  let tab = guideDefaultTab(body, location.search);
  let workspace: Workspace | undefined = getWorkspace(workspaceId);
  let library: Entry[] = [];
  let disposed = false, draftTimer = 0, syncTimer = 0;
  let editor: GuideEditor | null = null;
  let disposeEmbeds: (() => void) | undefined;
  let disposeAssets: (() => void) | undefined;
  const assetsSeen = () => loadGuideAssets(id).map(a => `${a.id}:${a.updatedAt}`).join('|');
  let assetKey = assetsSeen();

  const furl: Crumb = {text: 'furl', href: '/'};
  const crumbs = () => {
    const title = (guideTitleFromBody(body) ?? 'untitled').toLowerCase();
    ctx.setCrumbs([furl, {text: 'guides', href: '/guides'}, {text: title}], workspace ? {text: `« ${workspace.name}`, href: `/workspace/${workspace.id}`} : undefined);
    document.title = `furl: ${title}`;
  };

  ctx.root.innerHTML = `<div class="guide-page">
    <div class="tabs guide-tabs" role="tablist" aria-label="Guide view">
      <button type="button" role="tab" class="guide-tab" data-tab="read" id="guide-tab-read" aria-controls="guide-panel">read</button>
      <button type="button" role="tab" class="guide-tab" data-tab="edit" id="guide-tab-edit" aria-controls="guide-panel">edit</button>
    </div>
    <div class="guide-panel" id="guide-panel" role="tabpanel"></div>
  </div>`;
  const panel = ctx.root.querySelector<HTMLElement>('.guide-panel')!;
  const tabs = [...ctx.root.querySelectorAll<HTMLButtonElement>('.guide-tab')];

  const loadLibrary = async () => {
    if (!workspace) { library = []; return; }
    const key = workspaceLibraryKey(workspace);
    library = (await ctx.storage.view()).library.filter(e => e.puzzle === key);
  };

  let librarySeen = '';
  const refreshLibrary = async () => {
    await loadLibrary();
    const seen = JSON.stringify(library);
    const changed = seen !== librarySeen;
    librarySeen = seen;
    return changed;
  };
  const renderRead = () => {
    // a re-render (library, workspace or body sync) keeps what the reader typed into each scratchpad, by scratchpad
    // order, and the caret of a focused one
    const scratchpads = () => [...panel.querySelectorAll<HTMLTextAreaElement>('.embed-scratchpad textarea')];
    const typed = scratchpads().map(area => area.value);
    const focused = scratchpads().findIndex(area => area === document.activeElement);
    const caret = focused < 0 ? null : {start: scratchpads()[focused]!.selectionStart, end: scratchpads()[focused]!.selectionEnd};
    disposeEmbeds?.();
    disposeEmbeds = undefined;
    const {html, blocks} = renderGuideMarkdown(body);
    const article = document.createElement('article');
    article.className = 'guide-doc';
    article.innerHTML = html;
    panel.replaceChildren(article);
    paintAssets();
    const puzzle = workspace ? D.getPuzzle(workspace.puzzleId) : undefined;
    const target = workspace ?? {puzzleId: '', primitives: [], defaultView: '', background: '#e7f0fb'};
    // compiler indices stay paired with their own placeholder
    const pairs = blocks.flatMap(b => {
      const slot = article.querySelector<HTMLElement>(`[data-embed-slot="${b.index}"]`);
      return slot ? [{slot, compiled: D.compileGuideEmbed(b, target, library)}] : [];
    });
    disposeEmbeds = mountGuideEmbeds(pairs.map(p => p.slot), pairs.map(p => p.compiled), {puzzle, workspace: target, library});
    scratchpads().forEach((area, k) => {
      const value = typed[k];
      if (value) {
        area.value = value;
        area.dispatchEvent(new Event('input'));
      }
      if (k === focused && caret) {
        area.focus({preventScroll: true});
        area.setSelectionRange(caret.start, caret.end);
      }
    });
  };

  function paintAssets() {
    disposeAssets?.();
    disposeAssets = undefined;
    const article = panel.querySelector('.guide-doc');
    if (!article) return;
    // a repaint reads back the original `<img>` placeholders for boxes it swapped in before
    for (const missing of article.querySelectorAll<HTMLElement>('.guide-image-missing')) {
      const img = document.createElement('img');
      img.className = 'guide-image';
      img.dataset.assetId = missing.dataset.assetId ?? '';
      img.alt = missing.dataset.alt ?? '';
      missing.replaceWith(img);
    }
    disposeAssets = paintGuideAssets(article, getGuideAsset);
  }

  const upload = async (files: readonly File[]) => {
    const out: string[] = [];
    for (const file of files) {
      let asset: GuideAsset;
      try { asset = await guideAssetFromFile(file, id); }
      catch (error) {
        if (!disposed) ctx.banner.error(error instanceof Error ? error.message : String(error));
        continue;
      }
      try {
        await putGuideAsset(asset);
        out.push(guideAssetMarkdown(asset));
      } catch {
        if (!disposed) ctx.banner.error('local image save failed');
      }
    }
    return out;
  };

  const flush = () => {
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = 0; void saveGuideDraft({id, workspaceId, body, updatedAt: Date.now()}).catch(fail); }
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; sync(); }
  };
  const fail = () => { if (!disposed) ctx.banner.error('local guide save failed'); };
  const sync = () => {
    if (guideTitleProblem(body) || body === saved) return;
    const guide: GuideRecord = {id, workspaceId, body, updatedAt: Date.now()};
    saved = body;
    void putGuide(guide).catch(fail);
  };
  const changed = (text: string) => {
    body = text;
    crumbs();
    clearTimeout(draftTimer);
    draftTimer = window.setTimeout(() => { draftTimer = 0; void saveGuideDraft({id, workspaceId, body, updatedAt: Date.now()}).catch(fail); }, DRAFT_MS);
    clearTimeout(syncTimer);
    syncTimer = guideTitleProblem(body) ? 0 : window.setTimeout(() => { syncTimer = 0; sync(); }, SYNC_MS);
  };

  const renderEdit = () => {
    disposeEmbeds?.();
    disposeEmbeds = undefined;
    const catalog = workspace && D.getPuzzle(workspace.puzzleId) ? D.buildCatalog(D.getPuzzle(workspace.puzzleId)!, workspace.primitives) : undefined;
    editor = mountGuideEditor({body, catalog, library: () => library, onChange: changed, upload});
    const actions = document.createElement('div');
    actions.className = 'guide-actions';
    actions.innerHTML = '<button type="button" class="delete-guide" data-action="delete-guide">delete guide</button>';
    actions.querySelector('button')!.addEventListener('click', remove);
    actions.prepend(editor.controls);
    panel.replaceChildren(editor.element, actions);
  };

  const show = (next: 'read' | 'edit', focus = false) => {
    if (tab === 'edit' && next === 'read') flush();
    tab = next;
    disposeAssets?.();
    disposeAssets = undefined;
    editor?.dispose();
    editor = null;
    for (const t of tabs) {
      const on = t.dataset.tab === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `guide-tab-${tab}`);
    const url = tab === 'edit' ? `${location.pathname}?edit=1` : location.pathname;
    if (url !== location.pathname + location.search) ctx.replaceRoute(url);
    if (tab === 'read') {
      renderRead();
      // entering `read` picks up library edits made meanwhile
      void refreshLibrary().then(changed => { if (changed && !disposed && tab === 'read') renderRead(); }).catch(() => {});
    } else renderEdit();
    if (focus) tabs.find(t => t.dataset.tab === tab)?.focus();
  };

  function remove() {
    clearTimeout(draftTimer); clearTimeout(syncTimer); draftTimer = syncTimer = 0;
    const restore: GuideRecord = {id, workspaceId, body: guideTitleProblem(body) ? saved : body, updatedAt: Date.now()};
    // unsynced typing (a body without a valid title, or a draft from before) comes back as the local draft
    const draftBody = body !== restore.body ? body : loadGuideDrafts().find(d => d.id === id && d.body !== restore.body)?.body;
    ctx.navigate('/guides');
    // the guide's assets go with it and come back with it, data included
    const assets: GuideAsset[] = [];
    void deleteGuide(id, assets).then(() => {
      ctx.undo.undo('guide deleted', () => void putGuide({...restore, updatedAt: Date.now()}, assets)
        .then(() => draftBody === undefined ? undefined : saveGuideDraft({id, workspaceId, body: draftBody, updatedAt: Date.now()}))
        .catch(() => ctx.banner.error('local guide save failed')));
    }).catch(fail);
  }

  tabs.forEach(t => t.addEventListener('click', () => { if (t.dataset.tab !== tab) show(t.dataset.tab as 'read' | 'edit'); }));
  ctx.root.querySelector('.guide-tabs')!.addEventListener('keydown', e => {
    const key = (e as KeyboardEvent).key;
    if (key === 'ArrowLeft' || key === 'ArrowRight') { e.preventDefault(); show(tab === 'read' ? 'edit' : 'read', true); }
  });

  // sync can deliver a newer body (another device, an agent) or the workspace; typing in `edit` is never overwritten
  const offGuides = onGuidesChanged(() => {
    const now = getGuide(id);
    if (!now) return; // deleted elsewhere: the app re-renders this route as not found
    // an asset that arrives (or goes) later repaints only the images
    const assetsNow = assetsSeen();
    if (assetsNow !== assetKey) {
      assetKey = assetsNow;
      if (tab === 'read') paintAssets();
    }
    if (now.body === saved || now.body === body) { saved = now.body; return; }
    if (tab === 'edit' && (editor?.focused() || draftTimer || syncTimer || body !== saved)) return;
    saved = body = now.body;
    crumbs();
    if (tab === 'read') renderRead(); else editor?.setValue(body);
  });
  const offWorkspaces = onWorkspacesChanged(() => {
    const next = getWorkspace(workspaceId);
    if (JSON.stringify(next ?? null) === JSON.stringify(workspace ?? null)) return;
    workspace = next;
    crumbs();
    void loadLibrary().then(() => { if (!disposed && tab === 'read') renderRead(); });
  });

  // Library records have no change event. Keep editor suggestions current and repaint the read view on changes.
  const poll = window.setInterval(() => {
    if (disposed) return;
    void refreshLibrary().then(changed => { if (changed && !disposed && tab === 'read') renderRead(); }).catch(() => {});
  }, 2000);

  crumbs();
  await refreshLibrary().catch(() => {});
  if (panel.isConnected) show(tab);

  return {
    dispose() {
      flush();
      disposed = true;
      clearInterval(poll);
      offGuides();
      offWorkspaces();
      editor?.dispose();
      disposeEmbeds?.();
      disposeAssets?.();
    },
  };
}
