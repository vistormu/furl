import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as D from '../../src/domain/index.ts';
import {parseRoute} from '../../src/ui/app.ts';
import {hexToHsv, hsvToHex, isHex, PRESET_BACKGROUNDS} from '../../src/ui/colors.ts';
import {ensureLegacyWorkspaces} from '../../src/storage/legacy.ts';
import {workspaceLibraryKey, createWorkspace, deleteWorkspace, getWorkspace, loadWorkspaces, putWorkspace, resetWorkspaceMemory, setTabState, syncWorkspaces, WORKSPACES_KEY} from '../../src/storage/workspaces.ts';
import {decodeEntry, decodeOperation, decodeSnapshot} from '../../src/storage/codec.ts';
import {validate} from '../../src/storage/domain.ts';
import {Store} from '../../server/store.ts';
import {createServer} from '../../server/index.ts';

const compile = (text: string, catalog: D.PrimitiveCatalog) => D.compileLibrary([D.composerSource('a', text)], 'a', {catalog});
const cube = D.CUBE_3X3X3;

describe('puzzle registry', () => {
  test('the 3×3×3 is one registered puzzle with agreed defaults', () => {
    expect(D.getPuzzle('3x3x3')).toBe(cube);
    expect(D.getPuzzle('nope')).toBeUndefined();
    expect(cube.name).toBe('3×3×3');
    expect(cube.defaultBackground).toBe('#e7f0fb');
    expect(D.getView(cube, cube.defaultView).label).toBe('isometric (UFR)');
    const move = (id: string) => D.legalMove(cube, id)?.description;
    expect(move('U')).toBe('top face, 90°');
    expect(move('R')).toBe('right face, 90°');
    expect(move('F')).toBe('front face, 90°');
    expect(move('Rw')).toBe('right 2 layers, 90°');
    expect(move('M')).toBe('middle slice, 90°');
    expect(move('x')).toBe('whole puzzle, X 90°');
    expect(move('Uw2')).toBe('top 2 layers, 180°');
  });
  test('default primitives resolve to the frozen 3×3×3 catalog', () => {
    expect(D.buildCatalog(cube, cube.defaultPrimitives)).toEqual({...D.CUBE_3X3_CATALOG});
  });
  test('every default primitive and view is legal', () => {
    for (const p of cube.defaultPrimitives) expect(D.legalMove(cube, p.move)).toBeDefined();
    expect(cube.views.some(v => v.id === cube.defaultView)).toBe(true);
    expect(D.getView(cube, 'missing').id).toBe(cube.defaultView);
  });
  test('custom primitives compile and half turns expand to doubled real moves', () => {
    const primitives = [...cube.defaultPrimitives, {symbol: 'top', move: 'U'}, {symbol: 'flip', move: 'Uw2'}];
    const catalog = D.buildCatalog(cube, primitives);
    const result = compile("top flip' R", catalog);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.moves.map(m => D.formatWorkspaceMove(primitives, m)).join(' ')).toBe("top flip' R");
    expect(D.formatMoves(D.resolveWorkspaceMoves(cube, primitives, 'iso-ufr', result.moves))).toBe("U Uw2' R");
    const flip = compile('flip', catalog);
    expect(flip.ok).toBe(true);
    const solved = D.applyMoves(D.SOLVED_3X3, D.resolveWorkspaceMoves(cube, primitives, 'iso-ufr', (flip as any).moves));
    expect(D.statesEqual(solved, D.applyMoves(D.SOLVED_3X3, [{family: D.CUBE_3X3_FAMILIES.indexOf('Uw'), amount: 2, reversed: false}]))).toBe(true);
  });
  test('a primitive that was removed is no longer notation, and highlighting follows the catalog', () => {
    const without = D.buildCatalog(cube, cube.defaultPrimitives.filter(p => p.symbol !== 'D'));
    expect(compile('D', without).ok).toBe(false);
    expect(D.tokenizeForHighlight('D R', without).map(t => t.kind)).toEqual(['unknown-move', 'move']);
    const renamed = D.buildCatalog(cube, [{symbol: 'top', move: 'U'}]);
    expect(D.tokenizeForHighlight('top', renamed).map(t => t.kind)).toEqual(['move']);
  });
  test('symbols are letters only and duplicates are ignored', () => {
    expect(D.isPrimitiveSymbol('u')).toBe(true);
    expect(D.isPrimitiveSymbol('u2')).toBe(false);
    expect(D.isPrimitiveSymbol('')).toBe(false);
    expect(D.buildCatalog(cube, [{symbol: 'a', move: 'U'}, {symbol: 'a', move: 'R'}])).toEqual({a: D.CUBE_3X3_FAMILIES.indexOf('U')});
  });
});

