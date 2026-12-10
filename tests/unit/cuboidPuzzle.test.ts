import {describe, expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {
  applyOrbitSteps, createCuboidPuzzle, createLegalSimplifier, createSimplifier, createViewMapper, cross, deriveOrbitStep, DIHEDRAL_FRAMES, dot, DOMINO_FAMILIES,
  frameQuarterDelta, getPuzzle, isSymmetryFrame, mapCubeMove, mapDominoMove, MIXUP_FAMILIES, near, normalize, OCTAHEDRAL_FRAMES, orbitStatesEqual, PUZZLES,
  rotateVec, simplifyMoves, stickerShift, SUPER_FAMILIES, turnCount, unmapDominoMove, type CuboidPuzzle, type Move, type PuzzleState, type Vec3,
} from '../../src/domain/index.ts';
import {frameToView, frameToWorld, Y_180, Y_90} from '../../src/domain/symmetry.ts';

const move = (family: number, amount = 1, reversed = false): Move => ({family, amount, reversed});
const invert = (moves: readonly Move[]): Move[] => moves.map(m => ({...m, reversed: !m.reversed})).reverse();
const index = (puzzle: CuboidPuzzle, name: string) => puzzle.families.findIndex(f => f.name === name);
const play = (puzzle: CuboidPuzzle, notation: string): PuzzleState =>
  puzzle.definition.applyMoves(puzzle.solved, notation.split(' ').map(token => {
    const reversed = token.endsWith("'");
    const body = reversed ? token.slice(0, -1) : token;
    const m = /^(\d*\D+)(\d*)$/.exec(body)!;
    return move(index(puzzle, m[1]!), m[2] ? Number(m[2]) : 1, reversed);
  }));
const isSolved = (puzzle: CuboidPuzzle, state: PuzzleState) => orbitStatesEqual(state, puzzle.solved);
/** Smallest n > 0 such that repeating the notation n times restores the solved state. */
const orderOf = (puzzle: CuboidPuzzle, notation: string): number => {
  let n = 1;
  for (let state = play(puzzle, notation); !isSolved(puzzle, state); n++) {
    state = puzzle.definition.applyMoves(state, notation.split(' ').map(token => {
      const reversed = token.endsWith("'");
      const m = /^(\d*\D+)(\d*)$/.exec(reversed ? token.slice(0, -1) : token)!;
      return move(index(puzzle, m[1]!), m[2] ? Number(m[2]) : 1, reversed);
    }));
    if (n > 1000) throw new Error('order too large');
  }
  return n;
};

const CUBE_2 = createCuboidPuzzle(2, 2, 2);
const CUBOID_223 = createCuboidPuzzle(2, 2, 3);

describe('rigid-rotation helpers', () => {
  test('dot, cross, normalize and near', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(cross([0, 1, 0], [1, 0, 0])).toEqual([0, 0, -1]);
    expect(near(normalize([0, 3, 4]), [0, 0.6, 0.8])).toBe(true);
    expect(near([1, 0, 0], [1 + 1e-5, 0, 0])).toBe(true);
    expect(near([1, 0, 0], [1.01, 0, 0])).toBe(false);
  });

  test('rotateVec is right-handed about the axis', () => {
    expect(near(rotateVec([1, 0, 0], [0, 1, 0], Math.PI / 2), [0, 0, -1])).toBe(true);
    expect(near(rotateVec([0, 1, 0], [1, 0, 0], Math.PI / 2), [0, 0, 1])).toBe(true);
    expect(near(rotateVec([0, 0, 1], [0, 0, 1], 1.234), [0, 0, 1])).toBe(true);
    expect(near(rotateVec([1, 1, 0], [0, 0, 1], Math.PI), [-1, -1, 0])).toBe(true);
  });

  test('turnCount reduces modulo the order and counts reversed moves backwards', () => {
    expect(turnCount(move(0, 1), 4)).toBe(1);
    expect(turnCount(move(0, 1, true), 4)).toBe(3);
    expect(turnCount(move(0, 6), 4)).toBe(2);
    expect(turnCount(move(0, 3, true), 2)).toBe(1);
  });

  test('deriveOrbitStep derives a four-cycle and its inverse direction from positions', () => {
    const ring: Vec3[] = [[1, 0, 1], [1, 0, -1], [-1, 0, -1], [-1, 0, 1]];
    const model = {label: 'ring', count: 4, position: (slot: number) => ring[slot]!};
    const quarter = deriveOrbitStep(model, [0, 1, 0], Math.PI / 2);
    // +90° about Y sends +X to -Z: slot 0 (1,0,1) lands on (1,0,-1) = slot 1
    expect(quarter.fromSlot).toEqual([3, 0, 1, 2]);
    expect(quarter.moves).toEqual([true, true, true, true]);
    expect(deriveOrbitStep(model, [0, 1, 0], -Math.PI / 2).fromSlot).toEqual([1, 2, 3, 0]);
    const half = deriveOrbitStep(model, [0, 1, 0], Math.PI);
    expect(half.fromSlot).toEqual([2, 3, 0, 1]);
  });

  test('deriveOrbitStep honours `carries` and rejects turns that leave the slots', () => {
    const ring: Vec3[] = [[1, 0, 1], [1, 0, -1], [-1, 0, -1], [-1, 0, 1], [0, 3, 0]];
    const model = {label: 'ring', count: 5, position: (slot: number) => ring[slot]!, carries: (slot: number) => slot < 4};
    const step = deriveOrbitStep(model, [0, 1, 0], Math.PI / 2);
    expect(step.fromSlot).toEqual([3, 0, 1, 2, 4]);
    expect(step.moves).toEqual([true, true, true, true, false]);
    expect(() => deriveOrbitStep({...model, carries: undefined}, [1, 0, 0], Math.PI / 2)).toThrow();
  });

  test('stickerShift gives the twist of a corner and rejects a non-cyclic slot order', () => {
    // R turn (-90° about +X) carries U to B, F to U and R to R: UFR lands in URB with every sticker shifted by one place
    expect(stickerShift('UFR', 'URB', 3, [1, 0, 0], -Math.PI / 2, 'test')).toBe(1);
    // a sticker sent to a face the destination does not have is an error
    expect(() => stickerShift('UFR', 'DRF', 3, [1, 0, 0], -Math.PI / 2, 'test')).toThrow();
    expect(stickerShift('UFR', 'UFR', 3, [0, 1, 0], 0, 'test')).toBe(0);
    // the slot is listed in the opposite chirality: the same rotation cannot be a pure cyclic shift
    expect(() => stickerShift('UFR', 'URF', 3, [0, 1, 0], 0, 'test')).toThrow();
  });

  test('frameQuarterDelta counts quarter turns about the destination normal', () => {
    // a U-centre turned 90° about Y stays in place with its tangent rotated: one quarter in the clockwise direction
    expect(frameQuarterDelta([0, 0, -1], [0, 1, 0], [0, 0, -1], [0, 1, 0], -Math.PI / 2, 'test')).toBe(1);
    expect(frameQuarterDelta([0, 0, -1], [0, 1, 0], [0, 0, -1], [0, 1, 0], Math.PI, 'test')).toBe(2);
    expect(frameQuarterDelta([0, 0, -1], [0, 1, 0], [0, 0, -1], [0, 1, 0], 0, 'test')).toBe(0);
    expect(() => frameQuarterDelta([0, 0, -1], [0, 1, 0], [0, 0, -1], [0, 1, 0], 0.3, 'test')).toThrow();
  });

  test('applyOrbitSteps applies slot permutation and orientation modulo the width', () => {
    const state: PuzzleState = {A: {pieces: [0, 1, 2], orientation: [0, 0, 0]}, B: {pieces: [0, -1], orientation: [0, 0]}};
    const steps = {
      A: {fromSlot: [2, 0, 1], deltaOri: [1, 2, 0], moves: [true, true, true]},
      B: {fromSlot: [1, 0], deltaOri: [1, 1], moves: [true, true]},
    };
    const next = applyOrbitSteps(state, steps, {A: 3, B: 2});
    expect(next.A).toEqual({pieces: [2, 0, 1], orientation: [1, 2, 0]});
    // an empty slot (piece -1) carries no orientation
    expect(next.B).toEqual({pieces: [-1, 0], orientation: [0, 1]});
    const again = applyOrbitSteps(next, steps, {A: 3, B: 2});
    expect(again.A).toEqual({pieces: [1, 2, 0], orientation: [1, 0, 2]});
  });
});

