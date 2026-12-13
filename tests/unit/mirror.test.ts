import {describe, expect, test} from 'bun:test';
import '../../src/domain/builtin.ts';
import * as D from '../../src/domain/index.ts';
import {PrivateStore} from '../../src/mcp/store.ts';
import {BrowserObserver, type LiveView} from '../../src/agent/bridge.ts';
import {decodeReply} from '../../src/agent/wire.ts';
import type {LocalState, Workspace} from '../../src/storage/index.ts';

function compileAndResolve(puzzle: D.PuzzleDefinition, expression: string, options: {viewId?: string; inverse?: boolean; mirror?: string | null} = {}) {
  const catalog = D.defaultCatalog(puzzle);
  const compiled = D.compileSequence({id: 'test', expression}, [], {catalog});
  expect(compiled.ok).toBe(true);
  if (!compiled.ok) throw new Error('compile failed');
  const own = options.inverse ? D.invertMoves(compiled.moves) : compiled.moves;
  const viewId = options.viewId ?? puzzle.defaultView;
  const moves = D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, viewId, own, options.mirror);
  const labels = moves.map(m => D.formatPhysicalMove(puzzle, puzzle.defaultPrimitives, viewId, m));
  return {moves, labels};
}

function cycleSignature(analysis: D.PuzzleAnalysis): string[] {
  return analysis.cycles.map(c => `${c.orbit}:${c.cycle.length}`).sort();
}