const fam = (name: string) => D.CUBE_3X3_FAMILIES.indexOf(name as never);
const mv = (name: string, amount = 1, reversed = false): D.Move => ({family: fam(name), amount, reversed});
const name = (m: D.Move) => D.formatMove(m);

describe('moves are relative to the default view', () => {
  const VIEWS = cube.views.map(v => v.id);
  test('the agreed views map F, R, U to the stated world faces', () => {
    const map = (view: string, face: string) => name(cube.mapMoveForView(view, mv(face)));
    for (const view of ['iso-ufr', 'front', 'iso-dfr']) for (const f of D.CUBE_3X3_FAMILIES) expect(map(view, f)).toBe(f);
    for (const view of ['iso-ubr', 'right', 'iso-dbr']) expect(['U', 'F', 'R', 'B', 'L', 'D'].map(f => map(view, f))).toEqual(['U', 'R', 'B', 'L', 'F', 'D']);
    for (const view of ['iso-ubl', 'back', 'iso-dbl']) expect(['U', 'F', 'R', 'B', 'L', 'D'].map(f => map(view, f))).toEqual(['U', 'B', 'L', 'F', 'R', 'D']);
    for (const view of ['iso-ufl', 'left', 'iso-dfl']) expect(['U', 'F', 'R', 'B', 'L', 'D'].map(f => map(view, f))).toEqual(['U', 'L', 'F', 'R', 'B', 'D']);
    expect(['U', 'F', 'R', 'B', 'L', 'D'].map(f => map('top', f))).toEqual(['B', 'U', 'R', 'D', 'L', 'F']);
    expect(['U', 'F', 'R', 'B', 'L', 'D'].map(f => map('bottom', f))).toEqual(['F', 'D', 'R', 'U', 'L', 'B']);
  });
  test('slices and rotations follow their reference face, with the direction conjugated', () => {
    const map = (view: string, f: string, reversed = false) => name(cube.mapMoveForView(view, mv(f, 1, reversed)));
    expect(map('right', 'M')).toBe('S'); // M follows L, which is the world F face
    expect(map('right', 'S')).toBe("M'"); // S follows F, which is the world R face: M turns like L, the opposite sense
    expect(map('right', 'x')).toBe("z'"); // x follows R, which is world B: opposite to z
    expect(map('back', 'x')).toBe("x'");
    expect(map('back', 'y')).toBe('y');
    expect(map('top', 'z')).toBe('y');
    expect(map('right', 'Rw')).toBe('Bw');
    expect(map('right', 'F', true)).toBe("R'");
    expect(cube.mapMoveForView('right', {family: cube.familyCount + fam('F'), amount: 1, reversed: false})).toEqual({family: cube.familyCount + fam('R'), amount: 1, reversed: false}); // virtual half turns stay virtual
  });
  test('every view conjugation is a bijection and unmap inverts map', () => {
    for (const view of VIEWS) {
      const seen = new Set<string>();
      for (const f of D.CUBE_3X3_FAMILIES) for (const reversed of [false, true]) {
        const physical = cube.mapMoveForView(view, mv(f, 2, reversed));
        seen.add(`${physical.family}${physical.reversed}`);
        expect(cube.unmapMoveForView(view, physical)).toEqual(mv(f, 2, reversed));
      }
      expect(seen.size).toBe(36);
    }
  });
  test('turning a view-relative face equals the same turn of the rotated cube', () => {
    // in the right view F is the world R face, and R is the world B face
    const solved = D.SOLVED_3X3;
    const prims = cube.defaultPrimitives;
    const run = (view: string, text: string) => {
      const result = compile(text, D.buildCatalog(cube, prims));
      if (!result.ok) throw new Error(text);
      return D.applyMoves(solved, D.resolveWorkspaceMoves(cube, prims, view, result.moves));
    };
    expect(D.statesEqual(run('right', 'F'), D.applyMoves(solved, [mv('R')]))).toBe(true);
    expect(D.statesEqual(run('iso-ubr', 'R'), D.applyMoves(solved, [mv('B')]))).toBe(true);
    expect(D.statesEqual(run('iso-ufr', 'R'), D.applyMoves(solved, [mv('R')]))).toBe(true);
    expect(D.statesEqual(run('right', 'F'), D.applyMoves(solved, [mv('F')]))).toBe(false);
  });
});