describe('view-relative move mappers', () => {
  test('octahedral frames: every canonical view of a cube is an exact symmetry', () => {
    const cube = CUBE_2.families;
    for (const frame of Object.values(OCTAHEDRAL_FRAMES)) expect(isSymmetryFrame(cube, frame)).toBe(true);
    const mapper = createViewMapper(cube, 'octahedral');
    // from the right view, the view's front is the world's right: F is physically R, and R (view right) is physically B
    const F = index(CUBE_2, 'F'), R = index(CUBE_2, 'R'), U = index(CUBE_2, 'U'), D = index(CUBE_2, 'D');
    expect(mapper.map('right', move(F))).toEqual(move(R));
    expect(mapper.map('right', move(R))).toEqual(move(index(CUBE_2, 'B')));
    expect(mapper.map('back', move(F, 1, true))).toEqual(move(index(CUBE_2, 'B'), 1, true));
    expect(mapper.map('front', move(U, 2))).toEqual(move(U, 2));
    // the top view tips the cube forward: its front is the world's up
    expect(mapper.map('top', move(F))).toEqual(move(U));
    expect(mapper.map('bottom', move(F))).toEqual(move(D));
    // whole-puzzle rotations map to rotations, and a flipped axis reverses a quarter turn
    expect(mapper.map('bottom', move(index(CUBE_2, 'y')))).toEqual(move(index(CUBE_2, 'z')));
    expect(mapper.map('back', move(index(CUBE_2, 'x')))).toEqual(move(index(CUBE_2, 'x'), 1, true));
  });

  test('octahedral map and unmap are inverse for every view and family', () => {
    const mapper = createViewMapper(CUBE_2.families, 'octahedral');
    for (const view of Object.keys(OCTAHEDRAL_FRAMES))
      for (let family = 0; family < CUBE_2.families.length; family++)
        for (const reversed of [false, true]) {
          const m = move(family, 3, reversed);
          expect(mapper.unmap(view, mapper.map(view, m))).toEqual(m);
          expect(mapper.map(view, mapper.unmap(view, m))).toEqual(m);
        }
  });

  test('octahedral mapper agrees with the 3×3×3 conjugation on its shared family names', () => {
    const mapper = createViewMapper(MIXUP_FAMILIES, 'octahedral');
    // mixup families U R F D L B Uw Rw Fw Dw Lw Bw (0..11) sit at the same indexes as the 3×3×3 table
    for (const view of Object.keys(OCTAHEDRAL_FRAMES))
      for (let family = 0; family < 12; family++)
        for (const reversed of [false, true]) expect(mapper.map(view, move(family, 1, reversed))).toEqual(mapCubeMove(view, move(family, 1, reversed)));
  });

  test('dihedral frames: Y rotations and the X flip only, so top and bottom cannot swap an order-4 axis with an order-2 axis', () => {
    expect(DIHEDRAL_FRAMES.top).toEqual(DIHEDRAL_FRAMES.front);
    expect(isSymmetryFrame(DOMINO_FAMILIES, DIHEDRAL_FRAMES.bottom!)).toBe(true);
    for (const frame of Object.values(DIHEDRAL_FRAMES)) expect(isSymmetryFrame(DOMINO_FAMILIES, frame)).toBe(true);
    // the octahedral top frame would carry the order-4 U onto the order-2 F: not an exact symmetry
    expect(isSymmetryFrame(DOMINO_FAMILIES, OCTAHEDRAL_FRAMES.top!)).toBe(false);
    expect(isSymmetryFrame(DOMINO_FAMILIES, OCTAHEDRAL_FRAMES.bottom!)).toBe(false);
    expect(isSymmetryFrame(SUPER_FAMILIES, DIHEDRAL_FRAMES.bottom!)).toBe(true);
  });

  test('dihedral mapper conjugates through Y rotations and the X flip, and round-trips', () => {
    const mapper = createViewMapper(DOMINO_FAMILIES, 'dihedral');
    const at = (name: string) => DOMINO_FAMILIES.findIndex(f => f.name === name);
    expect(mapper.map('right', move(at('F')))).toEqual(move(at('R')));
    expect(mapper.map('top', move(at('U')))).toEqual(move(at('U')));
    expect(mapper.map('bottom', move(at('U')))).toEqual(move(at('D')));
    expect(mapper.map('bottom', move(at('y')))).toEqual(move(at('y'), 1, true));
    // half-turn families are their own inverse, so a flipped axis does not reverse them
    expect(mapper.map('bottom', move(at('F'), 1, true))).toEqual(move(at('B'), 1, true));
    for (const view of Object.keys(DIHEDRAL_FRAMES))
      for (let family = 0; family < DOMINO_FAMILIES.length; family++) {
        const m = move(family, 1, true);
        expect(mapper.unmap(view, mapper.map(view, m))).toEqual(m);
        expect(mapDominoMove(view, m)).toEqual(mapper.map(view, m));
        expect(unmapDominoMove(view, m)).toEqual(mapper.unmap(view, m));
      }
  });

  test("'auto' falls back to the identity frame where a view is not a symmetry of the cuboid", () => {
    const families = CUBOID_223.families;
    expect(isSymmetryFrame(families, Y_90)).toBe(false);
    expect(isSymmetryFrame(families, Y_180)).toBe(true);
    const mapper = createViewMapper(families, 'auto');
    expect(mapper.frameOf('right')).toEqual(mapper.frameOf('front'));
    expect(mapper.frameOf('back')).toEqual(Y_180);
    const F = index(CUBOID_223, 'F'), B = index(CUBOID_223, 'B');
    expect(mapper.map('right', move(F))).toEqual(move(F));
    expect(mapper.map('back', move(F))).toEqual(move(B));
    expect(mapper.unmap('back', move(B))).toEqual(move(F));
  });

  test('frameToWorld and frameToView are inverse', () => {
    for (const frame of Object.values(OCTAHEDRAL_FRAMES)) {
      const v: Vec3 = [1, 2, 3];
      expect(frameToView(frame, frameToWorld(frame, v))).toEqual(v);
    }
  });
});

