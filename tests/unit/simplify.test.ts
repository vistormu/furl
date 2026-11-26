import {describe, expect, test} from 'bun:test';
import {applyMoves, compileComposerText, CUBE_3X3_FAMILIES, formatMoves, SOLVED_3X3, statesEqual, type Move} from '../../src/domain/index.ts';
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