describe('workspace-owned primitives', () => {
  const withR2 = [...cube.defaultPrimitives, {symbol: 'r', move: 'R2'}];
  test('the catalog indexes the workspace table, and a defined lowercase symbol beats the wide alias', () => {
    const catalog = D.buildCatalog(cube, withR2);
    expect(catalog['r']).toBe(withR2.length - 1);
    expect(catalog['R']).toBe(fam('R'));
    expect(catalog['u']).toBe(fam('Uw')); // free lowercase aliases still map to the wide turn
    expect(D.buildCatalog(cube, cube.defaultPrimitives)['r']).toBe(fam('Rw'));
    expect(D.buildCatalog(cube, cube.defaultPrimitives.filter(p => p.symbol !== 'Rw'))['r']).toBeUndefined();
  });
  test('r = R2 is highlighted, shown as r and turns the right face half a turn', () => {
    const catalog = D.buildCatalog(cube, withR2);
    expect(D.tokenizeForHighlight("r r'", catalog).map(t => t.kind)).toEqual(['move', 'move', 'inverse']);
    const result = compile("r r2 r'", catalog);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.moves.map(m => D.formatWorkspaceMove(withR2, m))).toEqual(['r', 'r2', "r'"]);
    const physical = D.resolveWorkspaceMoves(cube, withR2, 'iso-ufr', [result.moves[0]!]);
    expect(D.statesEqual(D.applyMoves(D.SOLVED_3X3, physical), D.applyMoves(D.SOLVED_3X3, [mv('R', 2)]))).toBe(true);
    // relative to the right view, `r` half-turns the world B face
    const viewed = D.resolveWorkspaceMoves(cube, withR2, 'right', [result.moves[0]!]);
    expect(D.statesEqual(D.applyMoves(D.SOLVED_3X3, viewed), D.applyMoves(D.SOLVED_3X3, [mv('B', 2)]))).toBe(true);
  });
  test('a removed primitive is rejected as unknown', () => {
    const noF = D.buildCatalog(cube, withR2.filter(p => p.symbol !== 'F'));
    expect(compile('F', noF).ok).toBe(false);
    expect(compile('r', noF).ok).toBe(true);
  });
  test('simplified moves are named back in the workspace primitives', () => {
    const label = (view: string, ...moves: D.Move[]) => moves.map(m => D.formatPhysicalMove(cube, withR2, view, m));
    expect(label('iso-ufr', mv('R'), mv('R', 3), mv('U', 2), mv('Rw', 2, true))).toEqual(['R', 'R3', 'U2', "Rw2'"]);
    expect(label('iso-ufr', mv('R', 2))).toEqual(['R2']); // R is a primitive, so it names the turn
    const onlyHalf = [{symbol: 'r', move: 'R2'}];
    expect(D.formatPhysicalMove(cube, onlyHalf, 'iso-ufr', mv('R', 2))).toBe('r');
    expect(D.formatPhysicalMove(cube, onlyHalf, 'iso-ufr', mv('R', 1, true))).toBe("R'"); // no primitive: canonical label
    expect(D.formatPhysicalMove(cube, withR2, 'right', mv('B'))).toBe('R'); // physical B is the right view's R
  });
});

