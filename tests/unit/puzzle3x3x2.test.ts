import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {CUBOID_STICKER_COLORS} from '../../src/domain/cuboid.ts';
import {
  analyzeEffect3x3x2, applyMove3x3x2, applyMoves3x3x2, buildCatalog, compileLibrary, composerSource, CUBOID_3X3X2,
  defaultCatalog, DOMINO_FAMILIES, DOMINO_ORBITS, formatPhysicalMove, getPuzzle, invertMoves,
  mapDominoMove, PIECE_BY_ID_3X3X2, PIECES_3X3X2, PUZZLES, resolveWorkspaceMoves, simplifyMoves3x3x2,
  SOLVED_3X3X2, unmapDominoMove, type Move, type PuzzleState,
} from '../../src/domain/index.ts';
import {createCuboidVisualSpec} from '../../src/renderer/scene.ts';

function statesEqual(a: PuzzleState, b: PuzzleState): boolean {
  return DOMINO_ORBITS.every(
    o => a[o]!.pieces.every((p, i) => p === b[o]!.pieces[i]) && a[o]!.orientation.every((t, i) => t === b[o]!.orientation[i]),
  );
}

function compile3x3x2(notation: string): Move[] {
  const result = compileLibrary([composerSource('test', notation)], 'test', {catalog: defaultCatalog(CUBOID_3X3X2)});
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return resolveWorkspaceMoves(CUBOID_3X3X2, CUBOID_3X3X2.defaultPrimitives, CUBOID_3X3X2.defaultView, result.moves);
}