describe('legality-preserving simplifier', () => {
  // toy bandaging on a 2×2×2: D may only turn while the whole puzzle is solved
  const U = index(CUBE_2, 'U'), D = index(CUBE_2, 'D'), R = index(CUBE_2, 'R'), F = index(CUBE_2, 'F');
  const checkMove = (state: PuzzleState, m: Move) =>
    m.family === D && turnCount(m, 4) !== 0 && !isSolved(CUBE_2, state) ? ({ok: false, reason: 'solved only'} as const) : ({ok: true} as const);
  const legal = createLegalSimplifier({
    families: CUBE_2.families, solved: CUBE_2.solved, checkMove, applyUnchecked: CUBE_2.applyMove,
  });

  test('merges and cancels playable sequences like the generic simplifier', () => {
    expect(legal.simplify([move(R), move(R)])).toEqual([move(R, 2)]);
    expect(legal.simplify([move(F), move(F, 1, true)])).toEqual([]);
    // D turns only from solved, so D D3 is not playable and comes back unchanged
    expect(legal.simplify([move(D), move(D, 3)])).toEqual([move(D), move(D, 3)]);
    expect(legal.simplify([move(D), move(D, 3, true)])).toEqual([move(D), move(D, 3, true)]);
  });

  test('keeps the input order when the commuting reduction would change legality', () => {
    // D then U is playable (D turns from solved); reordered to U D it would be blocked, so it must stay D U
    const input = [move(D), move(U)];
    expect(legal.firstBlocked(input, CUBE_2.solved)).toBeNull();
    expect(legal.firstBlocked([move(U), move(D)], CUBE_2.solved)).toEqual({index: 1, reason: 'solved only'});
    expect(createSimplifier(CUBE_2.families)(input)).toEqual([move(U), move(D)]);
    expect(legal.simplify(input)).toEqual(input);
  });

  test('returns an unplayable sequence unchanged', () => {
    const input = [move(U), move(D), move(D)];
    expect(legal.firstBlocked(input, CUBE_2.solved)?.index).toBe(1);
    expect(legal.simplify(input)).toEqual(input);
  });

  test('every accepted result reaches the same final state and stays playable', () => {
    const pool = [U, D, R, F];
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    for (let trial = 0; trial < 60; trial++) {
      const moves = Array.from({length: 8}, () => move(pool[next() % pool.length]!, 1 + (next() % 3), next() % 2 === 0));
      const out = legal.simplify(moves);
      if (legal.firstBlocked(moves, CUBE_2.solved)) {
        expect(out).toEqual(moves);
        continue;
      }
      expect(legal.firstBlocked(out, CUBE_2.solved)).toBeNull();
      expect(orbitStatesEqual(legal.applyAll(CUBE_2.solved, out), legal.applyAll(CUBE_2.solved, moves))).toBe(true);
      expect(out.length).toBeLessThanOrEqual(moves.length);
    }
  });

  test('matches the generic result when nothing is bandaged', () => {
    const free = createLegalSimplifier({families: CUBE_2.families, solved: CUBE_2.solved, checkMove: () => ({ok: true}), applyUnchecked: CUBE_2.applyMove});
    const input = [move(R), move(U), move(U, 3), move(R, 3, true), move(F)];
    expect(free.simplify(input)).toEqual(createSimplifier(CUBE_2.families)(input));
    // the 3×3×3 simplifier agrees on pure face turns of the shared quarter-turn families too
    expect(simplifyMoves([move(2), move(2)]).length).toBe(1);
  });
});