describe('per-workspace library keys', () => {
  const entry = (puzzle: string) => ({version: 1, id: crypto.randomUUID(), puzzle, notation: 1, name: null, expression: 'R', bindings: []});
  test('an entry may name a puzzle or a puzzle:workspace key', () => {
    const key = `3x3x3:${crypto.randomUUID()}`;
    expect(decodeEntry(entry('3x3x3')).puzzle).toBe('3x3x3');
    expect(decodeEntry(entry(key)).puzzle).toBe(key);
    for (const bad of ['10x10x10', '3x3x3:', '3x3x3:nope', `${key}:x`, `nope:${crypto.randomUUID()}`, 3]) expect(() => decodeEntry(entry(bad as string))).toThrow();
  });
  test('operations and snapshots carry the same keys', () => {
    const key = `3x3x3:${crypto.randomUUID()}`, id = crypto.randomUUID();
    const operation = {version: 1, id: crypto.randomUUID(), deviceId: crypto.randomUUID(), kind: 'delete', entryId: id, puzzle: key};
    expect(decodeOperation(operation)).toEqual(operation as any);
    expect(() => decodeOperation({...operation, puzzle: 'nope'})).toThrow();
    const e = {...entry(key), id};
    const record = {id, puzzle: key, revision: 1, operationId: crypto.randomUUID(), deviceId: crypto.randomUUID(), deleted: false, entry: e};
    expect(decodeSnapshot({version: 1, revision: 1, records: [record]}).records[0]!.puzzle).toBe(key);
    expect(() => decodeSnapshot({version: 1, revision: 1, records: [{...record, puzzle: 'nope'}]})).toThrow();
  });
  test('a saved reference cannot cross workspace libraries', () => {
    const a = `3x3x3:${crypto.randomUUID()}`, b = `3x3x3:${crypto.randomUUID()}`;
    const target = {...entry(a), name: 'target'};
    const caller = {...entry(b), expression: '$t', bindings: [{kind: 'saved', name: 't', targetId: target.id}]};
    expect(validate([target as any, caller as any]).valid).toBe(false);
    expect(validate([target as any, {...caller, puzzle: a} as any]).valid).toBe(true);
  });
});

describe('colours', () => {
  test('hex and hsv round-trip', () => {
    for (const hex of [...PRESET_BACKGROUNDS, '#ff0000', '#00ff7f', '#123456']) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    expect(hsvToHex({h: 120, s: 1, v: 1})).toBe('#00ff00');
    expect(hsvToHex({h: 360, s: 1, v: 1})).toBe('#ff0000');
    expect(isHex('#e7f0fb')).toBe(true);
    expect(isHex('e7f0fb')).toBe(false);
  });
});

describe('routes', () => {
  test('client-side paths map to pages', () => {
    expect(parseRoute('/')).toEqual({name: 'home'});
    expect(parseRoute('/puzzles')).toEqual({name: 'puzzles'});
    expect(parseRoute('/agents')).toEqual({name: 'agents'});
    expect(parseRoute('/puzzles/3x3x3/setup')).toEqual({name: 'setup', puzzleId: '3x3x3'});
    expect(parseRoute('/collection/')).toEqual({name: 'collection'});
    expect(parseRoute('/workspace/abc')).toEqual({name: 'workspace', id: 'abc'});
    expect(parseRoute('/workspace/abc/settings')).toEqual({name: 'settings', id: 'abc'});
    expect(parseRoute('/workspace')).toEqual({name: 'missing'});
    expect(parseRoute('/nope')).toEqual({name: 'missing'});
  });
});

