import {describe, expect, test} from 'bun:test';
import {applyMoves, compileComposerText, CUBE_3X3_FAMILIES, expandVirtualMoves, formatMoves, getPuzzle, invertMoves, orbitStatesEqual, PUZZLES, SOLVED_3X3, statesEqual, validateMoves, type Move, type SimplifyMode} from '../../src/domain/index.ts';
import {simplifyMoves} from '../../src/domain/simplify.ts';

const moves = (text: string): Move[] => {
  const result = compileComposerText(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.moves;
};
const simplified = (text: string) => formatMoves(simplifyMoves(moves(text)));

describe('algebraic simplifier', () => {
  test('cancels and merges turns of one family', () => {
    expect(simplified("R R'")).toBe('');
    expect(simplified('R R')).toBe('R2');
    expect(simplified('R R R')).toBe("R'");
    expect(simplified("R' R'")).toBe('R2');
    expect(simplified('R2 R2')).toBe('');
    expect(simplified("R2 R2'")).toBe('');
    expect(simplified('R R R R')).toBe('');
    expect(simplified('R2 R')).toBe("R'");
    expect(simplified("R2' R'")).toBe('R');
    expect(simplified('R4')).toBe('');
    expect(simplified('R5')).toBe('R');
    expect(simplified("R2'")).toBe('R2');
  });

  test('commutes parallel layers to expose cancellations', () => {
    expect(simplified("R L R'")).toBe('L');
    expect(simplified("R L R' L'")).toBe('');
    expect(simplified("R U U' R'")).toBe('');
    expect(simplified("R M R'")).toBe('M');
    expect(simplified("x R x'")).toBe('R');
    expect(simplified("U D U'")).toBe('D');
    expect(simplified("F B F'")).toBe('B');
  });

  test('never reorders turns on different axes', () => {
    expect(simplified("R U R'")).toBe("R U R'");
    expect(simplified('R U R U')).toBe('R U R U');
  });

  test('keeps unknown families untouched', () => {
    const unknown: Move[] = [{family: 99, amount: 1, reversed: false}, {family: 99, amount: 1, reversed: true}];
    expect(simplifyMoves(unknown)).toEqual(unknown);
  });

  test('empty input', () => expect(simplifyMoves([])).toEqual([]));
});

function random(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

describe('exact state preservation', () => {
  test('300 random sequences over all 18 families keep the exact state and are idempotent', () => {
    const next = random(20260101);
    for (let n = 0; n < 300; n++) {
      const length = Math.floor(next() * 24);
      const input: Move[] = Array.from({length}, () => ({
        family: Math.floor(next() * CUBE_3X3_FAMILIES.length),
        amount: 1 + Math.floor(next() * 5),
        reversed: next() < 0.5,
      }));
      const out = simplifyMoves(input);
      expect(statesEqual(applyMoves(SOLVED_3X3, out), applyMoves(SOLVED_3X3, input))).toBe(true);
      expect(simplifyMoves(out)).toEqual(out);
      expect(out.length).toBeLessThanOrEqual(input.length);
    }
  });

  test('sequences built from same-axis families reduce and keep the state', () => {
    const next = random(7);
    for (let n = 0; n < 200; n++) {
      const axis = [[1, 4, 7, 10, 12, 15], [0, 3, 6, 9, 13, 16], [2, 5, 8, 11, 14, 17]][Math.floor(next() * 3)]!;
      const input: Move[] = Array.from({length: 12}, () => ({family: axis[Math.floor(next() * 6)]!, amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5}));
      const out = simplifyMoves(input);
      expect(out.length).toBeLessThanOrEqual(6);
      expect(statesEqual(applyMoves(SOLVED_3X3, out), applyMoves(SOLVED_3X3, input))).toBe(true);
    }
  });
});

// The six expanded algorithms from the Pocket Cube workspace that prompted issue 0045.
const pocketCases = [
  ["L1", 19, 15,
    "L B' U' B L' B' L U B L' y' x' B' L U B L' x y"],
  ["L2", 23, 15,
    "x y L B' U' B L' y' x' x y B' L U B L' y' x' B' L U B L'"],
  ["edge-3-and-orientation", 38, 29,
    "L B' U' B L' B' L U B L' y' x' B' L U B L' x y B' L U L' B L B' U' L' B y z L B' U' L' B z' y'"],
  ["corner-2-orientation", 46, 30,
    "x y L B' U' B L' y' x' x y B' L U B L' y' x' B' L U B L' z' y' B' L U L' B y z z' y' L B' U' L' B y z L B' U' L' B"],
  ["corner-edge-2-2", 37, 25,
    "L B' U' L' B x y L B' U' L' B y' x' y' x' L B' U' B L' x y x y B' L U B L' y' x' L B' U B L'"],
  ["edge-flip-2", 80, 58,
    "L B' U' B L' B' L U B L' y' x' B' L U B L' x y B' L U L' B L B' U' L' B y z L B' U' L' B z' y' x y y z B' L U B L' z' y' B' L U B L' B' L U' L' B y' x' L B' U' L' B x y L B' U' L' B L B' U B L' y' x'"],
] as const;

const modes: readonly SimplifyMode[] = ['keep-rotations', 'drop-rotations'];
const pocket = getPuzzle('pocket-cube')!;

for (const [name, before, after, text] of pocketCases) {
  test(`pocket cube ${name} drops rotations from ${before} to ${after} turns`, () => {
    const input = moves(text);
    expect(input).toHaveLength(before);
    const result = pocket.simplifyMoves(input, 'drop-rotations');
    expect(result).toHaveLength(after);
    expect(pocket.applyMoves(pocket.solvedState(), result)).toEqual(pocket.applyMoves(pocket.solvedState(), input));
  });
}

test('rotation words stay together and conjugated boundary moves merge', () => {
  for (const [text, expected] of [
    ["y' x' L", "y' x' L"],
    ["y' x' y' x'", 'x y'],
    ['x y x y', "y' x'"],
    ["L' x y B'", 'x y B2'],
    ["L' x y B", 'x y'],
    ["L' x y B y' x' L", 'L'],
  ]) expect(formatMoves(pocket.simplifyMoves(moves(text!), 'keep-rotations'))).toBe(expected!);
  expect(formatMoves(pocket.simplifyMoves(moves("L' x y B'"), 'drop-rotations'))).toBe('L2 x y');
});

test('layer angles combine wide turns, slices, faces and rotations', () => {
  for (const mode of modes) {
    for (const [text, expected] of [
      ["Rw R'", "M'"], ["R L' M'", 'x'], ["Rw L'", 'x'], ["Uw D'", 'y'],
    ]) expect(formatMoves(simplifyMoves(moves(text!), mode))).toBe(expected!);
    expect(formatMoves(simplifyMoves(moves("R L' M"), mode))).toBe("M2 x"); // M follows L.
  }
});

for (const puzzle of PUZZLES) {
  test(`${puzzle.id}: both modes preserve exact state, legality, length and idempotence`, () => {
    const next = random(44801);
    const legal = expandVirtualMoves(puzzle, puzzle.legalMoves.map(({family, amount}) => ({family, amount, reversed: false})));
    const solved = puzzle.solvedState();
    for (let trial = 0; trial < 32; trial++) {
      let state = solved;
      const input: Move[] = [];
      const length = 8 + Math.floor(next() * 22);
      for (let i = 0; i < length; i++) {
        const available = puzzle.checkMove ? legal.filter(turn => puzzle.checkMove!(state, turn).ok) : legal;
        const turn = available[Math.floor(next() * available.length)]!;
        const pair = next() < 0.3 ? [turn, ...invertMoves([turn])] : [turn];
        input.push(...pair);
        state = puzzle.applyMoves(state, pair);
      }
      for (const mode of modes) {
        const out = puzzle.simplifyMoves(input, mode);
        expect(out.length).toBeLessThanOrEqual(input.length);
        expect(validateMoves(puzzle, out).ok).toBe(true);
        expect(orbitStatesEqual(puzzle.applyMoves(solved, out), state)).toBe(true);
        expect(puzzle.simplifyMoves(out, mode)).toEqual(out);
      }
    }
  });
}

test('legal rewrites can start from the post-setup state', () => {
  const input = moves("U U'");
  const start = pocket.applyMoves(pocket.solvedState(), moves("L B'"));
  expect(pocket.simplifyMoves(input, 'drop-rotations')).toEqual(input);
  for (const mode of modes) expect(pocket.simplifyMoves(input, mode, start)).toEqual([]);
});

test('all legal whole-puzzle rotations have a shortest word of at most two turns', () => {
  for (const [id, size] of [['3x3x3', 24], ['2x2x3', 8], ['3x3x2', 8], ['2x3x4', 4]] as const) {
    const puzzle = getPuzzle(id)!;
    const solved = puzzle.solvedState();
    const clockwise = expandVirtualMoves(puzzle, puzzle.legalMoves.filter(move => /^[xyz]2?$/.test(move.id))
      .map(({family, amount}) => ({family, amount, reversed: false})));
    const turns = [...clockwise, ...invertMoves(clockwise)];
    const stateKey = (word: readonly Move[]) => JSON.stringify(puzzle.applyMoves(solved, word));
    const shortest = new Map<string, number>();
    const words = [[], ...turns.map(a => [a]), ...turns.flatMap(a => turns.map(b => [a, b]))];
    for (const word of words) {
      const key = stateKey(word);
      if (!shortest.has(key)) shortest.set(key, word.length);
    }
    expect(shortest.size).toBe(size);
    for (const word of words) for (const turn of turns) {
      const run = [...word, turn];
      const key = stateKey(run);
      for (const mode of modes) {
        const out = puzzle.simplifyMoves(run, mode);
        expect(out.length).toBe(shortest.get(key)!);
        expect(stateKey(out)).toBe(key);
      }
    }
  }
});
