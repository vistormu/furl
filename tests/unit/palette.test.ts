// Global cube palette presets (0063), collection banner tones (0064) and synced sticker labels (0065).
import {strict as assert} from 'node:assert';
import {afterEach, expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {StorageClient} from '../../src/storage/client';
import {decodeAppSettings, SETTINGS_ID} from '../../src/storage/settings-codec';
import {decodeSyncOp} from '../../src/storage/sync-codec';
import {decodeSyncedWorkspace, type SyncedWorkspace} from '../../src/storage/workspace-codec';
import {Store} from '../../server/store';
import {createServer} from '../../server/index';
import {categoryTone, CATEGORY_TONES} from '../../src/ui/pages.ts';
import {storageFixture} from './storage-fixture';
import {bindWorkspaces, getWorkspace, migrateLegacyStickerLabels, putStickerLabels, putWorkspace} from '../../src/storage/workspaces';

afterEach(() => { D.setActivePalette('classic'); });

const HEX = /^#[0-9a-f]{6}$/i;

test('six presets ship, each with six distinct hex face colours', () => {
  expect([...D.PALETTE_IDS]).toEqual(['classic', 'furl', 'pastel', 'high-contrast', 'japanese', 'retro']);
  expect(D.PALETTE_IDS.map(id => D.PALETTES[id].label)).toEqual(['classic', 'furl', 'pastel', 'high contrast', 'japanese', 'retro']);
  for (const id of D.PALETTE_IDS) {
    const faces = D.STICKER_FACES.map(f => D.PALETTES[id].faces[f]);
    faces.forEach(c => expect(c).toMatch(HEX));
    expect(new Set(faces).size).toBe(6);
  }
  const signatures = D.PALETTE_IDS.map(id => JSON.stringify(D.PALETTES[id].faces));
  expect(new Set(signatures).size).toBe(6);
});

test('classic is the current default and japanese rearranges its colours', () => {
  const classic = D.PALETTES.classic.faces;
  expect(classic).toEqual({U: '#F2C200', D: '#F4F4F4', F: '#2457D6', B: '#1E9E4A', R: '#D8342C', L: '#F08A00'});
  for (const face of D.STICKER_FACES) expect(classic[face].toLowerCase()).toBe(D.hexColor(D.CUBE_3X3X3.defaultStickerColors[face]!));
  const japanese = D.PALETTES.japanese.faces;
  expect(japanese).toEqual({U: classic.D, D: classic.F, F: classic.R, B: classic.L, R: classic.B, L: classic.U});
});

test('a workspace override beats the active preset, which beats the puzzle colour', () => {
  expect(D.resolveStickerColor('U', '#000001', undefined)).toBe('#000001'); // classic keeps each puzzle's own defaults
  for (const id of D.PALETTE_IDS.filter(id => id !== 'classic')) {
    D.setActivePalette(id);
    for (const face of D.STICKER_FACES) {
      expect(D.resolveStickerColor(face, '#000001')).toBe(D.PALETTES[id].faces[face]);
      expect(D.resolveStickerColor(face, '#000001', {[face]: '#abcdef'})).toBe('#abcdef');
    }
    expect(D.resolveStickerColor('U', '#000001', {F: '#abcdef'})).toBe(D.PALETTES[id].faces.U);
    expect(D.resolveStickerColor('X', '#000001')).toBe('#000001');
  }
});

test('switching presets notifies listeners once; unknown ids fall back to classic', () => {
  const seen: string[] = [];
  const stop = D.onPaletteChanged(id => seen.push(id));
  expect(D.setActivePalette('pastel')).toBe(true);
  expect(D.setActivePalette('pastel')).toBe(false);
  expect(D.setActivePalette('neon-from-a-newer-build')).toBe(true);
  expect(D.activePalette().id).toBe('classic');
  stop();
  D.setActivePalette('retro');
  expect(seen).toEqual(['pastel', 'classic']);
});

test('preset face and banner hex values match the approved palette', () => {
  const traditional = ['#1b2a5c', '#2457d6', '#1e9e4a', '#f08a00', '#e0701a', '#b35400', '#c22e27'];
  const expected = {
    classic: ['#F2C200 #F4F4F4 #2457D6 #1E9E4A #D8342C #F08A00', traditional],
    japanese: ['#F4F4F4 #2457D6 #D8342C #F08A00 #1E9E4A #F2C200', traditional],
    furl: ['#E9B143 #F9F4EE #81A7D4 #609A63 #B64545 #E7894E', '#3F5D82 #5479A2 #4B7D4E #B3602D #B3602D #9E5428 #963535'.split(' ')],
    pastel: ['#FFE652 #FFFFFF #4BA3E3 #4CD080 #FF5E99 #FF9642', '#2F6FA3 #337BB5 #27874E #BC5A0F #BC5A0F #AD5515 #C4356B'.split(' ')],
    retro: ['#E6B800 #F5F5F0 #003B8E #007A3D #A6121F #D35400', '#00265E #003B8E #007A3D #B34700 #B34700 #993D00 #A6121F'.split(' ')],
    'high-contrast': ['#FFEE00 #FFFFFF #0055FF #00D632 #D90429 #FF6A00', '#002E99 #0047D6 #008A20 #C75000 #C75000 #AD4600 #B80322'.split(' ')],
  } as const;
  const faces = ['U', 'D', 'F', 'B', 'R', 'L'] as const;
  for (const id of D.PALETTE_IDS) {
    const palette = D.PALETTES[id];
    expect(faces.map(face => palette.faces[face]).join(' ')).toBe(expected[id][0]);
    expect(D.BANNER_TONES.map(tone => palette.banners[tone])).toEqual([...expected[id][1]]);
    expect(palette.bannerText).toBe('#ffffff');
  }
});

test('banner text stays readable on every banner tone', () => {
  for (const id of D.PALETTE_IDS) {
    const p = D.PALETTES[id];
    // classic and japanese keep the approved banner colours; every new preset reaches WCAG AA for 12px bold text
    const floor = id === 'classic' || id === 'japanese' ? 2.4 : 4.5;
    for (const tone of D.BANNER_TONES) expect(D.contrastRatio(p.bannerText, p.banners[tone])).toBeGreaterThanOrEqual(floor);
  }
});

test('palette css carries the strip hues and banner tones', () => {
  const css = D.paletteCss(D.PALETTES.furl);
  expect(Object.keys(css).sort()).toEqual([
    '--banner-blue', '--banner-burnt', '--banner-green', '--banner-navy', '--banner-orange', '--banner-red', '--banner-scratch', '--banner-text',
    '--palette-blue', '--palette-green', '--palette-orange', '--palette-red', '--palette-white', '--palette-yellow',
  ]);
  expect(css['--palette-yellow']).toBe(D.PALETTES.furl.faces.U);
  expect(D.paletteCss(D.PALETTES.japanese)['--palette-yellow']).toBe(D.PALETTES.classic.faces.U);
});

test('collection categories cycle through distinct banner tones', () => {
  expect(new Set(CATEGORY_TONES).size).toBe(CATEGORY_TONES.length);
  for (let i = 0; i < 12; i++) expect(categoryTone(i)).not.toBe(categoryTone(i + 1));
  expect(categoryTone(0)).toBe('green'); // a single category keeps the familiar green
});

test('settings codec accepts shipped presets and keeps newer ones readable', () => {
  expect(decodeAppSettings({id: SETTINGS_ID, palette: 'pastel'})).toEqual({id: SETTINGS_ID, palette: 'pastel'});
  assert.throws(() => decodeAppSettings({id: SETTINGS_ID, palette: 'neon'}), /invalid palette/);
  expect(decodeAppSettings({id: SETTINGS_ID, palette: 'neon'}, false).palette).toBe('neon');
  assert.throws(() => decodeAppSettings({id: crypto.randomUUID(), palette: 'furl'}), /invalid settings id/);
  assert.throws(() => decodeAppSettings({id: SETTINGS_ID, palette: 'furl', extra: 1}), /invalid fields/);
  assert.throws(() => decodeSyncOp({table: 'settings', id: crypto.randomUUID(), rowId: SETTINGS_ID, kind: 'put', fields: {id: SETTINGS_ID, palette: 'NEON!'}}));
});

const workspace = (labels?: Record<string, string>): SyncedWorkspace => {
  const id = crypto.randomUUID();
  return {id, puzzleId: '3x3x3', name: 'w', background: '#e7f0fb', defaultView: 'iso-ufr', primitives: [], libraryKey: `3x3x3:${id}`,
    ...(labels && {stickerLabels: labels})};
};

test('workspace sticker labels decode sorted, drop empties and reject bad input', () => {
  const w = workspace({'b/R': 'β', 'a/U': 'α', 'c/L': ''});
  expect(Object.entries(decodeSyncedWorkspace(w).stickerLabels!)).toEqual([['a/U', 'α'], ['b/R', 'β']]);
  expect('stickerLabels' in decodeSyncedWorkspace(workspace({'a/U': ''}))).toBe(false);
  expect('stickerLabels' in decodeSyncedWorkspace(workspace())).toBe(false);
  expect(decodeSyncedWorkspace(workspace({'a/U': 'x'.repeat(256)})).stickerLabels!['a/U']!.length).toBe(256);
  assert.throws(() => decodeSyncedWorkspace(workspace({'a/U': 'x'.repeat(257)})), /invalid sticker label/);
  for (const id of ['', 'no-slash', 'a/b/c', 'a b/U', 'a/toolong'])
    assert.throws(() => decodeSyncedWorkspace(workspace({[id]: 'x'})), /invalid sticker label/, id);
  assert.throws(() => decodeSyncedWorkspace({...workspace(), stickerLabels: {'a/U': 3}}), /invalid sticker label/);
  assert.throws(() => decodeSyncedWorkspace({...workspace(), stickerLabels: []}), /invalid object/);
  const many = Object.fromEntries(Array.from({length: 513}, (_, i) => [`p${i}/U`, 'x']));
  assert.throws(() => decodeSyncedWorkspace(workspace(many)), /too many sticker labels/);
});

test('the server stores one last-writer-wins settings row and old databases gain the table', () => {
  const store = new Store(':memory:');
  try {
    const put = (palette: string) => ({table: 'settings', id: crypto.randomUUID(), rowId: SETTINGS_ID, kind: 'put', fields: {id: SETTINGS_ID, palette}});
    let r = store.sync({since: 0, ops: [put('furl'), put('pastel'), put('neon')]});
    expect(r.rejected.map(x => x.reason)).toEqual(['invalid palette']);
    expect(r.changes).toEqual([{table: 'settings', id: SETTINGS_ID, rev: 2, deleted: false, settings: {id: SETTINGS_ID, palette: 'pastel'}}]);
    r = store.sync({since: r.rev, epoch: r.epoch, ops: [{table: 'settings', id: crypto.randomUUID(), rowId: crypto.randomUUID(), kind: 'put', fields: {id: SETTINGS_ID, palette: 'retro'}}]});
    expect(r.rejected[0]?.reason).toBe('mismatched settings id');
    expect(store.list('settings').length).toBe(1);
  } finally { store.close(); }
});

test('two devices share the palette preset and sticker labels through /api/sync', async () => {
  const fixture = storageFixture();
  const server = createServer('dist', {dbPath: ':memory:'});
  const a = await new StorageClient('palette-a', server.url.origin, false).open();
  const b = await new StorageClient('palette-b', server.url.origin, false).open();
  try {
    expect(a.settingsSnapshot).toBeNull();
    let changes = 0;
    b.onSettingsChanged = () => { changes++; };
    await a.saveSettings({id: SETTINGS_ID, palette: 'japanese'});
    expect(a.settingsSnapshot?.palette).toBe('japanese');
    expect(await a.saveSettings({id: SETTINGS_ID, palette: 'japanese'})).toBe(false); // no duplicate op for an unchanged choice
    const w = workspace({'UFR/U': 'α'});
    await a.writeWorkspace(w.id, w);
    expect((await a.sync()).synced).toBe(true);
    expect((await b.sync()).synced).toBe(true);
    expect(b.settingsSnapshot?.palette).toBe('japanese');
    expect(changes).toBe(1);
    expect(b.workspaceSnapshot.find(x => x.id === w.id)?.stickerLabels).toEqual({'UFR/U': 'α'});

    await b.saveSettings({id: SETTINGS_ID, palette: 'retro'});
    await b.writeWorkspace(w.id, {...w, stickerLabels: {'UFR/U': 'β', 'DBL/D': 'γ'}});
    await b.sync();
    await a.sync();
    expect(a.settingsSnapshot?.palette).toBe('retro');
    expect(a.workspaceSnapshot.find(x => x.id === w.id)?.stickerLabels).toEqual({'DBL/D': 'γ', 'UFR/U': 'β'});
  } finally {
    a.close();
    b.close();
    await server.stop(true);
    fixture.restore();
  }
});

test('sticker label maps reject prototype keys instead of dropping or applying them', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    const raw = JSON.parse(`{"id":"${crypto.randomUUID()}","puzzleId":"3x3x3","name":"w","background":"#e7f0fb","defaultView":"iso-ufr","primitives":[],"libraryKey":"3x3x3","stickerLabels":{"${key}":"x","a/U":"α"}}`);
    raw.libraryKey = `3x3x3:${raw.id}`;
    assert.throws(() => decodeSyncedWorkspace(raw), /invalid sticker label/, key);
  }
  const polluted = JSON.parse('{"__proto__": {"polluted": "yes"}}');
  assert.throws(() => decodeSyncedWorkspace({...workspace(), stickerLabels: polluted}));
  expect(({} as Record<string, unknown>).polluted).toBeUndefined();
});

