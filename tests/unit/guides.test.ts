import {strict as assert} from 'node:assert';
import {test} from 'bun:test';
import {Database} from 'bun:sqlite';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from '../../server/index';
import {runOp} from '../../server/op';
import {Store} from '../../server/store';
import {StorageClient} from '../../src/storage/client';
import {onGuidesChanged, bindWorkspaces, createWorkspace, decodeGuide, deleteWorkspace, getGuide, guideTitleFromBody, loadGuides, restoreWorkspace, createGuide, loadWorkspaces} from '../../src/storage/index';
import type {SyncOp, SyncResponse} from '../../src/storage/sync-codec';
import {storageFixture} from './storage-fixture';
import {renderMath} from '../../src/ui/guides';

const uid = () => crypto.randomUUID();
const workspace = (id = uid()) => ({
  id, puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}], libraryKey:`3x3x2:${id}`,
});
const guide = (workspaceId: string, body = '# Title\ntext', id = uid()) => ({id, workspaceId, body, updatedAt:1});
const pull = async (origin: string) => (await (await fetch(new URL('/api/sync', origin), {
  method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[]}),
})).json()) as SyncResponse;
const live = (response: SyncResponse, table: string) => response.changes.filter(c => c.table === table && !c.deleted);

test('guide titles come from the leading heading', () => {
  assert.equal(guideTitleFromBody('# Hello world\nbody'), 'Hello world');
  assert.equal(guideTitleFromBody('\n  # Spaced ##\n'), 'Spaced');
  assert.equal(guideTitleFromBody('no heading\n# later'), null);
  assert.equal(guideTitleFromBody('#nospace'), null);
  assert.throws(() => decodeGuide({id:uid(), workspaceId:uid(), body:1, updatedAt:0}));
  assert.throws(() => decodeGuide({...guide(uid()), extra:1}));
});

test('a database created before guides gains the table and keeps its rows', () => {
  const path = join(tmpdirSync(), 'old.db');
  const old = new Database(path, {create:true});
  old.exec(`
    CREATE TABLE meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, revision INTEGER NOT NULL, epoch TEXT);
    INSERT INTO meta VALUES(1,2,7,'epoch-1');
    CREATE TABLE records(id TEXT PRIMARY KEY,puzzle TEXT NOT NULL,revision INTEGER NOT NULL,operation_id TEXT NOT NULL,device_id TEXT NOT NULL,deleted INTEGER NOT NULL,entry TEXT);
    CREATE TABLE operations(id TEXT PRIMARY KEY,request TEXT NOT NULL,receipt TEXT NOT NULL);
    INSERT INTO operations VALUES('op','{}','{}');
    CREATE TABLE visitors(id INTEGER PRIMARY KEY CHECK(id=1), count INTEGER NOT NULL);
    INSERT INTO visitors VALUES(1,41);
    CREATE TABLE workspaces(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,data TEXT);
    INSERT INTO workspaces VALUES('w',7,1,NULL);
  `);
  old.close();
  const store = new Store(path);
  try {
    assert.equal(store.sync({since:0, ops:[]}).rev, 7);
    assert.equal(store.epoch, 'epoch-1');
    assert.equal(store.getVisitors(), 41);
    assert.equal((store.db.query('SELECT COUNT(*) AS n FROM operations').get() as {n:number}).n, 1);
    assert.equal(store.sync({since:0, ops:[]}).changes.length, 1, 'the workspace tombstone survived');
    assert.equal((store.db.query('SELECT COUNT(*) AS n FROM guides').get() as {n:number}).n, 0);
  } finally { store.close(); }
});
function tmpdirSync() { return require('node:fs').mkdtempSync(join(tmpdir(), 'furl-guides-')); }