describe('3×3×2 Domino Cube', () => {
  test('is registered in the global puzzle registry alongside 3×3×3', () => {
    expect(getPuzzle('3x3x2')).toBe(CUBOID_3X3X2);
    expect(PUZZLES.map(p => p.id)).toContain('3x3x3');
    expect(PUZZLES.map(p => p.id)).toContain('3x3x2');
  });

  test('has 18 pieces (8 corners, 8 edges, 2 centers) with unique coordinates and valid stickers', () => {
    expect(PIECES_3X3X2).toHaveLength(18);
    expect(PIECES_3X3X2.filter(p => p.kind === 'corner')).toHaveLength(8);
    expect(PIECES_3X3X2.filter(p => p.kind === 'edge')).toHaveLength(8);
    expect(PIECES_3X3X2.filter(p => p.kind === 'center')).toHaveLength(2);
    expect(new Set(PIECES_3X3X2.map(p => p.coordinates.join())).size).toBe(18);
    expect(PIECE_BY_ID_3X3X2.get('CORNERS:0')).toMatchObject({faces: 'UFR', coordinates: [1, 0.5, 1]});
    expect(PIECE_BY_ID_3X3X2.get('CENTERS:0')).toMatchObject({faces: 'U', coordinates: [0, 0.5, 0]});
    expect(PIECE_BY_ID_3X3X2.get('CENTERS:1')).toMatchObject({faces: 'D', coordinates: [0, -0.5, 0]});

    const sticker = CUBOID_3X3X2.describeSticker('CORNERS:0/U');
    expect(sticker).toMatchObject({pieceId: 'CORNERS:0', face: 'U', colorHex: '#f2c200', ariaLabel: 'U sticker of UFR'});
    expect(CUBOID_3X3X2.describeSticker('EDGES:99/U')).toBeNull();
    expect(CUBOID_3X3X2.describeSticker('CORNERS:0/B')).toBeNull();
  });

  test('every family has its exact group order (4 for U/D/y, 2 for R/L/F/B/M/S/x/z)', () => {
    for (let family = 0; family < DOMINO_FAMILIES.length; family++) {
      const spec = DOMINO_FAMILIES[family]!;
      const move: Move = {family, amount: 1, reversed: false};
      let state = SOLVED_3X3X2;
      for (let k = 1; k < spec.order; k++) {
        state = applyMove3x3x2(state, move);
        expect(statesEqual(state, SOLVED_3X3X2)).toBe(false);
      }
      state = applyMove3x3x2(state, move);
      expect(statesEqual(state, SOLVED_3X3X2)).toBe(true);
    }
  });

  test('same-axis turns commute exactly', () => {
    const pairs: [string, string][] = [
      ['U D', 'D U'],
      ['R L', 'L R'],
      ['F B', 'B F'],
      ['R M', 'M R'],
      ['F S', 'S F'],
      ['U y', 'y U'],
      ['R x', 'x R'],
      ['F z', 'z F'],
    ];
    for (const [a, b] of pairs) {
      expect(statesEqual(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2(a)), applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2(b)))).toBe(true);
    }
  });

  test('classic Domino Cube identities hold', () => {
    // (R2 U2)^3 is the classic Domino Cube opposite-edge swap: restores all corners, swaps UF (0) <-> UB (2), and turns U center 180°
    const ru2_3 = applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U2)3'));
    expect(ru2_3.CORNERS!.pieces).toEqual(SOLVED_3X3X2.CORNERS!.pieces);
    expect(ru2_3.EDGES!.pieces).toEqual([2, 1, 0, 3, 4, 5, 6, 7]);
    expect(ru2_3.CENTERS!.orientation).toEqual([2, 0]);
    expect(statesEqual(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U2)6')), SOLVED_3X3X2)).toBe(true);

    // (R2 U) has order 6 on corners, order 5 on edges, and order 4 on U center => lcm(6, 5, 4) = 60
    const ru6 = applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U)6'));
    expect(ru6.CORNERS!.pieces).toEqual(SOLVED_3X3X2.CORNERS!.pieces);
    const ru5 = applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U)5'));
    expect(ru5.EDGES!.pieces).toEqual(SOLVED_3X3X2.EDGES!.pieces);
    expect(statesEqual(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U)60')), SOLVED_3X3X2)).toBe(true);

    // R2 U2 R2 U2 R2 U2 = id; R2 U R2 U' R2 has order 2? Let's verify R U2 R U2 R (adjacent swap + U2)
    const swap = compile3x3x2('R U2 R U2 R');
    const afterSwap = applyMoves3x3x2(SOLVED_3X3X2, swap);
    expect(statesEqual(afterSwap, SOLVED_3X3X2)).toBe(false);
    expect(statesEqual(applyMoves3x3x2(afterSwap, swap), SOLVED_3X3X2)).toBe(true);
  });

  test('cycle and orientation analysis reports exact effects', () => {
    // Single U turn: 4-cycle of top corners, 4-cycle of top edges, U center quarter-cw
    const uAnalysis = analyzeEffect3x3x2(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('U')));
    expect(uAnalysis.identity).toBe(false);
    expect(uAnalysis.cycles).toHaveLength(2);
    expect(uAnalysis.cycles.every(c => c.cycle.length === 4)).toBe(true);
    expect(uAnalysis.orientationChanges).toEqual([
      {id: 'CENTERS:0', orbit: 'CENTERS', kind: 'center', index: 0, slot: 0, moved: false, orientation: 1, change: 'quarter-cw'},
    ]);

    // Single R (180°): two 2-cycles of corners, one 2-cycle of edges, zero center changes
    const rAnalysis = analyzeEffect3x3x2(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('R')));
    expect(rAnalysis.cycles).toHaveLength(3);
    expect(rAnalysis.cycles.every(c => c.cycle.length === 2)).toBe(true);
    expect(rAnalysis.orientationChanges).toHaveLength(0);

    // x2 swaps U and D centers with 0 orientation change; z2 swaps them with 180° (half) orientation change
    const xAnalysis = analyzeEffect3x3x2(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('x')));
    expect(xAnalysis.orientationChanges).toHaveLength(0);
    const zAnalysis = analyzeEffect3x3x2(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('z')));
    expect(zAnalysis.orientationChanges).toHaveLength(2);
    expect(zAnalysis.orientationChanges.every(o => o.change === 'half')).toBe(true);
  });

  test('inversion and algebraic simplification preserve exact state across 200 random sequences', () => {
    let seed = 0x3320_beef;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed;
    };
    for (let trial = 0; trial < 200; trial++) {
      const len = (rand() % 18) + 1;
      const seq: Move[] = [];
      for (let i = 0; i < len; i++) {
        const family = rand() % DOMINO_FAMILIES.length;
        const order = DOMINO_FAMILIES[family]!.order;
        const amount = (rand() % (order === 4 ? 3 : 2)) + 1;
        const reversed = (rand() & 1) === 1;
        seq.push({family, amount, reversed});
      }
      const end = applyMoves3x3x2(SOLVED_3X3X2, seq);
      // Inversion restores solved
      expect(statesEqual(applyMoves3x3x2(end, invertMoves(seq)), SOLVED_3X3X2)).toBe(true);
      // Simplifier reaches the exact same state and is never longer
      const simplified = simplifyMoves3x3x2(seq);
      expect(simplified.length).toBeLessThanOrEqual(seq.length);
      expect(statesEqual(applyMoves3x3x2(SOLVED_3X3X2, simplified), end)).toBe(true);
    }

    // Specific cancellations
    expect(simplifyMoves3x3x2(compile3x3x2('R R'))).toEqual([]);
    expect(simplifyMoves3x3x2(compile3x3x2("U U'"))).toEqual([]);
    expect(simplifyMoves3x3x2(compile3x3x2('D U D\''))).toEqual(compile3x3x2('U'));
  });

  test('view-relative mapping round-trips for every view and family', () => {
    for (const view of CUBOID_3X3X2.views) {
      for (let family = 0; family < DOMINO_FAMILIES.length; family++) {
        const move: Move = {family, amount: 1, reversed: false};
        const mapped = mapDominoMove(view.id, move);
        const unmapped = unmapDominoMove(view.id, mapped);
        expect(unmapped).toEqual(move);
      }
    }
    const fam = (name: string) => DOMINO_FAMILIES.findIndex(f => f.name === name);
    // From right view, viewer's front (F) is physical right (R)
    expect(mapDominoMove('right', {family: fam('F'), amount: 1, reversed: false}).family).toBe(fam('R'));
    // From bottom view, viewer's top (U) is physical bottom (D)
    expect(mapDominoMove('bottom', {family: fam('U'), amount: 1, reversed: false}).family).toBe(fam('D'));
  });

  test('custom primitives and formatPhysicalMove work with order-2 and order-4 moves', () => {
    const custom = [
      {symbol: 'top', move: 'U'},
      {symbol: 'half', move: 'U2'},
      {symbol: 'flip', move: 'R2'},
    ];
    const catalog = buildCatalog(CUBOID_3X3X2, custom);
    const compiled = compileLibrary([composerSource('test', 'flip top half flip')], 'test', {catalog});
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const physical = resolveWorkspaceMoves(CUBOID_3X3X2, custom, 'iso-ufr', compiled.moves);
    const simplified = CUBOID_3X3X2.simplifyMoves(physical);
    // flip top half flip = R2 U U2 R2 = R2 U' R2
    expect(simplified.map(m => formatPhysicalMove(CUBOID_3X3X2, custom, 'iso-ufr', m))).toEqual(['flip', "top'", 'flip']);
  });

  test('cuboid visual spec computes exact 3×3×2 poses, rigid turns, focus sets and analytics overlay', () => {
    const spec = createCuboidVisualSpec({
      pieces: PIECES_3X3X2,
      pieceById: PIECE_BY_ID_3X3X2,
      colors: CUBOID_STICKER_COLORS,
      halfExtents: [1.5, 1.0, 1.5],
      solvedState: () => SOLVED_3X3X2,
      applyMove: applyMove3x3x2,
      turnDef: family => {
        const s = DOMINO_FAMILIES[family];
        return s ? {axis: new THREE.Vector3(...s.axisVec), layers: s.layers, sign: s.sign, stepAngle: (2 * Math.PI) / s.order} : undefined;
      },
    });

    const rest = spec.computePoses(SOLVED_3X3X2);
    expect(rest.size).toBe(18);
    // R (family 2, x = +1 layer) moves 4 corners + 2 edges = 6 pieces mid-turn
    const rMove: Move = {family: 2, amount: 1, reversed: false};
    const mid = spec.computePoses(SOLVED_3X3X2, {move: rMove, progress: 0.5});
    const moved = PIECES_3X3X2.filter(p => mid.get(p.id)!.position.distanceTo(rest.get(p.id)!.position) > 1e-6);
    expect(moved).toHaveLength(6);
    // At progress 1, poses match exact resting poses after applyMove3x3x2
    const end = spec.computePoses(SOLVED_3X3X2, {move: rMove, progress: 1});
    const expectedEnd = spec.computePoses(applyMove3x3x2(SOLVED_3X3X2, rMove));
    for (const p of PIECES_3X3X2) {
      expect(end.get(p.id)!.position.distanceTo(expectedEnd.get(p.id)!.position)).toBeLessThan(1e-6);
    }

    // Analytics overlay for (R U2)3: 1 edge swap (UF <-> UB) + 1 U-center half rotation, both visible from iso-ufr
    const analysis = analyzeEffect3x3x2(applyMoves3x3x2(SOLVED_3X3X2, compile3x3x2('(R U2)3')));
    const focus = spec.focusSet(analysis, 'EDGES:0');
    expect([...focus].sort()).toEqual(['EDGES:0', 'EDGES:2']);
    const items = spec.computeOverlay(analysis, focus, new THREE.Vector3(6, 6, 6));
    expect(items.some(i => i.kind === 'cycle' && i.doubleHeaded)).toBe(true);
    expect(items.some(i => i.kind === 'rotation')).toBe(true);
  });
});