describe('workspace storage', () => {
  const memory = new Map<string, string>();
  beforeEach(() => {
    memory.clear();
    resetWorkspaceMemory();
    (globalThis as any).localStorage = {getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k), clear: () => memory.clear()};
  });
  afterEach(() => { delete (globalThis as any).localStorage; });
  const input = (name: string) => ({puzzleId: '3x3x3', name, background: '#def0e4', defaultView: 'front', primitives: [{symbol: 'top', move: 'U'}]});

  test('several named workspaces per puzzle round-trip', () => {
    const a = createWorkspace(input('commutators')), b = createWorkspace(input('blindfolded'));
    expect(loadWorkspaces().map(w => w.name)).toEqual(['commutators', 'blindfolded']);
    expect(a.id).not.toBe(b.id);
    expect(getWorkspace(b.id)).toMatchObject({puzzleId: '3x3x3', background: '#def0e4', defaultView: 'front', primitives: [{symbol: 'top', move: 'U'}]});
    putWorkspace({...a, name: 'renamed'});
    expect(getWorkspace(a.id)!.name).toBe('renamed');
    setTabState(a.id, {tabs: [], active: ''});
    expect(getWorkspace(a.id)!.tabState).toEqual({tabs: [], active: ''});
    expect(getWorkspace(b.id)!.tabState).toBeUndefined();
  });
  test('v0.1.0 bare-key sequences and drafts move into one migrated workspace; new workspaces stay isolated', async () => {
    const entry = (puzzle: string) => ({version: 1, id: crypto.randomUUID(), puzzle, notation: 1, name: 'n', expression: 'R', bindings: []});
    const state = (over: object) => ({version: 1, deviceId: crypto.randomUUID(), revision: 0, records: [], outbox: [], draft: null, activeId: null, ...over});
    const record = (e: any) => ({id: e.id, puzzle: e.puzzle, revision: 1, operationId: crypto.randomUUID(), deviceId: crypto.randomUUID(), deleted: false, entry: e});
    const storage = (s: object) => ({read: async () => state(s)}) as any;
    // nothing legacy: nothing created
    expect(await ensureLegacyWorkspaces(storage({}))).toEqual([]);
    expect(await ensureLegacyWorkspaces(storage({records: [record(entry(`3x3x3:${crypto.randomUUID()}`))]}))).toEqual([]);
    expect(loadWorkspaces()).toEqual([]);
    // a bare saved entry, with the v0.1.0 tab list, creates the workspace once
    memory.set('furl.tabs.v1', JSON.stringify({tabs: [], active: '', libraryOpen: true}));
    const [id] = await ensureLegacyWorkspaces(storage({records: [record(entry('3x3x3'))]}));
    expect(await ensureLegacyWorkspaces(storage({records: [record(entry('3x3x3'))]}))).toEqual([]);
    const migrated = getWorkspace(id!)!;
    expect(migrated).toMatchObject({puzzleId: '3x3x3', name: '3×3×3', libraryKey: '3x3x3', tabState: {libraryOpen: true}});
    expect(workspaceLibraryKey(migrated)).toBe('3x3x3');
    expect(migrated.primitives).toEqual([...cube.defaultPrimitives]);
    // a second workspace gets its own key
    const second = createWorkspace(input('second'));
    expect(workspaceLibraryKey(second)).toBe(`3x3x3:${second.id}`);
    expect(workspaceLibraryKey(second)).not.toBe(workspaceLibraryKey(migrated));
    // a bare draft or unsent save alone also counts
    resetWorkspaceMemory(); memory.clear();
    expect(await ensureLegacyWorkspaces(storage({draft: {version: 1, entry: entry('3x3x3')}}))).toHaveLength(1);
    memory.clear(); resetWorkspaceMemory();
    expect(await ensureLegacyWorkspaces(storage({outbox: [{status: 'pending', operation: {kind: 'put', entry: entry('3x3x3')}}]}))).toHaveLength(1);
  });
  test('delete returns what undo needs to restore the same slot', () => {
    const [a, b, c] = ['a', 'b', 'c'].map(n => createWorkspace(input(n))) as [any, any, any];
    const removed = deleteWorkspace(b.id)!;
    expect(loadWorkspaces().map(w => w.id)).toEqual([a.id, c.id]);
    putWorkspace(removed.workspace, removed.index);
    expect(loadWorkspaces().map(w => w.id)).toEqual([a.id, b.id, c.id]);
    expect(deleteWorkspace('missing')).toBeUndefined();
  });
  test('a stored envelope from another version is refused and never overwritten', () => {
    const future = JSON.stringify({version: 2, workspaces: [{anything: true}]});
    memory.set(WORKSPACES_KEY, future);
    expect(() => loadWorkspaces()).toThrow('unsupported workspace version');
    expect(() => createWorkspace(input('x'))).toThrow('unsupported workspace version');
    expect(() => setTabState('x', {})).toThrow('unsupported workspace version');
    expect(memory.get(WORKSPACES_KEY)).toBe(future);
  });
  test('when localStorage fails, workspaces live in memory for the session', () => {
    const store = (globalThis as any).localStorage;
    store.setItem = () => { throw new Error('quota'); };
    const a = createWorkspace(input('a'));
    expect(loadWorkspaces().map(w => w.name)).toEqual(['a']);
    putWorkspace({...a, name: 'b'});
    setTabState(a.id, {tabs: []});
    expect(getWorkspace(a.id)).toMatchObject({name: 'b', tabState: {tabs: []}});
    expect(deleteWorkspace(a.id)!.workspace.name).toBe('b');
    expect(loadWorkspaces()).toEqual([]);
    (globalThis as any).localStorage = {getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }};
    resetWorkspaceMemory();
    const c = createWorkspace(input('c'));
    expect(getWorkspace(c.id)!.name).toBe('c');
  });
  test('corrupt or foreign records are dropped and the sequence sync keys are untouched', () => {
    memory.set(WORKSPACES_KEY, '{nope');
    expect(loadWorkspaces()).toEqual([]);
    memory.set(WORKSPACES_KEY, JSON.stringify({version: 1, workspaces: [{id: 'x', puzzleId: 'unknown', name: 'n', background: '#ffffff', defaultView: 'v', primitives: []}, {id: 'y', puzzleId: '3x3x3', name: 'n', background: 'red', defaultView: 'v', primitives: []}]}));
    expect(loadWorkspaces()).toEqual([]);
    createWorkspace(input('ok'));
    expect([...memory.keys()]).toEqual([WORKSPACES_KEY]);
  });
  test('two devices with different puzzles sync workspaces without losing local tabState or duplicating legacy workspaces', async () => {
    const dist = await mkdtemp(join(tmpdir(), 'furl-ws-two-dev-'));
    const server = createServer(dist);
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const devA = new Map<string, string>();
      const devB = new Map<string, string>();
      const use = (store: Map<string, string>) => {
        resetWorkspaceMemory();
        (globalThis as any).localStorage = {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
          clear: () => store.clear(),
        };
      };

      // Device A (phone) already has a pre-sync legacy 3x3x3 workspace; Device B (desktop) has a pre-sync 3x3x2 workspace and a duplicate legacy 3x3x3
      const idA = crypto.randomUUID(), idB = crypto.randomUUID(), dupLegacy = crypto.randomUUID();
      devA.set(WORKSPACES_KEY, JSON.stringify({
        version: 1,
        workspaces: [{id: idA, puzzleId: '3x3x3', name: 'my 3x3x3', background: '#e7f0fb', defaultView: 'iso-ufr', primitives: [{symbol: 'R', move: 'R'}], libraryKey: '3x3x3', tabState: {tabs: ['phone-tab']}}],
      }));
      devB.set(WORKSPACES_KEY, JSON.stringify({
        version: 1,
        workspaces: [
          {id: dupLegacy, puzzleId: '3x3x3', name: '3×3×3', background: '#e7f0fb', defaultView: 'iso-ufr', primitives: [{symbol: 'R', move: 'R'}], libraryKey: '3x3x3', tabState: {tabs: ['desktop-legacy-tab']}},
          {id: idB, puzzleId: '3x3x2', name: 'my 3x3x2', background: '#f4efe2', defaultView: 'iso-ufr', primitives: [{symbol: 'U', move: 'U'}], libraryKey: `3x3x2:${idB}`, tabState: {tabs: ['domino-tab']}},
        ],
      }));

      // Phone syncs first, then desktop syncs, then phone syncs again
      use(devA);
      expect((await syncWorkspaces(base)).synced).toBe(true);
      use(devB);
      expect((await syncWorkspaces(base)).synced).toBe(true);
      const desktopList = loadWorkspaces();
      expect(desktopList.map(w => w.puzzleId)).toEqual(['3x3x3', '3x3x2']);
      // Desktop adopted phone's legacy 3x3x3 id instead of duplicating, and preserved its own tabState
      expect(desktopList[0]!.id).toBe(idA);
      expect(desktopList[0]!.tabState).toEqual({tabs: ['desktop-legacy-tab']});
      expect(desktopList[1]!.tabState).toEqual({tabs: ['domino-tab']});

      use(devA);
      expect((await syncWorkspaces(base)).synced).toBe(true);
      const phoneList = loadWorkspaces();
      expect(phoneList.map(w => w.puzzleId)).toEqual(['3x3x3', '3x3x2']);
      expect(phoneList[0]!.tabState).toEqual({tabs: ['phone-tab']});
      expect(phoneList[1]!.id).toBe(idB);
      expect(phoneList[1]!.tabState).toBeUndefined();
    } finally {
      await server.stop(true);
    }
  });
});

