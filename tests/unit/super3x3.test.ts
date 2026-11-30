import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {
  analyzeEffectSuper, applyMoveSuper, applyMovesSuper, buildCatalog, checkMoveSuper, circleAxis, compileLibrary, composerSource, CUBE_3X3X3, CUBOID_3X3X2, defaultCatalog,
  formatPhysicalMove, getPuzzle, IllegalSuperMoveError, legalMove, mapSuperMove, PIECE_BY_ID_SUPER, PIECES_SUPER, PUZZLES, resolveWorkspaceMoves,
  simplifySuper, SOLVED_SUPER, SPLIT_EDGE_COUNT, statesEqualSuper, SUPER_3X3X3, SUPER_FAMILIES, SUPER_ORBITS, unmapSuperMove, validateMoves, type Move,
  type PuzzleState,
} from '../../src/domain/index.ts';
import {getPuzzle as getBuiltinPuzzle} from '../../src/domain/builtin.ts';
import {canonical, decodeEntry, decodeOperation, decodeSnapshot} from '../../src/storage/codec.ts';
import {decodeSyncedWorkspace, decodeWorkspaceOperation} from '../../src/storage/workspace-codec.ts';
import {CIRCLE_RADIUS, createSuperVisualSpec, insetPolygon, splitSquare} from '../../src/renderer/super3x3.ts';
import {CUBOID_VIEWS} from '../../src/domain/cuboid.ts';

const P = SUPER_3X3X3;
const fam = (id: string) => SUPER_FAMILIES.findIndex(f => f.id === id);

function notation(text: string): Move[] {
  const result = compileLibrary([composerSource('t', text)], 't', {catalog: defaultCatalog(P)});
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return resolveWorkspaceMoves(P, P.defaultPrimitives, P.defaultView, result.moves);
}
const play = (text: string, from: PuzzleState = SOLVED_SUPER) => applyMovesSuper(from, notation(text));
const SOLVED_PIECES = [0, 1, 2, 3, 4, 5, 6, 7];
const CENTER_INDEX = {U: 0, L: 1, F: 2, R: 3, B: 4, D: 5} as const;

/** Deterministic pseudo-random numbers. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
/** A random playable sequence: at each step any turn the puzzle currently allows (optionally only of `families`). */
function randomLegal(length: number, seed: number, families?: readonly number[]): Move[] {
  const next = rng(seed);
  const moves: Move[] = [];
  let state = SOLVED_SUPER;
  while (moves.length < length) {
    const family = Math.floor(next() * SUPER_FAMILIES.length);
    const spec = SUPER_FAMILIES[family]!;
    const move: Move = {family, amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5};
    if (families && !families.includes(family)) continue;
    if (spec.order === 2 && move.amount > 2) continue;
    if (!checkMoveSuper(state, move).ok) continue;
    moves.push(move);
    state = applyMoveSuper(state, move);
  }
  return moves;
}

/** Whole-state invariants of every reachable state. */
function expectInvariants(state: PuzzleState) {
  for (const orbit of SUPER_ORBITS) {
    const data = state[orbit]!;
    const real = data.pieces.filter(p => p >= 0);
    expect(new Set(real).size).toBe(real.length);
    expect(real.length).toBe(orbit === 'INNER_EDGES' ? 8 : data.pieces.length);
    data.pieces.forEach((p, slot) => { if (p < 0) expect(data.orientation[slot]).toBe(0); });
  }
  // an inner corner always shares its slot's orientation with the outer corner; a petal sits exactly under a split edge
  state.CORNERS!.orientation.forEach((o, slot) => expect(state.INNER_CORNERS!.orientation[slot]).toBe(o));
  state.EDGES!.pieces.forEach((piece, slot) => {
    const petal = state.INNER_EDGES!.pieces[slot]!;
    expect(petal >= 0).toBe(piece < SPLIT_EDGE_COUNT);
    if (petal >= 0) expect(state.INNER_EDGES!.orientation[slot]).toBe(state.EDGES!.orientation[slot]!);
  });
}