test('settings saves keep the latest labels; label writes touch only labels; fill never overwrites', async () => {
  const fixture = storageFixture();
  const client = await new StorageClient('labels-merge', '', false).open();
  try {
    bindWorkspaces(client);
    const w = workspace();
    await client.writeWorkspace(w.id, w);
    const stale = getWorkspace(w.id)!; // a settings page opened before the label edit
    await putStickerLabels(w.id, {'a/U': 'α'});
    await putWorkspace({...stale, name: 'renamed'});
    expect(client.workspaceSnapshot[0]).toMatchObject({name: 'renamed', stickerLabels: {'a/U': 'α'}});
    await putStickerLabels(w.id, {'a/U': 'β'}, true);
    expect(client.workspaceSnapshot[0]?.stickerLabels).toEqual({'a/U': 'α'});
    await putStickerLabels(w.id, undefined);
    expect(client.workspaceSnapshot[0]).toEqual({...w, name: 'renamed'});
  } finally {
    client.close();
    fixture.restore();
  }
});

test('legacy labels migrate only after sync, never over a server label, and leave once confirmed', async () => {
  const fixture = storageFixture();
  const server = createServer('dist', {dbPath: ':memory:'});
  const remote = workspace({'a/U': 'remote'}), bare = workspace();
  const store = new Map<string, string>([
    [`furl:sticker-labels:${remote.id}`, JSON.stringify({'a/U': 'stale'})],
    [`furl:sticker-labels:${bare.id}`, JSON.stringify({'b/R': 'legacy'})],
  ]);
  const local = {getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => void store.delete(k)};
  const seed = await new StorageClient('labels-seed', server.url.origin, false).open();
  const client = await new StorageClient('labels-device', server.url.origin, false).open();
  try {
    await seed.writeWorkspace(remote.id, remote);
    await seed.writeWorkspace(bare.id, bare);
    await seed.sync();
    bindWorkspaces(client);
    await client.sync();
    await migrateLegacyStickerLabels(client, local);
    expect(client.workspaceSnapshot.find(x => x.id === remote.id)?.stickerLabels).toEqual({'a/U': 'remote'});
    expect(store.has(`furl:sticker-labels:${remote.id}`)).toBe(false); // the confirmed server label wins
    expect(client.workspaceSnapshot.find(x => x.id === bare.id)?.stickerLabels).toEqual({'b/R': 'legacy'});
    expect(store.has(`furl:sticker-labels:${bare.id}`)).toBe(true); // kept until the server confirms the write
    await client.sync();
    await migrateLegacyStickerLabels(client, local);
    expect(store.size).toBe(0);
    await seed.sync();
    expect(seed.workspaceSnapshot.find(x => x.id === bare.id)?.stickerLabels).toEqual({'b/R': 'legacy'});
  } finally {
    seed.close();
    client.close();
    await server.stop(true);
    fixture.restore();
  }
});