describe('mirror planes across all registered puzzles', () => {
  test('every built-in puzzle exposes the three orthogonal mirror planes, bandaged presets the planes of their blocks', () => {
    expect(D.PUZZLES.length).toBeGreaterThanOrEqual(16);
    const bandaged = new Set(D.BANDAGED_3X3_CATALOG.map(p => p.definition.id));
    for (const puzzle of D.PUZZLES) {
      if (bandaged.has(puzzle.id)) continue;
      expect(puzzle.mirrorPlanes.map(p => p.id)).toEqual(['lr', 'ud', 'fb']);
    }
    expect(D.getPuzzle('pocket-cube')!.mirrorPlanes.map(p => p.id)).toEqual(['rf', 'uf', 'ur']);
  });

  test('every mirror plane is an involution on every legal move (including reversed and multi-turns)', () => {
    for (const puzzle of D.PUZZLES) {
      const realMoves = puzzle.legalMoves
        .filter(m => m.family < puzzle.familyCount)
        .flatMap(m => [
          {family: m.family, amount: m.amount, reversed: false},
          {family: m.family, amount: m.amount, reversed: true},
        ]);
      for (const plane of puzzle.mirrorPlanes) {
        for (const move of realMoves) {
          const once = plane.mirrorMove(move);
          const twice = plane.mirrorMove(once);
          expect(twice).toEqual(move);
        }
      }
    }
  });

  test('mirror commutes identically with invertMoves', () => {
    const samples: Readonly<Record<string, string>> = {
      '3x3x3': "R U R' U' F2 M E' S x y' z",
      '3x3x2': "R U R U' R F U2 M",
      '4x4x4': "R 2R U' Rw 2L' F2",
      'super-3x3x3': "U R2 U' R2 F2",
      'mixup-3x3x3': "m U R' U' m' e2 s",
      '2x3x4': "L Uw L' Uw F",
      '3x4x5': "L 2R' F Rw2",
      'pocket-cube': "L B' U' B L' Rw D2 x",
    };
    for (const [id, expr] of Object.entries(samples)) {
      const puzzle = D.getPuzzle(id)!;
      const base = compileAndResolve(puzzle, expr).moves;
      for (const plane of puzzle.mirrorPlanes) {
        const invThenMir = D.mirrorMoves(puzzle, plane.id, D.invertMoves(base));
        const mirThenInv = D.invertMoves(D.mirrorMoves(puzzle, plane.id, base));
        expect(invThenMir).toEqual(mirThenInv);
      }
    }
  });

  test('3x3x3 orthogonal mirrors produce exact notation for faces, wide, slices, rotations and half turns', () => {
    const p = D.CUBE_3X3X3;
    expect(compileAndResolve(p, "R U R' U'", {mirror: 'lr'}).labels).toEqual(["L'", "U'", 'L', 'U']);
    expect(compileAndResolve(p, "R2 U2 F2 M E S x y z Rw", {mirror: 'lr'}).labels).toEqual([
      'L2', 'U2', 'F2', 'M', "E'", "S'", 'x', "y'", "z'", "Lw'",
    ]);
    expect(compileAndResolve(p, "U R F D L B M E S x y z", {mirror: 'ud'}).labels).toEqual([
      "D'", "R'", "F'", "U'", "L'", "B'", "M'", 'E', "S'", "x'", 'y', "z'",
    ]);
    expect(compileAndResolve(p, "F B U D R L M E S x y z", {mirror: 'fb'}).labels).toEqual([
      "B'", "F'", "U'", "D'", "R'", "L'", "M'", "E'", 'S', "x'", "y'", 'z',
    ]);
  });

  test('stacking invert + mirror + simplify on 3x3x3', () => {
    const p = D.CUBE_3X3X3;
    // (R U U' R') simplifies to empty, and (R U R' U')' mirrored lr is U' L' U L
    const {moves, labels} = compileAndResolve(p, "R U R' U'", {inverse: true, mirror: 'lr'});
    expect(labels).toEqual(["U'", "L'", 'U', 'L']);
    const withCancel = compileAndResolve(p, "R U U' F", {inverse: true, mirror: 'lr'});
    expect(withCancel.labels).toEqual(['F', "U'", 'U', 'L']);
    const simplified = p.simplifyMoves(withCancel.moves).map(m => D.formatPhysicalMove(p, p.defaultPrimitives, p.defaultView, m));
    expect(simplified).toEqual(['F', 'L']);
    // Applying original moves then its inverse (both mirrored) returns to solved
    const forwardMir = compileAndResolve(p, "R U R' U'", {mirror: 'lr'}).moves;
    const end = p.applyMoves(p.solvedState(), [...forwardMir, ...moves]);
    expect(p.analyzeEffect(end).identity).toBe(true);
  });

  test('bandaged and shape-shifting puzzles preserve legality and cycle structure under all mirrors', () => {
    const cases: readonly [string, string][] = [
      ['super-3x3x3', "U R2 U' R2"],
      ['mixup-3x3x3', "m U R' U' m'"],
      ['2x3x4', "L Uw L' Uw"],
      ['3x4x5', "L 2R' F"],
      ['pocket-cube', "D L' F' D"],
    ];
    for (const [id, expr] of cases) {
      const p = D.getPuzzle(id)!;
      const orig = compileAndResolve(p, expr).moves;
      expect(D.validateMoves(p, orig).ok).toBe(true);
      const origAnalysis = p.analyzeEffect(p.applyMoves(p.solvedState(), orig));
      for (const plane of p.mirrorPlanes) {
        const mir = compileAndResolve(p, expr, {mirror: plane.id}).moves;
        expect(D.validateMoves(p, mir).ok).toBe(true);
        const mirAnalysis = p.analyzeEffect(p.applyMoves(p.solvedState(), mir));
        expect(mirAnalysis.identity).toBe(origAnalysis.identity);
        expect(mirAnalysis.affected.length).toBe(origAnalysis.affected.length);
        expect(cycleSignature(mirAnalysis)).toEqual(cycleSignature(origAnalysis));
      }
    }
  });

  test('view-relative mirroring works consistently from non-default views', () => {
    const p = D.CUBE_3X3X3;
    for (const viewId of ['right', 'back', 'left', 'top', 'bottom']) {
      const {moves, labels} = compileAndResolve(p, "R U R' U'", {viewId, mirror: 'lr'});
      expect(labels).toEqual(["L'", "U'", 'L', 'U']);
      const orig = compileAndResolve(p, "R U R' U'", {viewId}).moves;
      const origAnalysis = p.analyzeEffect(p.applyMoves(p.solvedState(), orig));
      const mirAnalysis = p.analyzeEffect(p.applyMoves(p.solvedState(), moves));
      expect(cycleSignature(mirAnalysis)).toEqual(cycleSignature(origAnalysis));
    }
  });

  test('createMirrorPlanes omits planes that break symmetry (e.g. asymmetric or chiral puzzles)', () => {
    // Only U has order 4 while D has order 2 -> U-D is NOT a symmetry, but L-R and F-B are
    const asymmetric: D.SymmetryFamily[] = [
      {group: 'face', orientVec: [0, 1, 0], axisVec: [0, 1, 0], layers: [1], order: 4},
      {group: 'face', orientVec: [0, -1, 0], axisVec: [0, 1, 0], layers: [-1], order: 2},
      {group: 'face', orientVec: [1, 0, 0], axisVec: [1, 0, 0], layers: [1], order: 2},
      {group: 'face', orientVec: [-1, 0, 0], axisVec: [1, 0, 0], layers: [-1], order: 2},
    ];
    expect(D.createMirrorPlanes(asymmetric).map(p => p.id)).toEqual(['lr', 'fb']);
  });
});

