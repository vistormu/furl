import {beforeAll, describe, expect, test} from 'bun:test';
import {cube3x3x3} from 'cubing/puzzles';
import fixtures from '../../bend/puzzle3x3/puzzle-fixtures.json';
import tables from '../../bend/puzzle3x3/puzzle-tables.json';
import {
  analyzeEffect, applyMove, applyMoves, compileComposerText, CUBE_3X3_FAMILIES, formatMoves, invertMoves, ORBITS, PIECE_BY_ID, PIECES_3X3,
  SOLVED_3X3, statesEqual, type CubeState3x3, type Move, type Orbit,
} from '../../src/domain/index.ts';

type KPuzzle = Awaited<ReturnType<typeof cube3x3x3.kpuzzle>>;
let kpuzzle: KPuzzle;
beforeAll(async () => { kpuzzle = await cube3x3x3.kpuzzle(); });

const moves = (text: string): Move[] => {
  const result = compileComposerText(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.moves;
};
const run = (text: string) => applyMoves(SOLVED_3X3, moves(text));
const oracle = (alg: string): CubeState3x3 => {
  const data = kpuzzle.algToTransformation(alg).transformationData;
  return Object.fromEntries(ORBITS.map(o => [o, {pieces: data[o]!.permutation, orientation: data[o]!.orientationDelta}])) as unknown as CubeState3x3;
};
const plain = (state: CubeState3x3) => JSON.parse(JSON.stringify(state)) as CubeState3x3;

describe('exact 3×3×3 state against the cubing.js oracle', () => {
  test('the solved state is the identity', () => {
    expect(plain(SOLVED_3X3)).toEqual(plain(oracle('')));
    expect(analyzeEffect(SOLVED_3X3).identity).toBe(true);
  });

  test('frozen tables cover exactly the 18 families', () => {
    expect(Object.keys(tables)).toEqual([...CUBE_3X3_FAMILIES]);
  });

  test('26 frozen fixtures', () => {
    expect(fixtures).toHaveLength(26);
    for (const fixture of fixtures) expect(plain(run(fixture.alg))).toEqual(fixture.state as unknown as CubeState3x3);
  });

  test('frozen fixtures still equal the live oracle', () => {
    for (const fixture of fixtures) expect(plain(oracle(fixture.alg))).toEqual(fixture.state as unknown as CubeState3x3);
  });

  test('every family, amount and direction matches the oracle', () => {
    for (const family of CUBE_3X3_FAMILIES)
      for (const [suffix, amount] of [['', 1], ['2', 2], ['3', 3]] as const)
        for (const reversed of [false, true]) {
          const name = `${family}${suffix}${reversed ? "'" : ''}`;
          const state = applyMove(SOLVED_3X3, {family: CUBE_3X3_FAMILIES.indexOf(family), amount, reversed});
          expect(plain(state)).toEqual(plain(oracle(name)));
        }
  });

  test('lowercase aliases are wide turns', () => {
    for (const [alias, wide] of [['u', 'Uw'], ['r', 'Rw'], ['f', 'Fw'], ['d', 'Dw'], ['l', 'Lw'], ['b', 'Bw']] as const)
      expect(plain(run(alias))).toEqual(plain(oracle(wide)));
  });

  test('amounts are reduced modulo four by the puzzle, not the language', () => {
    expect(moves('R4')).toHaveLength(1);
    expect(statesEqual(run('R4'), SOLVED_3X3)).toBe(true);
    expect(statesEqual(run('R5'), run('R'))).toBe(true);
    expect(statesEqual(run('R0'), SOLVED_3X3)).toBe(true);
  });

  let seed = 0x9e3779b9;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed >>> 8; };
  const atoms = ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'u', 'r', 'f', 'd', 'l', 'b', 'M', 'E', 'S', 'x', 'y', 'z'];
  function expression(depth: number): string {
    if (depth === 0) return atoms[random() % atoms.length]! + ['', "'", '2', "2'", '3'][random() % 5]!;
    const a = expression(depth - 1);
    switch (random() % 6) {
      case 0: return `(${a})${1 + (random() % 4)}`;
      case 1: return `(${a})'`;
      case 2: return `[${a},${expression(depth - 1)}]`;
      case 3: return `[${a}:${expression(depth - 1)}]`;
      case 4: return `${a} ${expression(depth - 1)}`;
      default: return `(${a})${random() % 3}'`;
    }
  }
  test('300 randomized expressions agree with the oracle', () => {
    for (let i = 0; i < 300; i++) {
      const text = expression(1 + (i % 4));
      const expected = oracle(text);
      expect(plain(run(text))).toEqual(plain(expected));
    }
  });

  test('inversion undoes the expression exactly', () => {
    for (let i = 0; i < 60; i++) {
      const forward = moves(expression(3));
      const back = applyMoves(applyMoves(SOLVED_3X3, forward), invertMoves(forward));
      expect(statesEqual(back, SOLVED_3X3)).toBe(true);
      expect(plain(applyMoves(SOLVED_3X3, invertMoves(forward)))).toEqual(plain(oracle(`(${formatMoves(forward)})'`)));
    }
  });

  test('applyMoves equals folding applyMove and never mutates its input', () => {
    const list = moves("R U R' U' M E S x y z Rw");
    const before = structuredClone(plain(SOLVED_3X3));
    const folded = list.reduce((state, move) => applyMove(state, move), SOLVED_3X3);
    expect(statesEqual(folded, applyMoves(SOLVED_3X3, list))).toBe(true);
    expect(plain(SOLVED_3X3)).toEqual(before);
    expect(applyMoves(SOLVED_3X3, [])).toBe(SOLVED_3X3);
  });

  test('piece identity is stable across a long sequence', () => {
    const state = run("(R U R' U' F D2 L' B x y2 z' M E S')5");
    for (const orbit of ORBITS) expect([...state[orbit].pieces].sort((a, b) => a - b)).toEqual(SOLVED_3X3[orbit].pieces.slice());
  });

  test('boundary validation rejects malformed moves and states', () => {
    expect(() => applyMove(SOLVED_3X3, {family: 18, amount: 1, reversed: false})).toThrow();
    expect(() => applyMove(SOLVED_3X3, {family: -1, amount: 1, reversed: false})).toThrow();
    expect(() => applyMove(SOLVED_3X3, {family: 0, amount: 1.5, reversed: false})).toThrow();
    expect(() => applyMove(SOLVED_3X3, {family: 0, amount: -1, reversed: false})).toThrow();
    expect(() => applyMove(SOLVED_3X3, {family: 0, amount: 1, reversed: 'no' as never})).toThrow();
    expect(() => analyzeEffect({...SOLVED_3X3, EDGES: {pieces: [0], orientation: [0]}})).toThrow();
    expect(() => analyzeEffect({...SOLVED_3X3, CORNERS: {pieces: [0, 0, 2, 3, 4, 5, 6, 7], orientation: Array(8).fill(0)}})).toThrow();
    expect(() => analyzeEffect({...SOLVED_3X3, CORNERS: {pieces: SOLVED_3X3.CORNERS.pieces, orientation: [3, 0, 0, 0, 0, 0, 0, 0]}})).toThrow();
  });

  test('the full 10,000-turn budget applies quickly', () => {
    const started = performance.now();
    const list = moves("(R U R' U')2500");
    expect(list).toHaveLength(10_000);
    // the four-move commutator has order six and 2500 mod 6 = 4
    expect(plain(applyMoves(SOLVED_3X3, list))).toEqual(plain(run("(R U R' U')4")));
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});

describe('piece table', () => {
  test('26 pieces with stable ids, kinds, coordinates and faces', () => {
    expect(PIECES_3X3).toHaveLength(26);
    expect(PIECES_3X3.map(p => p.id).slice(0, 2)).toEqual(['CORNERS:0', 'CORNERS:1']);
    expect(new Set(PIECES_3X3.map(p => p.id)).size).toBe(26);
    expect(PIECES_3X3.filter(p => p.kind === 'corner')).toHaveLength(8);
    expect(PIECES_3X3.filter(p => p.kind === 'edge')).toHaveLength(12);
    expect(PIECES_3X3.filter(p => p.kind === 'center')).toHaveLength(6);
    expect(PIECE_BY_ID.get('CORNERS:0')).toMatchObject({kind: 'corner', faces: 'UFR', coordinates: [1, 1, 1]});
    expect(PIECE_BY_ID.get('EDGES:0')).toMatchObject({kind: 'edge', faces: 'UF', coordinates: [0, 1, 1]});
    expect(PIECE_BY_ID.get('CENTERS:0')).toMatchObject({kind: 'center', faces: 'U', coordinates: [0, 1, 0]});
    expect(PIECE_BY_ID.get('CENTERS:5')).toMatchObject({faces: 'D', coordinates: [0, -1, 0]});
    for (const p of PIECES_3X3) {
      expect(p.coordinates.every(c => [-1, 0, 1].includes(c))).toBe(true);
      expect(p.coordinates.filter(c => c !== 0)).toHaveLength(p.faces.length);
    }
    const distinct = new Set(PIECES_3X3.map(p => p.coordinates.join()));
    expect(distinct.size).toBe(26);
  });
});

describe('piece-cycle and orientation analysis', () => {
  const effect = (text: string) => analyzeEffect(run(text));
  const ids = (list: readonly {id: string}[]) => list.map(e => e.id);

  test('identity sequences have an empty effect', () => {
    for (const text of ['', "(R U R' U')6", 'R R R R', "R R'", 'x4', "[R,U] [R,U]'"]) {
      const e = effect(text);
      expect(e.identity).toBe(true);
      expect(e.corners).toEqual([]);
      expect(e.edges).toEqual([]);
      expect(e.centers).toEqual([]);
      expect(e.affected).toEqual([]);
      expect(e.orientationChanges).toEqual([]);
    }
  });

  test('pieces restored to their slot and orientation are excluded', () => {
    const e = effect('R');
    expect(e.affected.every(p => p.moved || p.orientation !== 0)).toBe(true);
    expect(ids(e.affected)).not.toContain('CORNERS:2');
    expect(ids(e.affected)).not.toContain('EDGES:0');
  });

  test('a single quarter turn: two 4-cycles and an in-place center quarter', () => {
    const e = effect('U');
    // the piece in UFR goes to ULF, then ULF's piece to UBL, and so on
    expect(e.corners).toEqual([[0, 3, 2, 1]]);
    expect(e.edges).toEqual([[0, 3, 2, 1]]);
    expect(e.centers).toEqual([]);
    expect(e.orientationChanges.map(p => [p.id, p.orientation, p.change, p.moved])).toEqual([['CENTERS:0', 1, 'quarter-cw', false]]);
  });

  test('cycle direction: the piece in a slot ends in the next slot of the cycle', () => {
    const state = run('U');
    const [cycle] = analyzeEffect(state).corners;
    for (let i = 0; i < cycle!.length; i++) {
      const from = cycle![i]!;
      const to = cycle![(i + 1) % cycle!.length]!;
      expect(state.CORNERS.pieces[to]).toBe(from);
    }
  });

  test("sexy move R U R' U'", () => {
    const e = effect("R U R' U'");
    expect(e.corners).toEqual([[0, 4], [1, 2]]);
    expect(e.edges).toEqual([[1, 2, 8]]);
    expect(e.centers).toEqual([]);
    // three corners are twisted, all counter-clockwise, and they sum to zero modulo three
    expect(e.orientationChanges.map(p => [p.id, p.slot, p.change])).toEqual([
      ['CORNERS:0', 4, 'twist-ccw'], ['CORNERS:2', 1, 'twist-ccw'], ['CORNERS:4', 0, 'twist-ccw'],
    ]);
    expect(e.orientationChanges.reduce((sum, p) => sum + p.orientation, 0) % 3).toBe(0);
    expect(e.affected.filter(p => p.kind === 'edge').every(p => p.orientation === 0)).toBe(true);
  });

  test('Sune: two corner swaps, an edge 3-cycle and three clockwise twists', () => {
    const e = effect("R U R' U R U2 R'");
    expect(e.corners).toEqual([[0, 2], [1, 3]]);
    expect(e.edges).toEqual([[1, 2, 3]]);
    expect(e.centers).toEqual([]);
    expect(e.orientationChanges.map(p => [p.id, p.change])).toEqual([['CORNERS:0', 'twist-cw'], ['CORNERS:1', 'twist-cw'], ['CORNERS:2', 'twist-cw']]);
    // corner 3 moves without twisting, so it is affected but not an orientation change
    expect(e.affected.find(p => p.id === 'CORNERS:3')).toMatchObject({moved: true, orientation: 0, change: 'none'});
    expect(plain(run("R U R' U R U2 R'"))).toEqual(plain(oracle("R U R' U R U2 R'")));
  });

  test('T-perm: one corner swap, one edge swap, and a net counter-clockwise quarter on the U center', () => {
    const alg = "R U R' U' R' F R2 U' R' U' R U R' F'";
    const e = effect(alg);
    expect(e.corners).toEqual([[0, 1]]);
    expect(e.edges).toEqual([[1, 3]]);
    expect(e.orientationChanges.map(p => [p.id, p.moved, p.change])).toEqual([['CENTERS:0', false, 'quarter-ccw']]);
    expect(plain(run(alg))).toEqual(plain(oracle(alg)));
  });

  test('x moves every piece in the fixed starting frame', () => {
    const e = effect('x');
    expect(e.corners).toEqual([[0, 1, 7, 4], [2, 6, 5, 3]]);
    expect(e.edges).toEqual([[0, 2, 6, 4], [1, 10, 5, 8], [3, 11, 7, 9]]);
    // U goes to B, B to D, D to F, F to U
    expect(e.centers).toEqual([[0, 4, 5, 2]]);
    // the R and L centers stay in place and turn a quarter in opposite senses
    expect(e.orientationChanges.filter(p => p.kind === 'center' && !p.moved).map(p => [p.id, p.change])).toEqual([
      ['CENTERS:1', 'quarter-ccw'], ['CENTERS:3', 'quarter-cw'],
    ]);
    expect(e.affected.filter(p => p.kind === 'corner')).toHaveLength(8);
    expect(e.affected.filter(p => p.kind === 'edge').filter(p => p.moved)).toHaveLength(12);
    expect(plain(run('x'))).toEqual(plain(oracle('x')));
  });

  test('x2 swaps centers in pairs and half-turns four of them', () => {
    const e = effect('x2');
    expect(e.centers).toEqual([[0, 5], [2, 4]]);
    expect(e.orientationChanges.filter(p => p.kind === 'center').map(p => [p.id, p.moved, p.change])).toEqual([
      ['CENTERS:1', false, 'half'], ['CENTERS:2', true, 'half'], ['CENTERS:3', false, 'half'], ['CENTERS:4', true, 'half'],
    ]);
    expect(plain(run('x2'))).toEqual(plain(oracle('x2')));
    expect(effect('y2').centers).toEqual([[1, 3], [2, 4]]);
  });

  test('corners twisted in place are reported with their direction', () => {
    const e = effect("R' D' R D R' D' R D");
    expect(e.corners).toEqual([]);
    expect(e.edges).toEqual([[5, 8, 6]]);
    expect(e.orientationChanges.map(p => [p.id, p.moved, p.change])).toEqual([
      ['CORNERS:0', false, 'twist-ccw'], ['CORNERS:4', false, 'twist-ccw'], ['CORNERS:6', false, 'twist-cw'], ['CORNERS:7', false, 'twist-cw'],
    ]);
    expect(plain(run("R' D' R D R' D' R D"))).toEqual(plain(oracle("R' D' R D R' D' R D")));
  });

  test('an edge flipped in place is reported', () => {
    const flip = analyzeEffect({...SOLVED_3X3, EDGES: {pieces: SOLVED_3X3.EDGES.pieces, orientation: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]}});
    expect(flip.edges).toEqual([]);
    expect(flip.orientationChanges.map(p => [p.id, p.change, p.moved])).toEqual([['EDGES:0', 'flip', false], ['EDGES:11', 'flip', false]]);
  });

  test('centers: in-place quarter and half turns', () => {
    // Uw turns the U center a quarter clockwise; Dw' turns the D center a quarter counter-clockwise
    const quarter = effect("Uw Dw'");
    const centers = quarter.orientationChanges.filter(p => p.kind === 'center');
    expect(centers.map(p => [p.id, p.moved]).sort()).toEqual([['CENTERS:0', false], ['CENTERS:5', false]]);
    expect(centers.map(p => p.orientation).sort()).toEqual([1, 3]);
    const half = effect('Uw2 Dw2');
    expect(half.orientationChanges.filter(p => p.id === 'CENTERS:0' || p.id === 'CENTERS:5').map(p => p.change)).toEqual(['half', 'half']);
  });

  test('a sequence that only flips edges and half-turns centers in place', () => {
    const alg = "M' U M' U M' U2 M U M U M U2";
    const e = effect(alg);
    expect(e.corners).toEqual([]);
    expect(e.edges).toEqual([]);
    expect(e.centers).toEqual([]);
    expect(e.orientationChanges.map(p => [p.id, p.moved, p.change])).toEqual([
      ['EDGES:0', false, 'flip'], ['EDGES:2', false, 'flip'],
      ['CENTERS:0', false, 'half'], ['CENTERS:2', false, 'half'], ['CENTERS:4', false, 'half'], ['CENTERS:5', false, 'half'],
    ]);
    expect(plain(run(alg))).toEqual(plain(oracle(alg)));
  });

  test('U-perm: an edge 3-cycle with in-place quarter turns on two centers', () => {
    const alg = "R U' R U R U R U' R' U' R2";
    const e = effect(alg);
    expect(e.corners).toEqual([]);
    expect(e.edges).toEqual([[0, 1, 3]]);
    expect(e.orientationChanges.map(p => [p.id, p.moved, p.change])).toEqual([['CENTERS:0', false, 'quarter-ccw'], ['CENTERS:3', false, 'quarter-cw']]);
    expect(plain(run(alg))).toEqual(plain(oracle(alg)));
  });

  test('effects follow the orientation convention of the state', () => {
    for (const text of ["R U R' U'", "R' F R F'", 'Rw U2 M x', "[R,U] y' [F:D]"]) {
      const state = run(text);
      const e = analyzeEffect(state);
      for (const p of e.affected) {
        const orbit = p.orbit as Orbit;
        expect(state[orbit].pieces[p.slot]).toBe(p.index);
        expect(state[orbit].orientation[p.slot]).toBe(p.orientation);
        expect(p.moved).toBe(p.index !== p.slot);
      }
      // the unaffected pieces are exactly the restored ones
      const total = ORBITS.reduce((sum, o) => sum + state[o].pieces.filter((piece, slot) => piece === slot && state[o].orientation[slot] === 0).length, 0);
      expect(26 - e.affected.length).toBe(total);
      expect(e.orientationChanges.every(p => p.orientation !== 0)).toBe(true);
    }
  });

  test('cycles cover exactly the moved pieces of each orbit', () => {
    const state = run("[R,U] [F,D]' x y");
    const e = analyzeEffect(state);
    for (const [orbit, cycles] of [['CORNERS', e.corners], ['EDGES', e.edges], ['CENTERS', e.centers]] as const) {
      const moved = state[orbit].pieces.flatMap((piece, slot) => (piece !== slot ? [slot] : [])).sort((a, b) => a - b);
      expect(cycles.flat().sort((a, b) => a - b)).toEqual(moved);
      for (const cycle of cycles) expect(cycle.length).toBeGreaterThan(1);
    }
  });
});
