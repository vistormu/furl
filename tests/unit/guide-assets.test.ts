// Guide assets (0049): codec, svg sanitizer, upload validation, sqlite and client cascade with undo, sync roundtrip.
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
import {
  base64Size, bindWorkspaces, bytesToBase64, createGuide, createWorkspace, decodeGuideAsset, deleteGuide, deleteWorkspace, getGuideAsset,
  guideAssetFileProblem, guideAssetFromFile, guideAssetMarkdown, loadGuideAssets, MAX_GUIDE_ASSET_BYTES, putGuide, putGuideAsset,
  restoreWorkspace, sanitizeSvg, SvgError, type GuideAsset,
} from '../../src/storage/index';
import {highlightGuideMarkdown} from '../../src/ui/guide-editor';
import type {SyncResponse} from '../../src/storage/sync-codec';
import {storageFixture} from './storage-fixture';

const uid = () => crypto.randomUUID();
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const PNG = bytesToBase64(PNG_BYTES);
const b64 = (text: string) => bytesToBase64(new TextEncoder().encode(text));
const svgText = sanitizeSvg('<svg viewBox="0 0 4 4"><rect width="4" height="4" fill="red"/></svg>');
const workspace = (id = uid()) => ({
  id, puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}], libraryKey:`3x3x2:${id}`,
});
const guide = (workspaceId: string, id = uid()) => ({id, workspaceId, body:'# Title', updatedAt:1});
const asset = (guideId: string, over: Partial<GuideAsset> = {}): GuideAsset =>
  ({id:uid(), guideId, name:'cube.png', mime:'image/png', data:PNG, updatedAt:1, ...over});
const put = (table: string, fields: {id: string; [key: string]: unknown}) => ({table, id:uid(), rowId:fields.id, kind:'put', fields});
const del = (table: string, rowId: string) => ({table, id:uid(), rowId, kind:'del'});
const live = (response: SyncResponse, table: string) => response.changes.filter(c => c.table === table && !c.deleted);
const pull = async (origin: string) => (await (await fetch(new URL('/api/sync', origin), {
  method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[]}),
})).json()) as SyncResponse;

test('the asset codec checks shape, type, base64, size and magic bytes', () => {
  const g = uid();
  assert.deepEqual(decodeGuideAsset(asset(g, {id:g})), asset(g, {id:g}));
  assert.equal(base64Size('iVBORw0KGgo='), 8);
  assert.equal(base64Size('YQ=='), 1);
  assert.throws(() => decodeGuideAsset({...asset(g), extra:1}), /invalid fields/);
  assert.throws(() => decodeGuideAsset(asset(g, {mime:'image/bmp' as never})), /unsupported asset type/);
  assert.throws(() => decodeGuideAsset(asset(g, {name:' '})), /invalid asset name/);
  assert.throws(() => decodeGuideAsset(asset(g, {name:'x'.repeat(256)})), /invalid asset name/);
  assert.throws(() => decodeGuideAsset(asset(g, {data:'abc'})), /invalid asset data/);
  assert.throws(() => decodeGuideAsset(asset(g, {data:'ab!='})), /invalid asset data/);
  assert.throws(() => decodeGuideAsset(asset(g, {data:''})), /asset too large/);
  // the size limit counts decoded bytes: exactly 2 MB passes, one byte more does not
  const sized = (n: number) => { const bytes = new Uint8Array(n); bytes.set(PNG_BYTES); return bytesToBase64(bytes); };
  assert.equal(decodeGuideAsset(asset(g, {data:sized(MAX_GUIDE_ASSET_BYTES)})).data.length, Math.ceil(MAX_GUIDE_ASSET_BYTES / 3) * 4);
  assert.throws(() => decodeGuideAsset(asset(g, {data:sized(MAX_GUIDE_ASSET_BYTES + 1)})), /asset too large/);
  // deep checks: a png must look like one, an svg must already be sanitized; the shallow check skips both
  assert.throws(() => decodeGuideAsset(asset(g, {mime:'image/jpeg'})), /mismatched asset type/);
  assert.throws(() => decodeGuideAsset(asset(g, {data:b64('GIF89a......')})), /mismatched asset type/);
  assert.doesNotThrow(() => decodeGuideAsset(asset(g, {mime:'image/jpeg'}), false));
  assert.doesNotThrow(() => decodeGuideAsset(asset(g, {mime:'image/svg+xml', data:b64(svgText)})));
  const dirty = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  assert.throws(() => decodeGuideAsset(asset(g, {mime:'image/svg+xml', data:b64(dirty)})), /unsanitized svg/);
  assert.throws(() => decodeGuideAsset(asset(g, {mime:'image/svg+xml', data:b64('<svg>')})), /invalid svg/);
});