test('guides validate on the server and delete with their workspace', () => {
  const store = new Store(':memory:');
  try {
    const w = workspace(), g = guide(w.id), op = (o: Partial<SyncOp> & Pick<SyncOp, 'table' | 'kind' | 'rowId'>) => ({id:uid(), ...o}) as SyncOp;
    const ok = (ops: SyncOp[]) => store.sync({since:0, ops});
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected[0]!.reason, 'missing workspace');
    assert.equal(ok([op({table:'workspaces', kind:'put', rowId:w.id, fields:w} as never)]).rejected.length, 0);
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:{...g, body:3}} as never)]).rejected[0]!.reason, 'invalid guide body');
    assert.equal(ok([op({table:'guides', kind:'put', rowId:uid(), fields:g} as never)]).rejected[0]!.reason, 'mismatched guide id');
    assert.deepEqual(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected, []);
    const w2 = workspace();
    ok([op({table:'workspaces', kind:'put', rowId:w2.id, fields:w2} as never)]);
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:{...g, workspaceId:w2.id}} as never)]).rejected[0]!.reason, 'guide workspace is immutable');
    const edited = {...g, body:'# Edited', updatedAt:2};
    assert.deepEqual(ok([op({table:'guides', kind:'put', rowId:g.id, fields:edited} as never)]).rejected, []);
    assert.equal((store.list('guides', g.id)[0] as {guide:{body:string}}).guide.body, '# Edited');
    // deleting the workspace deletes the guide with a tombstone; a later put into the dead workspace is refused
    const before = store.sync({since:0, ops:[]}).rev;
    const deleted = ok([op({table:'workspaces', kind:'del', rowId:w.id} as never)]);
    assert.equal(deleted.rev, before + 2);
    assert.deepEqual(store.list('guides'), []);
    assert.ok(deleted.changes.some(c => c.table === 'guides' && c.id === g.id && c.deleted));
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected[0]!.reason, 'missing workspace');
    // a deleted guide id keeps its workspace
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:{...g, workspaceId:w2.id}} as never)]).rejected[0]!.reason, 'guide workspace is immutable');
    // a body has no arbitrary length limit
    const big = guide(w2.id, '# Big\n' + 'x'.repeat(1_000_000));
    assert.deepEqual(ok([op({table:'guides', kind:'put', rowId:big.id, fields:big} as never)]).rejected, []);
    // a guide delete of a live row writes one tombstone, of an absent row nothing
    const h = guide(w2.id);
    ok([op({table:'guides', kind:'put', rowId:h.id, fields:h} as never)]);
    const rev = store.sync({since:0, ops:[]}).rev;
    assert.equal(ok([op({table:'guides', kind:'del', rowId:h.id} as never)]).rev, rev + 1);
    assert.equal(ok([op({table:'guides', kind:'del', rowId:h.id} as never)]).rev, rev + 1);
  } finally { store.close(); }
});

test('the client cascade-deletes guides with a workspace and undo restores both', async () => {
  const fixture = storageFixture(), server = createServer('dist');
  try {
    const a = await new StorageClient('guides-a', server.url.origin, false).open();
    bindWorkspaces(a);
    const w = createWorkspace({puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}]});
    await a.sync();
    const first = await createGuide(w.id, '# One'), second = await createGuide(w.id, '# Two');
    assert.deepEqual(loadGuides(w.id).map(g => g.id).sort(), [first.id, second.id].sort());
    await assert.rejects(createGuide(uid(), '# Orphan'), /missing workspace/);
    await assert.rejects(a.saveGuide({...first, workspaceId:uid()}), /missing workspace/);
    assert.deepEqual(await a.sync(), {synced:true});
    assert.equal(live(await pull(server.url.origin), 'guides').length, 2);

    // a draft stays on the device until saved
    await a.saveGuideDraft({id:first.id, workspaceId:w.id, body:'# One\nunfinished', updatedAt:5});
    assert.equal((await a.readGuides()).drafts.length, 1);

    const removed = deleteWorkspace(w.id)!;
    assert.equal((await removed.guides).length, 2);
    await removed.committed;
    assert.deepEqual(loadGuides(), [], 'the cascade hid the guides locally');
    assert.equal(getGuide(first.id), undefined);
    assert.deepEqual(await a.sync(), {synced:true});
    const after = await pull(server.url.origin);
    assert.deepEqual([live(after, 'workspaces').length, live(after, 'guides').length], [0, 0]);

    await restoreWorkspace(removed);
    assert.deepEqual(loadGuides(w.id).map(g => g.id).sort(), [first.id, second.id].sort());
    assert.equal(loadWorkspaces().some(x => x.id === w.id), true);
    assert.deepEqual(await a.sync(), {synced:true});
    const restored = await pull(server.url.origin);
    assert.deepEqual([live(restored, 'workspaces').length, live(restored, 'guides').length], [1, 2]);

    // a second device converges, including the tombstones, and drops a draft a remote edit replaces
    const b = await new StorageClient('guides-b', server.url.origin, false).open();
    assert.deepEqual(await b.sync(), {synced:true});
    assert.equal((await b.readGuides()).guides.length, 2);
    await b.saveGuideDraft({id:second.id, workspaceId:w.id, body:'local', updatedAt:9});
    await a.saveGuide({...second, body:'# Two edited', updatedAt:10});
    await a.sync();
    await b.sync();
    const view = await b.readGuides();
    assert.equal(view.guides.find(g => g.id === second.id)!.body, '# Two edited');
    assert.deepEqual(view.drafts, []);
    assert.equal(await a.deleteGuide(first.id), true);
    assert.equal(await a.deleteGuide(first.id), false);
    await a.sync();
    await b.sync();
    assert.deepEqual((await b.readGuides()).guides.map(g => g.id), [second.id]);
    a.close(); b.close();
  } finally { fixture.restore(); await server.stop(true); }
});