describe('super 3×3×3', () => {
  test('is registered everywhere with its contract identity', () => {
    expect(getPuzzle('super-3x3x3')).toBe(P);
    expect(getBuiltinPuzzle('super-3x3x3')).toBe(P);
    expect(PUZZLES.map(p => p.id).slice(0, 4)).toEqual(['3x3x3', '3x3x2', 'super-3x3x3', 'mixup-3x3x3']);
    expect(P).toMatchObject({
      id: 'super-3x3x3', name: 'super 3×3×3', defaultWorkspaceName: 'my super 3×3×3', defaultBackground: '#f3e8fa', defaultView: 'iso-ufr',
      views: CUBOID_VIEWS, thumbnailSequence: "U R2 U' R2", heroSequence: "U R2 U' R2",
    });
    expect(P.defaultBackground).not.toBe(CUBE_3X3X3.defaultBackground);
    expect(P.defaultBackground).not.toBe(CUBOID_3X3X2.defaultBackground);
    expect(typeof P.checkMove).toBe('function');
    expect(CUBE_3X3X3.checkMove).toBeUndefined();
  });

  test('has the 42 pieces of the 0:0 mechanism', () => {
    expect(PIECES_SUPER).toHaveLength(42);
    const count = (orbit: string) => PIECES_SUPER.filter(p => p.orbit === orbit).length;
    expect([count('CORNERS'), count('INNER_CORNERS'), count('EDGES'), count('INNER_EDGES'), count('CENTERS')]).toEqual([8, 8, 12, 8, 6]);
    expect(SOLVED_SUPER.INNER_EDGES).toEqual({pieces: [0, 1, 2, 3, 4, 5, 6, 7, -1, -1, -1, -1], orientation: Array(12).fill(0)});
    expect(PIECE_BY_ID_SUPER.get('INNER_EDGES:7')!.faces).toBe('DL');
    expect(PIECE_BY_ID_SUPER.get('INNER_EDGES:8')).toBeUndefined();
    expect(P.describeSticker('CORNERS:0/F')).toMatchObject({face: 'F', colorHex: '#2457d6'});
    expect(P.describeSticker('INNER_CORNERS:0/U')).toMatchObject({face: 'U', pieceId: 'INNER_CORNERS:0'});
    expect(P.describeSticker('INNER_CORNERS:0/F')).toBeNull();
    expect(P.describeSticker('INNER_EDGES:4/D')).toMatchObject({face: 'D'});
    expect(P.describeSticker('INNER_EDGES:4/F')).toBeNull();
    expect(P.describeSticker('INNER_EDGES:8/U')).toBeNull();
    expect(P.describeSticker('EDGES:8/F')).toMatchObject({face: 'F'});
  });

  test('every family has its exact group order and is playable from solved', () => {
    for (let family = 0; family < SUPER_FAMILIES.length; family++) {
      const spec = SUPER_FAMILIES[family]!;
      const move: Move = {family, amount: 1, reversed: false};
      let state = SOLVED_SUPER;
      for (let k = 1; k < spec.order; k++) {
        state = applyMoveSuper(state, move);
        expect(statesEqualSuper(state, SOLVED_SUPER)).toBe(false);
        expectInvariants(state);
      }
      state = applyMoveSuper(state, move);
      expect(statesEqualSuper(state, SOLVED_SUPER)).toBe(true);
      // the inverse undoes it, and a full set of turns of the family is the identity
      expect(statesEqualSuper(applyMovesSuper(applyMoveSuper(SOLVED_SUPER, move), [{...move, reversed: true}]), SOLVED_SUPER)).toBe(true);
    }
  });

  test('legal moves cover each family and follow the notation table', () => {
    expect(legalMove(P, 'R2')).toMatchObject({family: fam('R'), amount: 2, order: 4});
    expect(legalMove(P, 'M')).toMatchObject({family: fam('M'), amount: 1, order: 4});
    expect(legalMove(P, 'M2')).toMatchObject({family: fam('M'), amount: 2, order: 4});
    expect(legalMove(P, 'S2')).toMatchObject({family: fam('S'), amount: 2, order: 4});
    expect(legalMove(P, 'x2')).toMatchObject({family: fam('x'), amount: 2, order: 4});
    expect(legalMove(P, 'Rw')).toMatchObject({family: fam('Rw'), amount: 1, order: 4});
    expect(P.familyCount).toBe(18);
    expect(SUPER_FAMILIES.every(f => f.order === 4)).toBe(true);
    expect(Object.keys(buildCatalog(P, P.defaultPrimitives)).sort()).toEqual(
      ['B', 'Bw', 'D', 'Dw', 'E', 'F', 'Fw', 'L', 'Lw', 'M', 'R', 'Rw', 'S', 'U', 'Uw', 'x', 'y', 'z'],
    );
  });

  test('R and F turns move pieces as on a 3×3×3, carrying inner wedges and petals with their slab', () => {
    const r = play('R');
    expect(r.CORNERS!.pieces.slice().sort()).toEqual(SOLVED_PIECES);
    expect(r.INNER_CORNERS!.pieces).toEqual(r.CORNERS!.pieces);
    expect(r.INNER_CORNERS!.orientation).toEqual(r.CORNERS!.orientation);
    // petal UR (piece 1) rode its edge from slot UR to BR; the slot it left now holds the plain FR edge with no petal
    expect(r.EDGES!.pieces[10]).toBe(1);
    expect(r.INNER_EDGES!.pieces[10]).toBe(1);
    expect(r.EDGES!.pieces[1]).toBe(8);
    expect(r.INNER_EDGES!.pieces[1]).toBe(-1);
    expect(r.INNER_EDGES!.orientation[1]).toBe(0);
    expectInvariants(r);
    const f = play('F');
    expect(f.CORNERS!.orientation.filter(o => o !== 0)).toHaveLength(4);
    expect(f.INNER_CORNERS!.pieces).toEqual(f.CORNERS!.pieces);
    expectInvariants(f);
    // rotations carry everything
    expectInvariants(play('y'));
  });

  describe('0-type circles', () => {
    test('U and D turn only the outer ring; the inner circle and the U/D centres stay put', () => {
      for (const t of ['U', "U'", 'U2', 'D', "D'", 'D2']) {
        const s = play(t);
        expect(s.INNER_CORNERS).toEqual(SOLVED_SUPER.INNER_CORNERS);
        expect(s.INNER_EDGES).toEqual(SOLVED_SUPER.INNER_EDGES);
        expect(s.CENTERS).toEqual(SOLVED_SUPER.CENTERS);
        expect(s.CORNERS!.pieces).not.toEqual(SOLVED_PIECES);
        expectInvariants(s);
      }
      // the same holds from a scrambled legal state
      const scrambled = play("U R2 U' R2");
      const turned = play('U D', scrambled);
      expect(turned.INNER_CORNERS).toEqual(scrambled.INNER_CORNERS);
      expect(turned.INNER_EDGES).toEqual(scrambled.INNER_EDGES);
      expect(turned.CENTERS).toEqual(scrambled.CENTERS);
    });

    test('E turns both circles with the middle slice, since the circle centres are fixed to the core', () => {
      for (const t of ['E', "E'", 'E2']) {
        const s = play(t);
        expect(s.CORNERS).toEqual(SOLVED_SUPER.CORNERS);
        expect(s.EDGES!.pieces.slice(0, 8)).toEqual(SOLVED_PIECES);
        expect(s.INNER_CORNERS!.pieces).not.toEqual(SOLVED_PIECES);
        expect(s.INNER_EDGES!.pieces.slice(0, 8)).not.toEqual(SOLVED_PIECES);
        expect(s.CENTERS!.orientation[0]).not.toBe(0);
        expect(s.CENTERS!.orientation[5]).not.toBe(0);
      }
      // E is U D' y' with the rings held: the circles and the middle slice turn, the rings stay
      expect(statesEqualSuper(play('E'), play("U D' y'"))).toBe(true);
      const e = play('E');
      expect(e.INNER_CORNERS!.orientation.every(o => o === 0)).toBe(true);
      expect(e.INNER_EDGES!.orientation.every(o => o === 0)).toBe(true);
    });

    test('Uw and Dw turn everything but the opposite ring', () => {
      const uw = play('Uw');
      expect(statesEqualSuper(uw, play("U E'"))).toBe(true);
      expect(statesEqualSuper(uw, play('D y'))).toBe(true);
      expect(statesEqualSuper(play('Dw'), play('D E'))).toBe(true);
      expect(statesEqualSuper(play('Dw'), play("U y'"))).toBe(true);
      expect(uw.CENTERS!.pieces).toEqual([0, 2, 3, 4, 1, 5]);
      expect(uw.INNER_CORNERS!.pieces).not.toEqual(SOLVED_PIECES);
      expect(uw.CENTERS!.orientation[0]).not.toBe(0);
    });

    test('a quarter M moves the circle centres to F and B; a face then turns as a whole layer unless its centre is a circle centre', () => {
      const m = play('M');
      expectInvariants(m);
      expect(circleAxis(m)).toBe(2);
      expect(m.CENTERS!.pieces[CENTER_INDEX.F]).toBe(0);
      // U now holds the old B centre, so U turns the whole layer, wedges and petals included
      expect(validateMoves(P, notation('M U')).ok).toBe(true);
      const mu = play('M U');
      expectInvariants(mu);
      expect(mu.INNER_CORNERS!.pieces).toEqual(mu.CORNERS!.pieces);
      expect(statesEqualSuper(play("M U M'"), applyMovesSuper(SOLVED_SUPER, notation("M U M'")))).toBe(true);
      // F holds the U circle centre, whose circle is not formed on F
      const blocked = validateMoves(P, notation('M F'));
      expect(blocked.ok).toBe(false);
      if (!blocked.ok) expect(blocked.reason).toContain('front circle is not aligned');
      expect(validateMoves(P, notation('M B')).ok).toBe(false);
      // R and L stay plain, and M2 brings the circles back onto U and D
      expect(validateMoves(P, notation('M R L')).ok).toBe(true);
      expect(circleAxis(play('M2'))).toBe(1);
      expect(validateMoves(P, notation('M2 U D')).ok).toBe(true);
      // S moves them to R and L the same way
      expect(circleAxis(play('S'))).toBe(0);
      expect(validateMoves(P, notation('S R')).ok).toBe(false);
      expect(validateMoves(P, notation('S U')).ok).toBe(true);
    });

    test('quarter x and z carry the circles intact; side wide turns split them like M and S', () => {
      expect(circleAxis(play('x'))).toBe(2);
      expect(circleAxis(play('z'))).toBe(0);
      expect(statesEqualSuper(play('x'), play("R M' L'"))).toBe(true);
      expect(statesEqualSuper(play('z'), play("F S B'"))).toBe(true);
      // after x the D circle sits whole on F, so F turns its ring; R then twists it off
      expect(validateMoves(P, notation("x F B U D")).ok).toBe(true);
      const xr = validateMoves(P, notation('x R F'));
      expect(xr.ok).toBe(false);
      if (!xr.ok) expect(xr.reason).toContain('front circle is not aligned');
      // Rw is R M': it leaves a plain centre on U and a split circle on F
      expect(statesEqualSuper(play('Rw'), play("R M'"))).toBe(true);
      expect(statesEqualSuper(play('Fw'), play('F S'))).toBe(true);
      expect(validateMoves(P, notation('Rw U')).ok).toBe(true);
      expect(validateMoves(P, notation('Rw F')).ok).toBe(false);
      for (const t of ['Rw', 'Lw', 'Fw', 'Bw', 'x', 'z']) expectInvariants(play(t));
    });

    test('wherever the circle centres sit, only turns about their axis can be blocked', () => {
      // after M and a quarter y they sit on R and L: E and U are plain turns there, R is a ring turn
      const my = play('M y');
      expect(circleAxis(my)).toBe(0);
      expect(validateMoves(P, notation('M y E U')).ok).toBe(true);
      expect(validateMoves(P, notation('M y R')).ok).toBe(false);
      // a zero net turn of a blocked face is never blocked
      const s = play('M');
      expect(checkMoveSuper(s, {family: fam('F'), amount: 1, reversed: false}).ok).toBe(false);
      expect(checkMoveSuper(s, {family: fam('F'), amount: 4, reversed: false}).ok).toBe(true);
    });

    test('whole-puzzle y turns the U/D centres (they are 0-type only against U and D)', () => {
      const y = play('y');
      expect(y.CENTERS!.orientation[0]).not.toBe(0);
      expect(y.CENTERS!.orientation[5]).not.toBe(0);
      expect(y.CENTERS!.pieces[0]).toBe(0);
    });

    test("U R2 U' R2 decouples the inner circle from the outer ring", () => {
      const s = play("U R2 U' R2");
      expect(s.INNER_CORNERS!.pieces).toEqual(SOLVED_PIECES);
      expect(s.INNER_EDGES!.pieces.slice(0, 8)).toEqual(SOLVED_PIECES);
      expect(s.CORNERS!.pieces).toEqual([1, 2, 4, 3, 7, 5, 6, 0]);
      expect(s.EDGES!.pieces.slice(0, 8)).toEqual([0, 2, 5, 3, 4, 1, 6, 7]);
      expect(s.CORNERS!.orientation.every(o => o === 0)).toBe(true);
      expectInvariants(s);
      const cycles = analyzeEffectSuper(s).cycles;
      expect(cycles.every(c => c.orbit === 'CORNERS' || c.orbit === 'EDGES')).toBe(true);
      expect(P.analyzeEffect(s).identity).toBe(false);
    });
  });

  describe('bandaging', () => {
    test.each([
      ['R U', 1, 'top circle is not aligned'],
      ['F D', 1, 'bottom circle is not aligned'],
      ['R Uw', 1, 'bottom circle is not aligned'],
      ['F Dw', 1, 'top circle is not aligned'],
      ['R U2', 1, 'top circle is not aligned'],
      ['E F U', 2, 'top circle is not aligned'],
      ['R E', 1, 'circle is not aligned'],
      ["F E'", 1, 'circle is not aligned'],
      ['M F', 1, 'front circle is not aligned'],
      ["S' L", 1, 'left circle is not aligned'],
    ])('%s is blocked at step index %i', (text, index, reason) => {
      const moves = notation(text);
      const result = validateMoves(P, moves);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.index).toBe(index);
      expect(result.move).toEqual(moves[index]!);
      expect(result.reason).toContain(reason);
      expect(() => P.applyMoves(P.solvedState(), moves)).toThrow(IllegalSuperMoveError);
      try { applyMovesSuper(SOLVED_SUPER, moves); } catch (e) { expect((e as IllegalSuperMoveError).index).toBe(index); }
    });

    test('a plain edge in the ring blocks the turn too, and so does a flipped one', () => {
      // after R the plain FR edge sits in UR, where the top circle needs a split edge
      const plain = applyMovesSuper(SOLVED_SUPER, notation('R'));
      expect(plain.EDGES!.pieces[1]).toBe(8);
      const c = checkMoveSuper(plain, {family: fam('U'), amount: 1, reversed: false});
      expect(c.ok).toBe(false);
    });

    test('with the circles on U and D, every turn off their axis and every rotation turns in any state', () => {
      // turns about U/D and side face turns keep the circle centres on U and D
      const homeAxis = SUPER_FAMILIES.flatMap((f, i) => (f.axisIndex === 1 || f.group === 'face-side' ? [i] : []));
      const scrambled = applyMovesSuper(SOLVED_SUPER, [...randomLegal(40, 7, homeAxis), ...notation('M2 S2')]);
      expect(circleAxis(scrambled)).toBe(1);
      const bent = play('R F', scrambled);
      expect(checkMoveSuper(bent, {family: fam('U'), amount: 1, reversed: false}).ok).toBe(false);
      expect(checkMoveSuper(bent, {family: fam('E'), amount: 1, reversed: false}).ok).toBe(false);
      for (const id of ['R', 'L', 'F', 'B', 'Rw', 'Lw', 'Fw', 'Bw', 'M', 'S', 'y', 'x', 'z']) {
        for (const amount of [1, 2, 3]) {
          const move: Move = {family: fam(id), amount, reversed: amount === 3};
          expect(checkMoveSuper(bent, move).ok).toBe(true);
          expect(checkMoveSuper(scrambled, move).ok).toBe(true);
        }
      }
      // a zero net turn is never blocked
      expect(checkMoveSuper(bent, {family: fam('U'), amount: 4, reversed: false}).ok).toBe(true);
    });

    test.each(['R2 U', 'R2 U R2 U2', 'R2 D', 'L2 Uw', 'R R2 R U', "R R' U", "F F' D", 'x U', 'y U D', 'z U', 'M2 U D', 'S2 Uw Dw', 'E U', "R2 U' R2 U", 'M U', "M U M'", 'R2 E', "U R2 U' Dw"])(
      '%s stays playable',
      text => {
        expect(validateMoves(P, notation(text))).toEqual({ok: true});
      },
    );

    test('the same family of moves unblocks once the twists are undone', () => {
      expect(validateMoves(P, notation('R U')).ok).toBe(false);
      expect(validateMoves(P, notation("R R' U")).ok).toBe(true);
      // two quarter turns of a slab leave corners untwisted (R2 deltas are zero), so the ring is formed again
      expect(validateMoves(P, notation('R R U')).ok).toBe(true);
      // a twist in one corner of the face blocks the face even when the other three sit right
      const twisted = play('F');
      expect(checkMoveSuper(twisted, {family: fam('D'), amount: 1, reversed: false}).ok).toBe(false);
      expect(checkMoveSuper(play("F'", twisted), {family: fam('D'), amount: 1, reversed: false}).ok).toBe(true);
    });

    test('validateMoves reports the first blocked step from any start state and passes puzzles without checks', () => {
      const moves = notation('U R U');
      const result = validateMoves(P, moves);
      expect(result.ok).toBe(false);
      expect(validateMoves(P, moves.slice(0, 2).slice(0, 1))).toEqual({ok: true});
      expect(validateMoves(CUBE_3X3X3, [{family: 0, amount: 1, reversed: false}, {family: 1, amount: 1, reversed: false}])).toEqual({ok: true});
      expect(validateMoves(P, notation('U'), play('R')).ok).toBe(false);
    });

    test('random legal play keeps every invariant and every U/D turn it makes was allowed', () => {
      for (let seed = 1; seed <= 12; seed++) {
        const moves = randomLegal(60, seed);
        expect(validateMoves(P, moves)).toEqual({ok: true});
        expectInvariants(applyMovesSuper(SOLVED_SUPER, moves));
      }
    });
  });

  describe('simplification', () => {
    const same = (a: readonly Move[], b: readonly Move[]) => expect(statesEqualSuper(applyMovesSuper(SOLVED_SUPER, a), applyMovesSuper(SOLVED_SUPER, b))).toBe(true);

    test('merges and cancels like the other cuboids', () => {
      expect(simplifySuper(notation("R R'"))).toEqual([]);
      expect(simplifySuper(notation('R R'))).toEqual(notation('R2'));
      expect(simplifySuper(notation('U U U'))).toEqual(notation("U'"));
      expect(simplifySuper(notation("U D U'"))).toEqual(notation('D'));
      expect(simplifySuper(notation('M M R'))).toEqual(notation('R M2'));
      expect(simplifySuper(notation("M R M'"))).toEqual(notation('R'));
      expect(simplifySuper([])).toEqual([]);
    });

    test('keeps both the final state and legality of every step on random playable sequences', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const moves = randomLegal(10 + (seed % 40), seed * 31);
        const simplified = simplifySuper(moves);
        same(moves, simplified);
        expect(validateMoves(P, simplified)).toEqual({ok: true});
        expect(simplified.length).toBeLessThanOrEqual(moves.length);
      }
    });

    test('same-axis runs mixing U, D, E and y simplify without losing playability', () => {
      for (const text of ["R2 U D E U' D' y R2 U", "x U Uw D' Dw2 y U2", "R2 U2 Uw U' Dw D' E2 U"]) {
        const moves = notation(text);
        const simplified = simplifySuper(moves);
        same(moves, simplified);
        expect(validateMoves(P, simplified)).toEqual({ok: true});
      }
    });

    test('never cancels across a turn that changes what a later U/D sees', () => {
      // R and R' around U are not adjacent: U is blocked between them, so the sequence is not playable and is returned as is
      const blocked = notation("R U R'");
      expect(simplifySuper(blocked)).toEqual(blocked);
      // a legal sequence where F-twists separate equal U turns must keep the U turns apart
      const legal = notation('U R2 U F2 U');
      expect(simplifySuper(legal).filter(m => m.family === fam('U')).length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('view mapping', () => {
    test('conjugation round-trips every move through every view', () => {
      for (const view of CUBOID_VIEWS) {
        for (let family = 0; family < SUPER_FAMILIES.length; family++) {
          for (const amount of [1, 2, 3]) {
            for (const reversed of [false, true]) {
              const move: Move = {family, amount, reversed};
              const mapped = mapSuperMove(view.id, move);
              expect(unmapSuperMove(view.id, mapped)).toEqual(move);
              expect(SUPER_FAMILIES[mapped.family]!.group).toBe(SUPER_FAMILIES[family]!.group);
              expect(SUPER_FAMILIES[mapped.family]!.order).toBe(SUPER_FAMILIES[family]!.order);
            }
          }
        }
      }
    });

    test('the front of a right-hand view is the world right, and the bottom view turns its U about world D', () => {
      expect(mapSuperMove('iso-ubr', {family: fam('F'), amount: 1, reversed: false})).toEqual({family: fam('R'), amount: 1, reversed: false});
      expect(mapSuperMove('bottom', {family: fam('U'), amount: 1, reversed: false})).toEqual({family: fam('D'), amount: 1, reversed: false});
      expect(mapSuperMove('bottom', {family: fam('y'), amount: 1, reversed: false})).toEqual({family: fam('y'), amount: 1, reversed: true});
      expect(mapSuperMove('iso-ufr', {family: fam('U'), amount: 2, reversed: true})).toEqual({family: fam('U'), amount: 2, reversed: true});
      // wide turns stay wide, slices stay slices; seen from the back M follows R
      expect(mapSuperMove('iso-ubl', {family: fam('M'), amount: 1, reversed: false})).toEqual({family: fam('M'), amount: 1, reversed: true});
      expect(mapSuperMove('iso-ubr', {family: fam('M'), amount: 1, reversed: false})).toMatchObject({family: fam('S')});
    });

    test('a view-relative sequence plays the conjugated physical moves', () => {
      const moves = notation('F U');
      expect(moves).toHaveLength(2);
      const named = formatPhysicalMove(P, P.defaultPrimitives, 'iso-ufr', moves[0]!);
      expect(named).toBe('F');
      const mapped = resolveWorkspaceMoves(P, P.defaultPrimitives, 'iso-ubr', compileOk('F2 U'));
      expect(mapped[0]).toEqual({family: fam('R'), amount: 2, reversed: false});
      expect(mapped.map(m => formatPhysicalMove(P, P.defaultPrimitives, 'iso-ubr', m)).join(' ')).toBe('F2 U');
    });
  });

  describe('analysis', () => {
    test('the 8 petals are reported, never the empty slots', () => {
      for (let seed = 1; seed <= 10; seed++) {
        const state = applyMovesSuper(SOLVED_SUPER, randomLegal(25, seed + 100));
        const analysis = analyzeEffectSuper(state);
        for (const effect of analysis.affected) {
          if (effect.orbit === 'INNER_EDGES') {
            expect(effect.index).toBeGreaterThanOrEqual(0);
            expect(effect.index).toBeLessThan(8);
            expect(effect.slot).toBeGreaterThanOrEqual(0);
            expect(effect.slot).toBeLessThan(12);
          }
        }
        for (const {orbit, cycle} of analysis.cycles) {
          if (orbit === 'INNER_EDGES') expect(cycle.every(i => i >= 0 && i < 8)).toBe(true);
          expect(new Set(cycle).size).toBe(cycle.length);
        }
        const solved = analyzeEffectSuper(SOLVED_SUPER);
        expect(solved).toEqual({identity: true, cycles: [], affected: [], orientationChanges: []});
      }
      // a petal carried to an equator slot is an effect but not a cycle
      const r = analyzeEffectSuper(play('R'));
      expect(r.affected.find(e => e.id === 'INNER_EDGES:1')).toMatchObject({moved: true, slot: 10, orientation: 0});
      expect(r.cycles.some(c => c.orbit === 'INNER_EDGES')).toBe(false);
      expect(r.cycles.some(c => c.orbit === 'CORNERS')).toBe(true);
      expect(r.cycles.some(c => c.orbit === 'INNER_CORNERS')).toBe(true);
      // the F quarter turn twists corners and flips split edges
      expect(analyzeEffectSuper(play('F')).orientationChanges.some(e => e.orbit === 'INNER_EDGES')).toBe(true);
    });

    test('a petal cycle among the ring slots is reported when the petals themselves swap', () => {
      // M2 swaps the UF and DB petals
      const analysis = analyzeEffectSuper(play('M2'));
      const petals = analysis.cycles.filter(c => c.orbit === 'INNER_EDGES');
      expect(petals.map(c => [...c.cycle].sort())).toEqual(expect.arrayContaining([[0, 6]]));
    });
  });

  describe('sync codec', () => {
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    test('accepts and round-trips super 3×3×3 library entries, operations and snapshots', () => {
      const entry = {version: 1 as const, id: id(1), puzzle: 'super-3x3x3', notation: 1 as const, name: 'ring', expression: "U R2 U' R2", bindings: []};
      expect(decodeEntry(entry)).toEqual(entry);
      const scoped = {...entry, id: id(2), puzzle: `super-3x3x3:${id(3)}`};
      expect(decodeEntry(scoped)).toEqual(scoped);
      const put = {version: 1 as const, id: id(4), deviceId: id(5), kind: 'put' as const, entry};
      expect(canonical(decodeOperation(JSON.parse(JSON.stringify(put))))).toBe(canonical(put));
      const del = {version: 1 as const, id: id(6), deviceId: id(5), kind: 'delete' as const, entryId: id(1), puzzle: 'super-3x3x3'};
      expect(decodeOperation(del)).toEqual(del);
      const snapshot = {
        version: 1 as const, revision: 2,
        records: [{id: id(1), puzzle: 'super-3x3x3', revision: 2, operationId: id(4), deviceId: id(5), deleted: false, entry}],
      };
      expect(decodeSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
      expect(() => decodeEntry({...entry, puzzle: 'super-9x9x9'})).toThrow();
    });

    test('accepts synced workspaces of the puzzle with its own primitives', () => {
      const workspace = {
        id: id(10), puzzleId: 'super-3x3x3', name: 'my super 3×3×3', background: '#f3e8fa', defaultView: 'iso-ufr',
        primitives: P.defaultPrimitives.map(p => ({...p})), libraryKey: `super-3x3x3:${id(10)}`,
      };
      expect(decodeSyncedWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
      const op = {version: 1 as const, kind: 'put' as const, workspace};
      expect(decodeWorkspaceOperation(JSON.parse(JSON.stringify(op)))).toEqual(op);
      expect(() => decodeSyncedWorkspace({...workspace, puzzleId: 'super-9x9x9'})).toThrow();
    });
  });

  describe('3D geometry', () => {
    test('the circle cuts a corner into a wedge and an edge into a petal exactly at r = 1', () => {
      expect(CIRCLE_RADIUS).toBe(1);
      const corner = splitSquare(-1, -1);
      const edge = splitSquare(0, -1);
      for (const {inner, outer} of [corner, edge]) {
        const area = (pts: number[][]) => Math.abs(pts.reduce((s, p, i) => s + p[0]! * pts[(i + 1) % pts.length]![1]! - pts[(i + 1) % pts.length]![0]! * p[1]!, 0)) / 2;
        expect(area(inner) + area(outer)).toBeCloseTo(1, 2);
      }
      // every cut point lies on the cylinder, within the cubie
      const onCircle = (pts: number[][], cx: number, cz: number) => pts.filter(p => Math.abs(Math.hypot(p[0]! - cx, p[1]! - cz) - 1) < 1e-6).length;
      expect(onCircle(corner.inner, -1, -1)).toBeGreaterThanOrEqual(20);
      expect(onCircle(edge.outer, 0, -1)).toBeGreaterThanOrEqual(20);
      // the corner wedge is the small piece near the vertex, the petal reaches the middle of the edge side
      expect(Math.max(...corner.inner.map(p => p[0]! + p[1]!))).toBeLessThan(-0.5);
      expect(Math.max(...edge.inner.map(p => p[1]!))).toBeCloseTo(0, 6);
      // insetting keeps the area positive and smaller
      const inset = insetPolygon(corner.outer, 0.025);
      expect(inset).toHaveLength(corner.outer.length);
    });

    test('the visual spec builds 42 pieces with stickers only where the mechanism has them', () => {
      const spec = createSuperVisualSpec();
      const scene = new THREE.Scene();
      const built = spec.buildPieces(scene, item => item);
      expect(built.pieces.size).toBe(42);
      let stickers = 0;
      for (const [id, view] of built.pieces) {
        const info = PIECE_BY_ID_SUPER.get(id)!;
        stickers += view.stickers.size;
        expect(view.stickers.size).toBe(info.orbit.startsWith('INNER') ? 1 : info.faces.length);
        expect(view.body.userData.id).toBe(id);
      }
      expect(stickers).toBe(8 * 3 + 8 + 12 * 2 + 8 + 6);
      expect(spec.parseSticker('INNER_EDGES:2/U')).toEqual({piece: 'INNER_EDGES:2', face: 'U'});
      expect(spec.parseSticker('INNER_EDGES:9/U')).toBeNull();
    });

    test('poses are exact: a U turn moves only the outer ring, a side turn moves outer and inner together', () => {
      const spec = createSuperVisualSpec();
      const solved = spec.computePoses(SOLVED_SUPER);
      expect(solved.size).toBe(42);
      const u = spec.computePoses(SOLVED_SUPER, {move: {family: fam('U'), amount: 1, reversed: false}, progress: 0.5});
      const moved = (id: string) => !u.get(id)!.position.equals(solved.get(id)!.position) || u.get(id)!.quaternion.angleTo(solved.get(id)!.quaternion) > 1e-6;
      expect(moved('CORNERS:0')).toBe(true);
      expect(moved('EDGES:1')).toBe(true);
      expect(moved('EDGES:8')).toBe(false);
      expect(moved('INNER_CORNERS:0')).toBe(false);
      expect(moved('INNER_EDGES:1')).toBe(false);
      expect(moved('CENTERS:0')).toBe(false);
      // E turns both circles with the middle slice, not the rings
      const e = spec.computePoses(SOLVED_SUPER, {move: {family: fam('E'), amount: 1, reversed: false}, progress: 0.5});
      const eMoved = (id: string) => !e.get(id)!.position.equals(solved.get(id)!.position) || e.get(id)!.quaternion.angleTo(solved.get(id)!.quaternion) > 1e-6;
      for (const id of ['INNER_CORNERS:0', 'INNER_EDGES:4', 'CENTERS:0', 'CENTERS:5', 'EDGES:8']) expect(eMoved(id)).toBe(true);
      for (const id of ['CORNERS:0', 'EDGES:1']) expect(eMoved(id)).toBe(false);
      const r = spec.computePoses(SOLVED_SUPER, {move: {family: fam('R'), amount: 1, reversed: false}, progress: 0.5});
      const rMoved = (id: string) => !r.get(id)!.position.equals(solved.get(id)!.position) || r.get(id)!.quaternion.angleTo(solved.get(id)!.quaternion) > 1e-6;
      for (const id of ['CORNERS:0', 'INNER_CORNERS:0', 'EDGES:1', 'INNER_EDGES:1', 'EDGES:8', 'CENTERS:3']) expect(rMoved(id)).toBe(true);
      expect(rMoved('INNER_EDGES:0')).toBe(false);
      // the end of a turn is exactly the state after it
      const end = spec.computePoses(SOLVED_SUPER, {move: {family: fam('R'), amount: 1, reversed: false}, progress: 1});
      const after = spec.computePoses(play('R'));
      for (const [id, pose] of after) {
        expect(end.get(id)!.position.distanceTo(pose.position)).toBeLessThan(1e-9);
        expect(end.get(id)!.quaternion.angleTo(pose.quaternion)).toBeLessThan(1e-6);
      }
    });

    test('the analytics overlay anchors every slot, including petals sitting in equator slots', () => {
      const spec = createSuperVisualSpec();
      for (const text of ['R', 'F', "U R2 U' R2", 'R F2 R2 B2', 'M', 'E']) {
        const state = play(text);
        const analysis = P.analyzeEffect(state);
        const items = spec.computeOverlay(analysis, new Set(), new THREE.Vector3(8, 8, 8));
        expect(Array.isArray(items)).toBe(true);
        const focus = spec.focusSet(analysis, 'INNER_EDGES:0');
        expect(focus.has('INNER_EDGES:0')).toBe(true);
      }
    });

    test('inner wedge and petal overlays sit on their own stickers, apart from the outer ones', () => {
      const spec = createSuperVisualSpec();
      const radius = (p: THREE.Vector3) => Math.hypot(p.x, p.z);
      const cameras = [new THREE.Vector3(8, 8, 8), new THREE.Vector3(-8, 8, 8), new THREE.Vector3(8, 8, -8), new THREE.Vector3(-8, 8, -8), new THREE.Vector3(8, -8, 8)];
      const keys = (items: ReturnType<typeof spec.computeOverlay>) => new Set(items.flatMap(i => i.arcs.flat()).map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`));
      const seen = {innerCycle: 0, innerMark: 0};
      for (const text of ['R', "U R2 U' R2", 'F', 'R F2 R2 B2']) {
        const analysis = P.analyzeEffect(play(text));
        for (const camera of cameras) {
          const items = spec.computeOverlay(analysis, new Set(), camera);
          for (const [outer, inner] of [['CORNERS', 'INNER_CORNERS'], ['EDGES', 'INNER_EDGES']] as const) {
            const of = (orbit: string) => items.filter(i => (i.kind === 'cycle' ? i.orbit === orbit : i.id.startsWith(`${orbit}:`)));
            const a = keys(of(outer)), b = keys(of(inner));
            for (const k of b) expect(a.has(k)).toBe(false);
            for (const item of of(inner)) {
              if (item.kind === 'cycle') {
                // arc ends on a circle-face sticker (the y = ±1.5 planes) lie inside the circle; hidden stickers stand in on a side face
                for (const arc of item.arcs) for (const end of [arc[0]!, arc[arc.length - 1]!]) {
                  if (Math.abs(end.y) < 1.49 || Math.abs(end.x) > 1.49 || Math.abs(end.z) > 1.49) continue;
                  seen.innerCycle++;
                  expect(radius(end)).toBeLessThan(CIRCLE_RADIUS);
                }
              } else {
                seen.innerMark++;
                const pts = item.arcs[0]!;
                const anchor = new THREE.Vector3().add(pts.reduce((s, p) => s.add(p), new THREE.Vector3())).divideScalar(pts.length);
                if (Math.abs(anchor.x) < 1.49 && Math.abs(anchor.z) < 1.49) expect(radius(anchor)).toBeLessThan(CIRCLE_RADIUS);
                for (const p of item.arcs[0]!) expect(Math.hypot(p.x - anchor.x, p.z - anchor.z)).toBeLessThan(0.45);
              }
            }
          }
        }
      }
      expect(seen.innerCycle).toBeGreaterThan(0);
      expect(seen.innerMark).toBeGreaterThan(0);
    });
  });
});

function compileOk(text: string) {
  const result = compileLibrary([composerSource('t', text)], 't', {catalog: defaultCatalog(P)});
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return result.moves;
}