test('the svg sanitizer strips script vectors and keeps drawings', () => {
  const clean = (source: string) => sanitizeSvg(source);
  const vectors = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="1" height="1" onclick="alert(2)" ONMOUSEOVER="x()"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a href="javascript:alert(1)"><rect/></a><use xlink:href="java\tscript:alert(1)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></body></foreignObject></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.test/sprite.svg#x"/><image href="https://evil.test/a.png"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onload" to="alert(1)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.test/x.css);</style><rect style="fill:url(https://evil.test/p)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(vbscript:msgbox)"/><iframe src="data:text/html,x"/></svg>',
  ];
  for (const vector of vectors) {
    const out = clean(vector);
    assert.doesNotMatch(out, /script|onload|onclick|onmouseover|foreignObject|evil\.test|@import|<a |animate|<set|iframe|data:text/i, vector);
    assert.equal(clean(out), out, 'sanitizing is idempotent');
  }
  // drawings, internal references, gradients, text and embedded rasters survive
  const art = '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd"><!-- c --><svg viewBox="0 0 10 10">'
    + '<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><path id="p" d="M0 0\nL1 1"/></defs>'
    + '<use href="#p" fill="url(#g)"/><text x="1">a &lt; b &amp; c<![CDATA[ > d ]]></text>'
    + `<image href="data:image/png;base64,${PNG}"/></svg>`;
  const out = clean(art);
  assert.equal(out, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient>'
    + '<path id="p" d="M0 0&#10;L1 1"/></defs><use href="#p" fill="url(#g)"/><text x="1">a &lt; b &amp; c &gt; d </text>'
    + `<image href="data:image/png;base64,${PNG}"/></svg>`);
  assert.equal(clean(out), out);
  // xlink references keep their namespace declaration
  assert.match(clean('<svg><use xlink:href="#a"/></svg>'), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" xmlns:xlink="http:\/\/www.w3.org\/1999\/xlink"><use xlink:href="#a"\/><\/svg>$/);
  // malformed, non-svg and entity-declaring documents are refused
  for (const bad of [
    '', 'hello', '<svg>', '<svg></g>', '<svg><rect></svg>', '<svg a="1" a="2"/>', '<svg>&nbsp;</svg>', '<svg>a & b</svg>',
    '<html><body/></html>', '<svg xmlns="http://example.test/"/>', '<svg/><svg/>', 'x<svg/>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>', '<svg><!-- open</svg>', '<svg width="<"/>',
  ]) assert.throws(() => clean(bad), SvgError, bad);
});