test('an envelope written before guides is upgraded on read', async () => {
  const fixture = storageFixture();
  try {
    const c = await new StorageClient('legacy-guides', '', false).open();
    const state = fixture.state('legacy-guides') as Record<string, unknown>;
    delete state.guides; delete state.guideDrafts;
    c.close();
    fixture.seed('legacy-guides', state);
    const again = await new StorageClient('legacy-guides', '', false).open();
    assert.deepEqual(await again.readGuides(), {guides:[], drafts:[]});
    again.close();
  } finally { fixture.restore(); }
});

test('furl op lists, reads, writes and deletes guides', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-op-guides-')), db = join(dir, 'f.db');
  const w = workspace(), g = guide(w.id);
  await runOp(['--db', db, 'put', 'workspaces', w.id, JSON.stringify(w)]);
  const put = await runOp(['--db', db, 'put', 'guides', g.id, JSON.stringify(g)]) as {change:{guide:unknown}};
  assert.deepEqual(put.change.guide, g);
  assert.equal(((await runOp(['--db', db, 'list', 'guides'])) as unknown[]).length, 1);
  assert.equal(((await runOp(['--db', db, 'get', 'guides', g.id])) as {id:string}).id, g.id);
  await assert.rejects(runOp(['--db', db, 'put', 'guides', uid(), JSON.stringify(g)]), /mismatched guide id/);
  await runOp(['--db', db, 'del', 'guides', g.id]);
  assert.deepEqual(await runOp(['--db', db, 'list', 'guides']), []);
  await assert.rejects(runOp(['--db', db, 'get', 'guides', g.id]), /row not found/);
});

test('local guide writes notify subscribers and the settings undo restores linked guides', async () => {
  const fixture = storageFixture();
  try {
    const client = await new StorageClient('guides-notify', '', false).open();
    bindWorkspaces(client);
    let calls = 0;
    const off = onGuidesChanged(() => { calls++; });
    const w = createWorkspace({puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}]});
    const step = async (action: () => Promise<unknown>, label: string) => { const before = calls; await action(); assert.ok(calls > before, label + ' did not notify'); };
    const w2 = createWorkspace({puzzleId:'3x3x2', name:'w2', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}]});
    await new Promise(r => setTimeout(r, 10));
    let g!: Awaited<ReturnType<typeof createGuide>>;
    await step(async () => { g = await createGuide(w2.id, '# A'); }, 'create');
    await step(() => client.saveGuide({...g, body:'# B', updatedAt:2}), 'save');
    await step(() => client.saveGuideDraft({id:g.id, workspaceId:w2.id, body:'draft', updatedAt:3}), 'draft');
    await step(() => client.clearGuideDraft(g.id), 'clear draft');
    // the settings screen undoes a workspace delete with restoreWorkspace, which puts the guides back too
    const removed = deleteWorkspace(w2.id)!;
    await removed.committed;
    assert.deepEqual(loadGuides(), []);
    assert.deepEqual((await removed.guides).map(x => x.id), [g.id]);
    await step(() => restoreWorkspace(removed), 'restore');
    assert.deepEqual(loadGuides(w2.id).map(x => x.id), [g.id]);
    await step(() => client.deleteGuide(g.id), 'delete');
    off();
    const source = await Bun.file('src/ui/settings.ts').text();
    assert.ok(source.includes('restoreWorkspace(removed)') && !source.includes('putWorkspace(removed.workspace'), 'settings undo must restore guides');
    // tombstone ownership is also checked locally while the delete is pending
    await assert.rejects(client.saveGuide({...g, workspaceId:w.id}), /immutable/);
    client.close();
  } finally { fixture.restore(); }
});