describe('createCuboidPuzzle', () => {
  test('rejects degenerate dimensions', () => {
    expect(() => createCuboidPuzzle(1, 2, 2)).toThrow(RangeError);
    expect(() => createCuboidPuzzle(2, 2.5, 2)).toThrow(RangeError);
  });

  test('2×2×2 has eight corners, nine families and quarter-turn faces', () => {
    expect(CUBE_2.orbits.map(o => [o.name, o.count])).toEqual([['CORNERS', 8]]);
    expect(CUBE_2.pieces).toHaveLength(8);
    expect(CUBE_2.families.map(f => f.name)).toEqual(['U', 'D', 'R', 'L', 'F', 'B', 'x', 'y', 'z']);
    expect(CUBE_2.families.every(f => f.order === 4)).toBe(true);
    expect(CUBE_2.definition.id).toBe('2x2x2');
    expect(CUBE_2.definition.name).toBe('2×2×2');
    expect(CUBE_2.halfExtents).toEqual([1, 1, 1]);
    expect(CUBE_2.definition.legalMoves.map(m => m.id)).toContain('U2');
  });

  test('2×2×3 mixes quarter turns about the square axis with half turns about the others', () => {
    // dimensions are x × y × z: the 2×2 cross-section is perpendicular to z, so F, B and z are quarter turns
    const order = Object.fromEntries(CUBOID_223.families.map(f => [f.name, f.order]));
    expect(order).toMatchObject({F: 4, B: 4, z: 4, U: 2, D: 2, R: 2, L: 2, x: 2, y: 2, S: 4});
    expect(CUBOID_223.families.map(f => f.name)).toEqual(['U', 'D', 'R', 'L', 'F', 'B', 'Fw', 'Bw', 'S', 'x', 'y', 'z']);
    expect(CUBOID_223.orbits.map(o => [o.name, o.kind, o.count])).toEqual([['CORNERS', 'corner', 8], ['EDGES', 'edge', 4]]);
    expect(CUBOID_223.halfExtents).toEqual([1, 1, 1.5]);
    const ids = CUBOID_223.definition.legalMoves.map(m => m.id);
    expect(ids).toContain('U2');
    expect(ids).toContain('F');
    expect(ids).toContain('F2');
    expect(CUBOID_223.definition.legalMoves.find(m => m.id === 'U2')).toMatchObject({amount: 1, order: 2});
  });

  test('every family has the order it declares and every turn is exactly inverted', () => {
    for (const puzzle of [CUBE_2, CUBOID_223, createCuboidPuzzle(3, 3, 3), createCuboidPuzzle(2, 3, 2), createCuboidPuzzle(4, 4, 4)]) {
      puzzle.families.forEach((f, family) => {
        let state = puzzle.solved;
        for (let turn = 1; turn <= f.order; turn++) {
          state = puzzle.applyMove(state, move(family));
          expect(isSolved(puzzle, state)).toBe(turn === f.order);
        }
        expect(isSolved(puzzle, puzzle.definition.applyMoves(puzzle.solved, [move(family), move(family, 1, true)]))).toBe(true);
      });
    }
  });

  test('turns about one axis commute, turns about different axes do not (2×2×2)', () => {
    const state = (notation: string) => play(CUBE_2, notation);
    expect(orbitStatesEqual(state('U D'), state('D U'))).toBe(true);
    expect(orbitStatesEqual(state('R L2'), state('L2 R'))).toBe(true);
    expect(orbitStatesEqual(state('R U'), state('U R'))).toBe(false);
  });

  test('whole-puzzle rotations equal turning both ends together', () => {
    expect(orbitStatesEqual(play(CUBE_2, 'y'), play(CUBE_2, "U D'"))).toBe(true);
    expect(orbitStatesEqual(play(CUBE_2, 'x'), play(CUBE_2, "R L'"))).toBe(true);
    expect(orbitStatesEqual(play(CUBE_2, "z'"), play(CUBE_2, "F' B"))).toBe(true);
  });

  test('known identities: sexy move has order 6 and inversion round-trips', () => {
    expect(orderOf(CUBE_2, "R U R' U'")).toBe(6);
    expect(orderOf(CUBE_2, 'R U')).toBe(15);
    const moves = 'R U F2 L\' B D R2 U\''.split(' ').map(token => {
      const reversed = token.endsWith("'");
      const m = /^(\d*\D+)(\d*)$/.exec(reversed ? token.slice(0, -1) : token)!;
      return move(index(CUBE_2, m[1]!), m[2] ? Number(m[2]) : 1, reversed);
    });
    expect(isSolved(CUBE_2, CUBE_2.definition.applyMoves(CUBE_2.solved, [...moves, ...invert(moves)]))).toBe(true);
  });

  test('2×2×3 identities: half-turn U, order of F, and the middle slice follows F', () => {
    expect(orderOf(CUBOID_223, 'U')).toBe(2);
    expect(orderOf(CUBOID_223, 'F')).toBe(4);
    // F, S and B' turn the same way about z, so together they are the whole-puzzle rotation z (S follows F)
    expect(orbitStatesEqual(play(CUBOID_223, 'z'), play(CUBOID_223, "F B' S"))).toBe(true);
    expect(orbitStatesEqual(play(CUBOID_223, 'z'), play(CUBOID_223, 'F B'))).toBe(false);
  });

  test('orientation invariants hold after a long walk (corner twist sum is 0 mod 3, edge flip sum is 0 mod 2)', () => {
    for (const puzzle of [CUBE_2, createCuboidPuzzle(3, 3, 3), CUBOID_223]) {
      let seed = 11;
      const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
      let state = puzzle.solved;
      for (let i = 0; i < 80; i++) state = puzzle.applyMove(state, move(next() % puzzle.families.length, 1 + (next() % 3), next() % 2 === 0));
      for (const orbit of puzzle.orbits) {
        const data = state[orbit.name]!;
        expect([...data.pieces].sort((a, b) => a - b)).toEqual(Array.from({length: orbit.count}, (_, i) => i));
        if (orbit.kind !== 'center') expect(data.orientation.reduce((a, b) => a + b, 0) % orbit.orientationWidth).toBe(0);
      }
    }
  });

  test('analysis reports cycles and twists exactly', () => {
    const analyze = (notation: string) => CUBE_2.definition.analyzeEffect(play(CUBE_2, notation));
    expect(analyze("U U'").identity).toBe(true);
    const u = analyze('U');
    expect(u.identity).toBe(false);
    expect(u.cycles).toHaveLength(1);
    expect(u.cycles[0]!.cycle).toHaveLength(4);
    expect(u.orientationChanges).toHaveLength(0);
    const r = analyze('R');
    expect(r.cycles[0]!.cycle).toHaveLength(4);
    expect(r.orientationChanges.length).toBe(4);
    expect(r.orientationChanges.every(e => e.kind === 'corner' && e.change !== 'none')).toBe(true);
  });

  test('3×3×3-style generation: centres, edges and corners in separate orbits with correct counts', () => {
    const cube3 = createCuboidPuzzle(3, 3, 3);
    expect(cube3.orbits.map(o => [o.name, o.count])).toEqual([['CORNERS', 8], ['EDGES', 12], ['CENTERS', 6]]);
    expect(cube3.families.map(f => f.name)).toEqual(['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw', 'M', 'E', 'S', 'x', 'y', 'z']);
    expect(orderOf(cube3, "R U R' U'")).toBe(6);
    // pieces return after 105 but the rotating centres need 420
    expect(orderOf(cube3, 'R U')).toBe(420);
    // M follows L: a slice plus both faces turned together is a whole-puzzle rotation
    expect(orbitStatesEqual(play(cube3, "R L' M'"), play(cube3, 'x'))).toBe(true);
    expect(orbitStatesEqual(play(cube3, 'Uw'), play(cube3, "U E'"))).toBe(true);
  });

  test('4×4×4 has several orbits per kind and an exact group of face turns', () => {
    const cube4 = createCuboidPuzzle(4, 4, 4);
    const counts = Object.fromEntries(cube4.orbits.map(o => [o.name, o.count]));
    expect(cube4.pieces).toHaveLength(56);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(56);
    expect(counts.CORNERS).toBe(8);
    expect(orderOf(cube4, "R U R' U'")).toBe(6);
    // a wide turn is its own family, not the same as the face turn
    expect(orbitStatesEqual(play(cube4, 'Rw'), play(cube4, 'R'))).toBe(false);
  });

  test('wires definition fields the registry and workspace rely on', () => {
    const d = CUBOID_223.definition;
    expect(d.familyCount).toBe(CUBOID_223.families.length);
    expect(d.familyOrder(index(CUBOID_223, 'U'))).toBe(2);
    expect(d.familyOrder(index(CUBOID_223, 'F'))).toBe(4);
    expect(d.defaultPrimitives.find(p => p.symbol === 'U')).toEqual({symbol: 'U', move: 'U2'});
    expect(d.checkMove).toBeUndefined();
    expect(d.mapMoveForView('back', move(index(CUBOID_223, 'F')))).toEqual(move(index(CUBOID_223, 'B')));
    expect(d.unmapMoveForView('back', move(index(CUBOID_223, 'B')))).toEqual(move(index(CUBOID_223, 'F')));
    expect(d.simplifyMoves([move(index(CUBOID_223, 'F')), move(index(CUBOID_223, 'F'), 3)])).toEqual([]);
    const sticker = d.describeSticker(`${CUBOID_223.pieces[0]!.id}/${CUBOID_223.pieces[0]!.faces[0]}`);
    expect(sticker?.colorHex).toMatch(/^#[0-9a-f]{6}$/);
    expect(d.describeSticker('CORNERS:0/Q')).toBeNull();
    expect(() => d.createRenderer({} as never)).toThrow('no renderer registered for 2x2x3');
    const registered: unknown[] = [];
    CUBOID_223.setRenderer(options => (registered.push(options), {} as never));
    d.createRenderer({container: null} as never);
    expect(registered).toHaveLength(1);
  });

  test('turn data is plain data for the renderer', () => {
    expect(CUBE_2.turnData(index(CUBE_2, 'U'))).toEqual({axis: [0, 1, 0], layers: [0.5], sign: -1, stepAngle: Math.PI / 2});
    expect(CUBOID_223.turnData(index(CUBOID_223, 'U'))?.stepAngle).toBe(Math.PI);
    expect(CUBE_2.turnData(99)).toBeUndefined();
  });

  test('building puzzles does not register anything in the app catalog', () => {
    expect(getPuzzle('10x10x10')).toBeUndefined();
    expect(getPuzzle('3x4x6')).toBeUndefined();
    expect(PUZZLES.length).toBe(4 + D.CUBOID_CATALOG.length + 2 + D.BANDAGED_3X3_CATALOG.length); // + the shape-shifting 2×3×4 and 3×4×5 and the bandaged presets
  });
});

describe('server-safe domain boundary', () => {
  test('no module under src/domain imports Three.js, the renderer or browser APIs', () => {
    const dir = join(import.meta.dir, '../../src/domain');
    for (const file of readdirSync(dir).filter(f => f.endsWith('.ts'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      expect(source).not.toMatch(/from ['"]three['"]/);
      expect(source).not.toMatch(/from ['"]\.\.\/renderer/);
      expect(source).not.toMatch(/\b(document|window)\./);
    }
  });
});

describe('merge-only fallback under bandaged legality', () => {
  const CUBE = createCuboidPuzzle(2, 2, 2);
  const U = index(CUBE, 'U'), D = index(CUBE, 'D');
  const legal = createLegalSimplifier({
    families: CUBE.families, solved: CUBE.solved, applyUnchecked: CUBE.applyMove,
    // D only turns from solved, so commuting D past U would be illegal
    checkMove: (state, m) => (m.family === D && !isSolved(CUBE, state) ? {ok: false, reason: 'solved only'} : {ok: true}),
  });

  test('adjacent same-family turns still merge when commuting is not allowed', () => {
    expect(legal.simplify([move(D), move(U), move(U)])).toEqual([move(D), move(U, 2)]);
    expect(legal.simplify([move(D), move(U), move(U, 1, true)])).toEqual([move(D)]);
  });
});

describe('big-cube layer notation', () => {
  const CUBE_6 = createCuboidPuzzle(6, 6, 6);
  const d = CUBE_6.definition;

  test('6×6×6 names wide and single inner layers up to half the size', () => {
    for (const n of ['Uw', '3Uw', '3Dw', '3Rw', '3Lw', '3Fw', '3Bw', '2U', '3U', '2D', '3D']) expect(CUBE_6.families.some(f => f.name === n)).toBe(true);
    for (const n of ['4Uw', '4U', '2Uw', '1U']) expect(CUBE_6.families.some(f => f.name === n)).toBe(false);
    expect(CUBE_6.families.every(f => /^[1-9]?\p{L}+$/u.test(f.name))).toBe(true);
    expect(CUBE_6.families[index(CUBE_6, '3Uw')]!.layers).toEqual([2.5, 1.5, 0.5]);
    expect(CUBE_6.families[index(CUBE_6, '3Dw')]!.layers).toEqual([-2.5, -1.5, -0.5]);
    expect(CUBE_6.families[index(CUBE_6, '2U')]!.layers).toEqual([1.5]);
    expect(CUBE_6.families[index(CUBE_6, '3D')]!.layers).toEqual([-0.5]);
  });

  test('every layer on each axis is reached by some turn family', () => {
    for (const axis of [0, 1, 2]) {
      const reached = new Set(CUBE_6.families.filter(f => f.axisIndex === axis && f.group !== 'rotation').flatMap(f => [...f.layers]));
      expect([...reached].sort()).toEqual([-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(String).sort().map(Number));
    }
  });

  test('layer-prefixed turns parse, execute, have order 4 and format back', () => {
    const catalog = D.buildCatalog(d, d.defaultPrimitives);
    const result = D.compileLibrary([D.composerSource('a', "3Uw 3Dw2 3Rw' 2U 3R2 2F'")], 'a', {catalog});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const real = D.resolveWorkspaceMoves(d, d.defaultPrimitives, d.defaultView, result.moves);
    expect(real.map(m => D.formatPhysicalMove(d, d.defaultPrimitives, d.defaultView, m)).join(' ')).toBe("3Uw 3Dw2 3Rw' 2U 3R2 2F'");
    expect(isSolved(CUBE_6, d.applyMoves(CUBE_6.solved, real))).toBe(false);
    expect(orderOf(CUBE_6, '3Uw')).toBe(4);
    expect(orderOf(CUBE_6, '2U')).toBe(4);
    // a wide turn is the outer face plus each inner layer
    expect(orbitStatesEqual(play(CUBE_6, '3Uw'), play(CUBE_6, 'U 2U 3U'))).toBe(true);
    expect(orbitStatesEqual(play(CUBE_6, 'Uw'), play(CUBE_6, 'U 2U'))).toBe(true);
    expect(isSolved(CUBE_6, play(CUBE_6, "3Uw Uw'"))).toBe(false);
  });
});

describe('4×4×4 and 2×2×3', () => {
  const C4 = D.CUBOID_4X4X4, C223 = D.CUBOID_2X2X3;

  test('4×4×4 has inner slices, wide turns and no middle slice', () => {
    for (const n of ['2R', '2L', '2U', '2D', '2F', '2B', 'Rw', 'Uw']) expect(C4.families.some(f => f.name === n)).toBe(true);
    for (const n of ['3R', '3Rw', 'M', 'E', 'S']) expect(C4.families.some(f => f.name === n)).toBe(false);
    expect(orbitStatesEqual(play(C4, 'Rw'), play(C4, 'R 2R'))).toBe(true);
    expect(orbitStatesEqual(play(C4, "Rw Lw'"), play(C4, 'x'))).toBe(true);
    expect(orderOf(C4, '2R')).toBe(4);
    expect(isSolved(C4, play(C4, "2R 2U 2R' 2U'"))).toBe(false);
  });

  test('2×2×3 stands upright: quarter turns on U, D and y, half turns on the sides', () => {
    expect(getPuzzle('2x2x3')).toBe(C223.definition);
    expect(C223.definition.name).toBe('2×2×3');
    for (const n of ['U', 'D', 'y', 'E']) expect(C223.families[index(C223, n)]!.order).toBe(4);
    for (const n of ['R', 'L', 'F', 'B', 'x', 'z']) expect(C223.families[index(C223, n)]!.order).toBe(2);
    expect(orderOf(C223, 'U')).toBe(4);
    expect(orderOf(C223, 'R')).toBe(2);
  });
});

describe('2×2×2, 5×5×5 and 3×3×4', () => {
  const has = (p: CuboidPuzzle, n: string) => p.families.some(f => f.name === n);

  test('2×2×2 has only faces and rotations', () => {
    const P = D.CUBOID_2X2X2;
    expect(getPuzzle('2x2x2')).toBe(P.definition);
    for (const n of ['Uw', '2U', 'M']) expect(has(P, n)).toBe(false);
    expect(orderOf(P, "R U R' U'")).toBe(6);
  });

  test('5×5×5 has wide turns, single inner layers and middle slices', () => {
    const P = D.CUBOID_5X5X5;
    for (const n of ['Rw', '2R', '2L', 'M', 'E', 'S']) expect(has(P, n)).toBe(true);
    for (const n of ['3R', '3Rw']) expect(has(P, n)).toBe(false);
    expect(orbitStatesEqual(play(P, 'Rw'), play(P, 'R 2R'))).toBe(true);
    expect(orbitStatesEqual(play(P, "R 2R M' 2L' L'"), play(P, 'x'))).toBe(true);
  });

  test('3×3×4 stands upright: quarter turns on U, D and y, half turns on the sides', () => {
    const P = D.CUBOID_3X3X4;
    expect(getPuzzle('3x3x4')).toBe(P.definition);
    for (const n of ['U', 'D', 'y', 'Uw', '2U']) expect(P.families[index(P, n)]!.order).toBe(4);
    for (const n of ['R', 'F', 'M', 'S', 'x', 'z']) expect(P.families[index(P, n)]!.order).toBe(2);
    expect(has(P, 'E')).toBe(false);
  });
});

describe('cuboid catalog', () => {
  test('every catalog puzzle is registered once with an n×n×n or a×b×c id and name', () => {
    const ids = D.CUBOID_CATALOG.map(p => p.definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(9);
    for (const p of D.CUBOID_CATALOG) {
      expect(getPuzzle(p.definition.id)).toBe(p.definition);
      expect(p.definition.name).toBe(p.definition.id.replaceAll('x', '×'));
    }
  });

  test('the catalog holds no cuboid whose real puzzle shape-shifts; 2×3×4 and 3×4×5 are built by the box-piece model instead', () => {
    for (const id of ['2x2x4', '3x3x5']) expect(getPuzzle(id)).toBeUndefined();
    expect(D.CUBOID_CATALOG.some(p => p.definition.id === '2x3x4')).toBe(false);
    expect(D.CUBOID_CATALOG.some(p => p.definition.id === '3x4x5')).toBe(false);
    expect(getPuzzle('2x3x4')).toBe(D.BOX_2X3X4.definition);
    expect(getPuzzle('3x4x5')).toBe(D.BOX_3X4X5.definition);
  });
});