test('picked files become validated assets; type and size problems are reported', async () => {
  const g = uid();
  assert.equal(guideAssetFileProblem({type:'image/png', size:10}), null);
  assert.match(guideAssetFileProblem({type:'application/pdf', size:10})!, /unsupported image type/);
  assert.match(guideAssetFileProblem({type:'image/png', size:MAX_GUIDE_ASSET_BYTES + 1})!, /larger than 2 MB/);
  assert.equal(guideAssetFileProblem({type:'image/png', size:MAX_GUIDE_ASSET_BYTES}), null);
  const png = await guideAssetFromFile(new File([PNG_BYTES], 'cube.png', {type:'image/png'}), g, 7);
  assert.deepEqual({...png, id:''}, {id:'', guideId:g, name:'cube.png', mime:'image/png', data:PNG, updatedAt:7});
  const svg = await guideAssetFromFile(new File(['<svg onload="x()"><script>x()</script><circle r="1"/></svg>'], 'd.svg', {type:'image/svg+xml'}), g);
  assert.equal(new TextDecoder().decode(Uint8Array.from(atob(svg.data), c => c.charCodeAt(0))), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>');
  // a type-less paste is sniffed
  assert.equal((await guideAssetFromFile(new File([PNG_BYTES], ''), g)).mime, 'image/png');
  await assert.rejects(guideAssetFromFile(new File([PNG_BYTES], 'x.gif', {type:'image/gif'}), g), /not a valid gif/);
  await assert.rejects(guideAssetFromFile(new File(['<svg>'], 'x.svg', {type:'image/svg+xml'}), g), /svg could not be read/);
  await assert.rejects(guideAssetFromFile(new File(['%PDF'], 'x.pdf', {type:'application/pdf'}), g), /unsupported image type/);
  await assert.rejects(guideAssetFromFile(new File([new Uint8Array(MAX_GUIDE_ASSET_BYTES + 1)], 'big.png', {type:'image/png'}), g), /larger than 2 MB/);
  assert.equal(guideAssetMarkdown({id:'i', name:'a [b] \\c'}), '![a \\[b\\] \\\\c](asset:i)');
  // the editor backdrop marks image syntax without changing the text
  const line = `see ![a \\] b](asset:${g}) and \`code\``;
  const html = highlightGuideMarkdown(`# T\n${line}`);
  assert.match(html, /<span class="md-image">!\[a \\\] b\]\(asset:[0-9a-f-]+\)<\/span>/);
  assert.equal(html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'), `# T\n${line}`);
});

test('sqlite stores guide assets, checks their guide and cascades deletes', () => {
  const store = new Store(':memory:');
  try {
    const w = workspace(), g = guide(w.id), g2 = guide(w.id);
    const a = asset(g.id), b = asset(g.id, {mime:'image/svg+xml', name:'d.svg', data:b64(svgText)}), c = asset(g2.id);
    let r = store.sync({since:0, ops:[put('workspaces', w), put('guides', g), put('guides', g2), put('guide_assets', a), put('guide_assets', b), put('guide_assets', c)]});
    assert.deepEqual(r.rejected, []);
    assert.equal(store.list('guide_assets').length, 3);
    const orphan = put('guide_assets', asset(uid()));
    const moved = put('guide_assets', {...a, guideId:g2.id});
    const dirty = put('guide_assets', asset(g.id, {mime:'image/svg+xml', data:b64('<svg onload="x()"/>')}));
    r = store.sync({since:0, ops:[orphan, moved, dirty]});
    assert.deepEqual(r.rejected.map(x => [x.id, x.reason]), [[orphan.id, 'missing guide'], [moved.id, 'asset guide is immutable'], [dirty.id, 'unsanitized svg']]);

    // a guide delete tombstones its assets in the same transaction, after the guide
    const before = r.rev;
    r = store.sync({since:before, epoch:r.epoch, ops:[del('guides', g.id)]});
    assert.deepEqual(r.changes.map(x => [x.table, x.id, x.rev, x.deleted]), [['guides', g.id, before + 1, true], ['guide_assets', a.id, before + 2, true], ['guide_assets', b.id, before + 3, true]]);
    assert.deepEqual(store.list('guide_assets').map(x => x.id), [c.id]);
    // undo: the guide comes back first, then its assets
    r = store.sync({since:r.rev, epoch:r.epoch, ops:[put('guides', g), put('guide_assets', a), put('guide_assets', b)]});
    assert.deepEqual(r.rejected, []);
    assert.equal(store.list('guide_assets').length, 3);
    // a workspace delete reaches the assets of every guide in it
    r = store.sync({since:r.rev, epoch:r.epoch, ops:[del('workspaces', w.id)]});
    assert.deepEqual(store.list('guide_assets'), []);
    assert.equal(r.changes.filter(x => x.table === 'guide_assets' && x.deleted).length, 3);
    // an asset delete of a tombstone does not advance the counter
    const rev = r.rev;
    assert.equal(store.sync({since:rev, epoch:r.epoch, ops:[del('guide_assets', a.id)]}).rev, rev);
  } finally { store.close(); }
});

test('a database from before guide assets gains the table and keeps its revision', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-assets-migrate-')), path = join(dir, 'f.db');
  const w = workspace();
  const first = new Store(path);
  const rev = first.sync({since:0, ops:[put('workspaces', w), put('guides', guide(w.id))]}).rev;
  first.close();
  const raw = new Database(path);
  raw.exec('DROP TABLE guide_assets');
  raw.close();
  const again = new Store(path);
  try {
    assert.equal(again.list('guides').length, 1);
    assert.deepEqual(again.list('guide_assets'), []);
    assert.equal(again.sync({since:rev, epoch:again.epoch, ops:[]}).rev, rev);
  } finally { again.close(); }
});

test('furl op lists, writes and deletes guide assets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-op-assets-')), db = join(dir, 'f.db');
  const w = workspace(), g = guide(w.id), a = asset(g.id);
  await runOp(['--db', db, 'put', 'workspaces', w.id, JSON.stringify(w)]);
  await runOp(['--db', db, 'put', 'guides', g.id, JSON.stringify(g)]);
  const done = await runOp(['--db', db, 'put', 'guide_assets', a.id, JSON.stringify(a)]) as {change:{asset:unknown}};
  assert.deepEqual(done.change.asset, a);
  assert.deepEqual(((await runOp(['--db', db, 'list', 'guide_assets'])) as {id:string}[]).map(x => x.id), [a.id]);
  await runOp(['--db', db, 'del', 'guides', g.id]);
  assert.deepEqual(await runOp(['--db', db, 'list', 'guide_assets']), []);
  await assert.rejects(runOp(['--db', db, 'put', 'guide_assets', a.id, JSON.stringify(a)]), /missing guide/);
});