describe('MCP and agent bridge mirror support', () => {
  test('describe_puzzle exposes mirror_planes and inspect_cube exposes editor.mirror', () => {
    const store = new PrivateStore();
    const described = store.call('describe_puzzle', {puzzle_id: '3x3x3'}) as any;
    expect(described.result.puzzles[0].mirror_planes).toEqual([
      {id: 'lr', label: 'left–right'},
      {id: 'ud', label: 'top–bottom'},
      {id: 'fb', label: 'front–back'},
    ]);
    const created = store.call('create_session', {request_id: 'req-1', source: {puzzle_id: '3x3x3'}}) as any;
    const inspected = store.call('inspect_cube', {target: created.result.target, sections: ['settings']}) as any;
    expect(inspected.result.settings.editor.mirror).toBeNull();
  });

  test('update_settings validates and applies editor.mirror', async () => {
    const puzzle = D.CUBE_3X3X3;
    const ws: Workspace = {id: 'a', puzzleId: puzzle.id, name: 'a', background: puzzle.defaultBackground, defaultView: puzzle.defaultView, primitives: [...puzzle.defaultPrimitives]};
    const local: LocalState = {version: 1, deviceId: crypto.randomUUID(), revision: 0, records: [], outbox: [], draft: null, activeId: null};
    const live: LiveView = {
      workspace: ws,
      local,
      expression: "R U R' U'",
      camera: [0, 0, 6, 0, 1, 0, 1],
      position: puzzle.solvedState(),
      selected: null,
      labels: new Map(),
      displayedRevision: crypto.randomUUID(),
      valid: true,
      diagnostics: [],
      playback: {step: 0, length: 4, direction: 1, playing: false, pending_turn: null},
      editor: {inverse: false, simplify: null, mirror: null, analytics: false, speed: 1},
      actions: {
        execute(cmd) {
          if (cmd.op === 'update_settings' && cmd.patch.editor) {
            if (cmd.patch.editor.mirror !== undefined) live.editor.mirror = cmd.patch.editor.mirror;
            if (cmd.patch.editor.inverse !== undefined) live.editor.inverse = cmd.patch.editor.inverse;
            if (cmd.patch.editor.simplify !== undefined) live.editor.simplify = cmd.patch.editor.simplify;
          }
        },
      },
    };
    const observer = new BrowserObserver({read: async () => structuredClone(local)}, 'tab-m', new Map([['a', () => live]]), () => [ws], () => true);
    const rev0 = ((await observer.handle({type: 'command', id: '1', request_id: 'r0', grant_id: 'g', access: 'observe', op: 'inspect_cube', workspace_id: 'a'})) as any).result.revision;

    // Invalid plane rejected
    const bad = (await observer.handle({
      type: 'command', id: '2', request_id: 'r1', grant_id: 'g', access: 'edit', op: 'update_settings',
      workspace_id: 'a', expected_revision: rev0, patch: {editor: {mirror: 'diag'}},
    })) as any;
    expect(decodeReply(bad).ok).toBe(true);
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatchObject({code: 'invalid_input', field: 'editor.mirror'});

    // Valid plane + stacking with inverse & simplify
    const good = (await observer.handle({
      type: 'command', id: '3', request_id: 'r2', grant_id: 'g', access: 'edit', op: 'update_settings',
      workspace_id: 'a', expected_revision: rev0, patch: {editor: {mirror: 'lr', inverse: true, simplify: true}},
    })) as any;
    expect(decodeReply(good).ok).toBe(true);
    expect(good.ok).toBe(true);
    expect(good.result.settings.editor).toMatchObject({mirror: 'lr', inverse: true, simplify: 'keep-rotations'});

    // Clear mirror back to null
    const cleared = (await observer.handle({
      type: 'command', id: '4', request_id: 'r3', grant_id: 'g', access: 'edit', op: 'update_settings',
      workspace_id: 'a', expected_revision: good.result.revision, patch: {editor: {mirror: null}},
    })) as any;
    expect(cleared.ok).toBe(true);
    expect(cleared.result.settings.editor.mirror).toBeNull();
  });
});