describe('server: visitors and client routes', () => {
  let dist: string;
  beforeEach(async () => {
    dist = await mkdtemp(join(tmpdir(), 'furl-dist-'));
    await mkdir(join(dist, 'assets'));
    await writeFile(join(dist, 'index.html'), '<html>shell</html>');
    await writeFile(join(dist, 'assets', 'a.js'), 'x');
  });

  test('the visitor counter is a SQLite row that survives restarts', async () => {
    const path = join(dist, 'v.sqlite');
    let store = new Store(path);
    expect(store.getVisitors()).toBe(0);
    expect(store.recordVisit()).toBe(1);
    expect(store.recordVisit()).toBe(2);
    store.close();
    store = new Store(path);
    expect(store.getVisitors()).toBe(2);
    store.close();
  });
  test('GET/POST /api/visitors count once per POST and reject cross-origin writes', async () => {
    const server = createServer(dist);
    try {
      const base = `http://127.0.0.1:${server.port}`;
      expect(await (await fetch(`${base}/api/visitors`)).json()).toEqual({count: 0});
      expect(await (await fetch(`${base}/api/visitors`, {method: 'POST'})).json()).toEqual({count: 1});
      expect(await (await fetch(`${base}/api/visitors`)).json()).toEqual({count: 1});
      expect((await fetch(`${base}/api/visitors`, {method: 'POST', headers: {origin: 'https://evil.example'}})).status).toBe(403);
      expect((await fetch(`${base}/api/visitors`, {method: 'DELETE'})).status).toBe(405);
      expect((await fetch(`${base}/api/unknown`)).status).toBe(404);
      expect((await fetch(`${base}/api/visitors`)).headers.get('cache-control')).toBe('no-store');
    } finally {
      await server.stop(true);
    }
  });
  test('client routes get the app shell; missing assets and sync/api paths stay 404', async () => {
    const server = createServer(dist);
    try {
      const base = `http://127.0.0.1:${server.port}`;
      for (const path of ['/', '/puzzles', '/puzzles/3x3x3/setup', '/collection', '/workspace/abc', '/workspace/abc/settings'])
        expect(await (await fetch(base + path)).text()).toBe('<html>shell</html>');
      expect((await fetch(`${base}/assets/a.js`)).status).toBe(200);
      expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404);
      expect((await fetch(`${base}/missing.png`)).status).toBe(404);
      expect((await fetch(`${base}/sync/nothing`)).status).toBe(404);
      expect((await fetch(`${base}/api/nothing`)).status).toBe(404);
    } finally {
      await server.stop(true);
    }
  });
});