test('the client stores assets offline, syncs them and restores them on guide and workspace undo', async () => {
  const fixture = storageFixture(), server = createServer('dist');
  try {
    const a = await new StorageClient('assets-a', server.url.origin, false).open();
    bindWorkspaces(a);
    const w = createWorkspace({puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}]});
    const g = await createGuide(w.id, '# Pictures');
    // offline: the asset is visible locally before any sync
    const png = asset(g.id), svg = asset(g.id, {mime:'image/svg+xml', name:'d.svg', data:b64(svgText)});
    await putGuideAsset(png);
    await putGuideAsset(svg);
    assert.deepEqual(loadGuideAssets(g.id).map(x => x.id), [png.id, svg.id]);
    assert.equal(getGuideAsset(png.id)?.data, PNG);
    await assert.rejects(putGuideAsset(asset(uid())), /missing guide/);
    await assert.rejects(putGuideAsset({...png, guideId:(await createGuide(w.id, '# Other')).id}), /asset guide is immutable/);
    await assert.rejects(putGuideAsset(asset(g.id, {mime:'image/svg+xml', data:b64('<svg onload="x()"/>')})), /unsanitized svg/);
    assert.deepEqual(await a.sync(), {synced:true});
    assert.equal(live(await pull(server.url.origin), 'guide_assets').length, 2);

    // a second device receives the data
    const b = await new StorageClient('assets-b', server.url.origin, false).open();
    assert.deepEqual(await b.sync(), {synced:true});
    assert.deepEqual(b.guideAssetSnapshot.map(x => x.data).sort(), [PNG, b64(svgText)].sort());

    // guide delete takes its assets; undo puts both back in one local transaction
    const gone: GuideAsset[] = [];
    assert.equal(await deleteGuide(g.id, gone), true);
    assert.deepEqual(gone.map(x => x.id), [png.id, svg.id]);
    assert.deepEqual(loadGuideAssets(g.id), []);
    await a.sync();
    assert.equal(live(await pull(server.url.origin), 'guide_assets').length, 0);
    await putGuide({...g, updatedAt:2}, gone);
    assert.deepEqual(loadGuideAssets(g.id).map(x => x.data), [PNG, b64(svgText)]);
    assert.deepEqual(await a.sync(), {synced:true});
    assert.equal(live(await pull(server.url.origin), 'guide_assets').length, 2);
    await b.sync();
    assert.equal(b.guideAssetSnapshot.length, 2);

    // workspace delete reaches the assets; the settings undo restores workspace, guides and assets
    const removed = deleteWorkspace(w.id)!;
    await removed.committed;
    assert.deepEqual((await removed.assets).map(x => x.id).sort(), [png.id, svg.id].sort());
    assert.deepEqual(loadGuideAssets(g.id), []);
    await a.sync();
    assert.equal(live(await pull(server.url.origin), 'guide_assets').length, 0);
    await b.sync();
    assert.deepEqual(b.guideAssetSnapshot, []);
    await restoreWorkspace(removed);
    assert.equal(loadGuideAssets(g.id).length, 2);
    assert.deepEqual(await a.sync(), {synced:true});
    assert.equal(live(await pull(server.url.origin), 'guide_assets').length, 2);
    await b.sync();
    assert.equal(b.guideAssetSnapshot.length, 2);

    // the stored envelope survives a reopen with its assets
    a.close();
    const again = await new StorageClient('assets-a', server.url.origin, false).open();
    assert.equal(again.guideAssetSnapshot.length, 2);
    again.close(); b.close();
  } finally { fixture.restore(); await server.stop(true); }
});

test('an envelope written before guide assets is upgraded on read', async () => {
  const fixture = storageFixture();
  try {
    const c = await new StorageClient('legacy-assets', '', false).open();
    const state = fixture.state('legacy-assets') as Record<string, unknown>;
    delete state.guideAssets;
    c.close();
    fixture.seed('legacy-assets', state);
    const again = await new StorageClient('legacy-assets', '', false).open();
    assert.deepEqual(again.guideAssetSnapshot, []);
    again.close();
  } finally { fixture.restore(); }
});