// math lexing and KaTeX output need no DOM; sanitizing and slot forgery are covered in the browser e2e
const mathHtml = async (body: string) => {
  const {Marked} = await import('marked');
  const {mathMarked, scratchpadMarked} = await import('../../src/domain/index');
  const {renderMath} = await import('../../src/ui/guides');
  const embeds: string[] = [];
  const md = new Marked({gfm: true}).use(scratchpadMarked(() => (embeds.push('scratchpad'), ''))).use(mathMarked(renderMath)).use({
    renderer: {code: (token: {lang?: string; text: string}) => /^(player|result)\b/.test(token.lang ?? '') ? (embeds.push(token.text), '') : false},
  });
  return {html: md.parse(body, {async: false}) as string, embeds};
};
const mathCount = (html: string) => (html.match(/class="katex"/g) ?? []).length;

test('guides render inline and display latex math', async () => {
  const inline = (await mathHtml('# T\n\nenergy $E = mc^2$ here')).html;
  assert.equal(mathCount(inline), 1);
  assert.doesNotMatch(inline, /katex-display/);
  const display = (await mathHtml('# T\n\n$$\\int_0^1 x\\,dx$$\n\n$$\na^2 + b^2\n= c^2\n$$\n\nmid-line $$y$$ too')).html;
  assert.equal((display.match(/katex-display/g) ?? []).length, 3);
  assert.match(display, /<math/);
});

test('invalid latex renders an error span instead of throwing', async () => {
  assert.match((await mathHtml('$\\frac{1$ and $\\notacommand$')).html, /katex-error/);
});

test('escaped dollars, prose dollars and currency stay literal', async () => {
  for (const body of ['cost \\$5 and \\$10', 'costs $5 and $10 total', 'a lone $ sign', 'price $ 5 $ here', '$a\n\nb$']) {
    assert.equal(mathCount((await mathHtml(body)).html), 0, body);
  }
  assert.match((await mathHtml('cost \\$5 and \\$10')).html, /\$5 and \$10/);
});

test('math is not parsed inside code, embed fences or scratchpad lines', async () => {
  const body = ['# T', '', 'use `$a + $b$` inline', '', '```', '$x$ and $$y$$', '```', '', '```player', '$sune$ $macro$', '```', '', '```result', '$$', '$macro', '$$', '```', '', '::scratchpad', '', '    $$indented$$'].join('\n');
  const {html, embeds} = await mathHtml(body);
  assert.equal(mathCount(html), 0);
  assert.deepEqual(embeds, ['$sune$ $macro$', '$$\n$macro\n$$', 'scratchpad']);
});

test('math output has no links, scripts or event handlers', () => {
  for (const tex of ['\\href{javascript:alert(1)}{click}', '\\url{javascript:alert(1)}', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '\\includegraphics{x.png}', '\\htmlId{a}{b}\\htmlStyle{color:red}{c}']) {
    const out = renderMath(tex, false);
    assert.doesNotMatch(out, /<script|<img|<a[ >]|<[^>]*\s(?:href|onerror)=|\sid="a"|style="color:red/, tex);
  }
});

test('an escaped dollar followed by dollars never opens math', async () => {
  for (const body of ['\\$$x$$', 'a \\$$x$ b']) assert.equal(mathCount((await mathHtml(body)).html), 0, body);
  assert.equal(mathCount((await mathHtml('\\\\$x$')).html), 1);
});

test('display math allows blank lines but never reaches into a fence', async () => {
  assert.equal(mathCount((await mathHtml('$$\na\n\nb\n$$')).html), 1);
  const {html, embeds} = await mathHtml('$$\nx\n\n```player\nR\n$$\n```\n');
  assert.equal(mathCount(html), 0);
  assert.deepEqual(embeds, ['R\n$$']);
});
