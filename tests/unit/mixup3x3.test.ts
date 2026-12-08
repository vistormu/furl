import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {
  analyzeEffectMixup, applyMoveMixup, applyMovesMixup, buildCatalog, checkMoveMixup, compileLibrary, composerSource, CUBE_3X3X3, CUBOID_3X3X2, defaultCatalog,
  formatPhysicalMove, getPuzzle, IllegalMixupMoveError, legalMove, mapMixupMove, MIDDLE_FRAMES, MIXUP_3X3X3, MIXUP_FAMILIES, MIXUP_ORBITS, PIECE_BY_ID_MIXUP,
  PIECES_MIXUP, PUZZLES, resolveWorkspaceMoves, ridgeDirection, simplifyMixup, SOLVED_MIXUP, statesEqualMixup, SUPER_3X3X3, unmapMixupMove, validateMoves,
  type Move, type PuzzleState,
} from '../../src/domain/index.ts';
import {getPuzzle as getBuiltinPuzzle} from '../../src/domain/builtin.ts';
import {canonical, decodeEntry, decodeOperation, decodeSnapshot} from '../../src/storage/codec.ts';
import {decodeSyncedWorkspace, decodeWorkspaceOperation} from '../../src/storage/workspace-codec.ts';
import {CENTER_DEPTH, createMixupVisualSpec, MIXUP_C, MIXUP_H, MIXUP_OUTER, mixupPieceShape} from '../../src/renderer/mixup3x3.ts';
import {CUBOID_VIEWS} from '../../src/domain/cuboid.ts';
import {CUBE_3X3_FAMILIES} from '../../src/domain/catalog.ts';

const P = MIXUP_3X3X3;
const fam = (name: string) => MIXUP_FAMILIES.findIndex(f => f.name === name);

function compileOk(text: string, primitives = P.defaultPrimitives) {
  const result = compileLibrary([composerSource('t', text)], 't', {catalog: buildCatalog(P, primitives)});
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return result.moves;
}
const notation = (text: string): Move[] => resolveWorkspaceMoves(P, P.defaultPrimitives, P.defaultView, compileOk(text));
const play = (text: string, from: PuzzleState = SOLVED_MIXUP) => applyMovesMixup(from, notation(text));
const move = (name: string, amount = 1, reversed = false): Move => ({family: fam(name), amount, reversed});
/** The axis a ridge runs along, as absolute components with floating-point dust removed. */
const axisOf = (v: readonly number[]) => v.map(c => Math.abs(Math.round(c)));
/** Edges flipped on their slot: edge pieces sitting in edge slots at orientation 2. */
const flippedEdges = (s: PuzzleState) => s.MIDDLES!.pieces.filter((piece, slot) => piece >= 6 && slot >= 6 && s.MIDDLES!.orientation[slot] === 2);

/** Deterministic pseudo-random numbers. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
/** A random playable sequence: at each step any turn the puzzle currently allows. */
function randomLegal(length: number, seed: number): Move[] {
  const next = rng(seed);
  const moves: Move[] = [];
  let state = SOLVED_MIXUP;
  while (moves.length < length) {
    const family = Math.floor(next() * MIXUP_FAMILIES.length);
    const m: Move = {family, amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5};
    if (!checkMoveMixup(state, m).ok) continue;
    moves.push(m);
    state = applyMoveMixup(state, m);
  }
  return moves;
}

/** Whole-state invariants of every reachable state. */
function expectInvariants(state: PuzzleState) {
  for (const orbit of MIXUP_ORBITS) {
    const data = state[orbit]!;
    expect(new Set(data.pieces).size).toBe(data.pieces.length);
    expect(data.pieces.slice().sort((a, b) => a - b)).toEqual(data.pieces.map((_, i) => i));
    expect(data.orientation.every(o => o >= 0 && o < (orbit === 'CORNERS' ? 3 : 4))).toBe(true);
  }
  expect(state.CORNERS!.orientation.reduce((a, b) => a + b, 0) % 3).toBe(0);
  // bandaging keeps an edge between edge slots on its slot's axis: it is unflipped or flipped, never turned a quarter
  state.MIDDLES!.pieces.forEach((piece, slot) => {
    if (piece >= 6 && slot >= 6) expect(state.MIDDLES!.orientation[slot]! % 2).toBe(0);
  });
}

describe('mixup 3×3×3', () => {
  test('is registered everywhere with its contract identity', () => {
    expect(getPuzzle('mixup-3x3x3')).toBe(P);
    expect(getBuiltinPuzzle('mixup-3x3x3')).toBe(P);
    expect(PUZZLES.map(p => p.id).slice(0, 4)).toEqual(['3x3x3', '3x3x2', 'super-3x3x3', 'mixup-3x3x3']);
    expect(P).toMatchObject({
      id: 'mixup-3x3x3', name: 'mixup 3×3×3', defaultWorkspaceName: 'my mixup 3×3×3', defaultBackground: '#fdf1e6', defaultView: 'iso-ufr',
      views: CUBOID_VIEWS, thumbnailSequence: "m U R' U' m'", heroSequence: "m' R U R' U' m'",
    });
    for (const other of [CUBE_3X3X3, CUBOID_3X3X2, SUPER_3X3X3]) expect(P.defaultBackground).not.toBe(other.defaultBackground);
    expect(typeof P.checkMove).toBe('function');
    // the thumbnail and hero sequences are playable from solved
    expect(validateMoves(P, notation(P.thumbnailSequence))).toEqual({ok: true});
    expect(validateMoves(P, notation(P.heroSequence))).toEqual({ok: true});
  });

  test('has the 26 pieces of the mechanism in two orbits', () => {
    expect(PIECES_MIXUP).toHaveLength(26);
    const count = (orbit: string) => PIECES_MIXUP.filter(p => p.orbit === orbit).length;
    expect([count('CORNERS'), count('MIDDLES')]).toEqual([8, 18]);
    expect(PIECES_MIXUP.filter(p => p.kind === 'center')).toHaveLength(6);
    expect(PIECES_MIXUP.filter(p => p.kind === 'edge')).toHaveLength(12);
    expect(SOLVED_MIXUP.MIDDLES).toEqual({pieces: Array.from({length: 18}, (_, i) => i), orientation: Array(18).fill(0)});
    expect(PIECE_BY_ID_MIXUP.get('MIDDLES:0')!.faces).toBe('U');
    expect(PIECE_BY_ID_MIXUP.get('MIDDLES:6')!.faces).toBe('UF');
    expect(PIECE_BY_ID_MIXUP.get('MIDDLES:17')!.faces).toBe('BL');
    expect(PIECE_BY_ID_MIXUP.get('MIDDLES:18')).toBeUndefined();
    expect(P.describeSticker('CORNERS:0/F')).toMatchObject({face: 'F', colorHex: '#2457d6'});
    expect(P.describeSticker('MIDDLES:0/U')).toMatchObject({face: 'U', pieceId: 'MIDDLES:0'});
    expect(P.describeSticker('MIDDLES:0/F')).toBeNull();
    expect(P.describeSticker('MIDDLES:6/F')).toMatchObject({face: 'F'});
    expect(P.describeSticker('MIDDLES:6/R')).toBeNull();
  });

  test('every middle slot owns an orthonormal frame, edge ridges follow their slice axis', () => {
    expect(MIDDLE_FRAMES).toHaveLength(18);
    const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    for (const {normal, tangent, bitangent} of MIDDLE_FRAMES) {
      expect(dot(normal, normal)).toBeCloseTo(1, 12);
      expect(dot(tangent, tangent)).toBeCloseTo(1, 12);
      expect(dot(normal, tangent)).toBeCloseTo(0, 12);
      const cross = [normal[1] * tangent[2] - normal[2] * tangent[1], normal[2] * tangent[0] - normal[0] * tangent[2], normal[0] * tangent[1] - normal[1] * tangent[0]];
      for (let i = 0; i < 3; i++) expect(bitangent[i]).toBeCloseTo(cross[i]!, 12);
    }
    const axisOf = (slot: number) => MIDDLE_FRAMES[slot]!.tangent.map(Math.abs);
    // slots 6..17: UF UR UB UL DF DR DB DL FR FL BR BL
    expect([6, 8, 10, 12].map(axisOf)).toEqual(Array(4).fill([1, 0, 0])); // the M ring: UF UB DF DB
    expect([14, 15, 16, 17].map(axisOf)).toEqual(Array(4).fill([0, 1, 0])); // the E ring: FR FL BR BL
    expect([7, 9, 11, 13].map(axisOf)).toEqual(Array(4).fill([0, 0, 1])); // the S ring: UR UL DR DL
    // the sign is that of n1 × n2 of the slot's faces, which makes orientation 0 or 2 the 3×3×3's unflipped or flipped
    expect(MIDDLE_FRAMES[6]!.tangent).toEqual([1, 0, 0]);
    expect(MIDDLE_FRAMES[7]!.tangent).toEqual([0, 0, -1]);
    expect(MIDDLE_FRAMES[14]!.tangent).toEqual([0, 1, 0]);
    // a centre slot's normal is a face normal; an edge slot's is the unit bisector
    expect(MIDDLE_FRAMES[0]!.normal).toEqual([0, 1, 0]);
    expect(MIDDLE_FRAMES[6]!.normal[1]).toBeCloseTo(Math.SQRT1_2, 12);
    expect(MIDDLE_FRAMES[6]!.normal[2]).toBeCloseTo(Math.SQRT1_2, 12);
  });

  test('every family has its exact group order and is playable from solved', () => {
    for (let family = 0; family < MIXUP_FAMILIES.length; family++) {
      const spec = MIXUP_FAMILIES[family]!;
      expect(P.familyOrder(family)).toBe(spec.order);
      const turn: Move = {family, amount: 1, reversed: false};
      let state = SOLVED_MIXUP;
      for (let k = 1; k < spec.order; k++) {
        state = applyMoveMixup(state, turn);
        expect(statesEqualMixup(state, SOLVED_MIXUP)).toBe(false);
        expectInvariants(state);
      }
      state = applyMoveMixup(state, turn);
      expect(statesEqualMixup(state, SOLVED_MIXUP)).toBe(true);
      expect(statesEqualMixup(applyMovesMixup(applyMoveMixup(SOLVED_MIXUP, turn), [{...turn, reversed: true}]), SOLVED_MIXUP)).toBe(true);
    }
    expect(MIXUP_FAMILIES.filter(f => f.order === 8).map(f => f.name)).toEqual(['m', 'e', 's']);
    expect(P.familyCount).toBe(18);
  });

  test('m2 is M, m4 is M2 and m8 is the identity', () => {
    for (const [small, big] of [['m', 'M'], ['e', 'E'], ['s', 'S']] as const) {
      expect(statesEqualMixup(play(`${small}2`), play(big))).toBe(true);
      expect(statesEqualMixup(play(`${small}4`), play(`${big}2`))).toBe(true);
      expect(statesEqualMixup(play(`${small}8`), SOLVED_MIXUP)).toBe(true);
      expect(statesEqualMixup(play(`${big}4`), SOLVED_MIXUP)).toBe(true);
      expect(statesEqualMixup(play(`${small} ${small}`), play(big))).toBe(true);
      expect(legalMove(P, big)).toMatchObject({family: fam(small), amount: 2, order: 8});
      expect(legalMove(P, `${big}2`)).toMatchObject({family: fam(small), amount: 4, order: 8});
      expect(legalMove(P, small)).toMatchObject({family: fam(small), amount: 1, order: 8});
    }
    expect(legalMove(P, 'R2')).toMatchObject({family: fam('R'), amount: 2, order: 4});
    expect(Object.keys(buildCatalog(P, P.defaultPrimitives)).sort()).toEqual(
      ['B', 'Bw', 'D', 'Dw', 'E', 'F', 'Fw', 'L', 'Lw', 'M', 'R', 'Rw', 'S', 'U', 'Uw', 'b', 'd', 'e', 'f', 'l', 'm', 'r', 's', 'u', 'x', 'y', 'z'],
    );
    expect(P.defaultPrimitives.map(p => p.symbol)).toEqual(['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'M', 'E', 'S', 'm', 'e', 's', 'x', 'y', 'z']);
  });

  test('lowercase wide aliases turn like the wide moves', () => {
    expect(statesEqualMixup(play('r'), play('Rw'))).toBe(true);
    expect(statesEqualMixup(play("u'"), play("Uw'"))).toBe(true);
  });

  test('moves behave as rigid 3D rotations: the stored orientations are exactly the rotated frames', () => {
    const slotOf = (v: readonly number[]) => MIDDLE_FRAMES.findIndex(f => f.normal.every((c, i) => Math.abs(c - v[i]!) < 1e-6));
    const rotate = (v: THREE.Vector3, axis: readonly number[], angle: number) => v.clone().applyAxisAngle(new THREE.Vector3(...axis).normalize(), angle);
    for (let seed = 1; seed <= 25; seed++) {
      const moves = randomLegal(30, seed);
      // an independent simulation: one explicit (normal, tangent) frame per piece, rotated by every move it is carried by
      const frames = MIDDLE_FRAMES.map(f => ({n: new THREE.Vector3(...f.normal), t: new THREE.Vector3(...f.tangent)}));
      const position = (i: number) => slotOf(frames[i]!.n.toArray());
      let state = SOLVED_MIXUP;
      for (const m of moves) {
        const spec = MIXUP_FAMILIES[m.family]!;
        const angle = spec.sign * (m.reversed ? -1 : 1) * m.amount * ((2 * Math.PI) / spec.order);
        for (let i = 0; i < 18; i++) {
          const coordinate = new THREE.Vector3(...PIECE_BY_ID_MIXUP.get(`MIDDLES:${position(i)}`)!.coordinates).dot(new THREE.Vector3(...spec.axisVec));
          if (!spec.layers.some(l => Math.abs(coordinate - l) < 1e-6)) continue;
          frames[i]!.n = rotate(frames[i]!.n, spec.axisVec, angle);
          frames[i]!.t = rotate(frames[i]!.t, spec.axisVec, angle);
        }
        state = applyMoveMixup(state, m);
      }
      const middles = state.MIDDLES!;
      for (let piece = 0; piece < 18; piece++) {
        const slot = position(piece);
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(middles.pieces[slot]).toBe(piece);
        const ridge = ridgeDirection(slot, middles.orientation[slot]!);
        expect(frames[piece]!.t.distanceTo(new THREE.Vector3(...ridge))).toBeLessThan(1e-6);
      }
      expectInvariants(state);
    }
  });

  test('corners behave as on the 3×3×3 and no slice turn touches them', () => {
    const r = play('R');
    expect(r.CORNERS!.pieces).toEqual([4, 0, 2, 3, 7, 5, 6, 1]);
    for (const text of ['m', 'M2', 'e', 's', "s'", 'E', 'S']) expect(play(text).CORNERS).toEqual(SOLVED_MIXUP.CORNERS);
    expect(play('F').CORNERS!.orientation.filter(o => o !== 0)).toHaveLength(4);
    // M, E, S slices behave as 3×3×3 slices on the 6 centres and 12 edges when the base turn is a quarter
    expect(play('M').MIDDLES!.pieces.slice(0, 6)).not.toEqual([0, 1, 2, 3, 4, 5]);
    expect(play('M2').MIDDLES!.pieces.slice(0, 6)).toEqual([5, 1, 4, 3, 2, 0]);
  });

  test('a 45° slice swaps centres and edges, and the contract examples hold', () => {
    const m = play('m').MIDDLES!;
    // the UB edge stands in the U centre with its ridge along X; the old U centre now lies in the UF slot
    expect(m.pieces[0]).toBe(6 + 2);
    expect(m.pieces[6]).toBe(0);
    expect(axisOf(ridgeDirection(0, m.orientation[0]!))).toEqual([1, 0, 0]);
    // a U turn then swings that ridge across Z
    const mu = play('m U').MIDDLES!;
    expect(axisOf(ridgeDirection(0, mu.orientation[0]!))).toEqual([0, 0, 1]);
  });

  describe('bandaging', () => {
    test.each([
      ['m U m', 2, 'middle slice'],
      ["m U m'", 2, 'middle slice'],
      ["m' U' m", 2, 'middle slice'],
      ['m s', 1, 'standing slice'],
      ["m s'", 1, 'standing slice'],
      ['m e', 1, 'equator slice'],
      ['e R e', 2, 'equator slice'],
      ['e F e', 2, 'equator slice'],
      ['s R s', 2, 'standing slice'],
      ['s U2 R s', 3, 'standing slice'],
      ['m U s', 2, 'standing slice'],
      ['m3 s', 1, 'standing slice'],
      ['m5 e', 1, 'equator slice'],
    ])('%s is blocked at step index %i', (text, index, slice) => {
      const moves = notation(text);
      const result = validateMoves(P, moves);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.index).toBe(index);
      expect(result.move).toEqual(moves[index]!);
      expect(result.reason).toContain(slice);
      expect(() => P.applyMoves(P.solvedState(), moves)).toThrow(IllegalMixupMoveError);
      try { applyMovesMixup(SOLVED_MIXUP, moves); } catch (e) { expect((e as IllegalMixupMoveError).index).toBe(index); }
    });

    test.each([
      "m' R U R' U' m'", "m' R U R' U' m' U R U' R'", "m U R' U' m'", 'm m', 'm m s', 'M s', 'M2 e', 'S m', 'S2 e', "m2 s", 'e U e', "e U' e",
      'm Rw m', 'm x m', 'e y e', 's z s', "m' R2 U2 R2 m", 'm8 s', 'm4 s',
    ])('%s is legal', text => {
      expect(validateMoves(P, notation(text))).toEqual({ok: true});
    });

    test('exactly the blocked turn depends on a ridge across the slice axis, and only odd multiples can be blocked', () => {
      const bent = play('m U');
      // the U centre holds an edge ridge along Z, the F, D and B centres ridges along X: every slice has a centre with a ridge across it
      const turn = (name: string, amount: number): Move => ({family: fam(name), amount, reversed: false});
      for (const amount of [1, 3, 5, 7]) {
        expect(checkMoveMixup(bent, turn('m', amount)).ok).toBe(false);
        expect(checkMoveMixup(bent, {...turn('m', amount), reversed: true}).ok).toBe(false);
        expect(checkMoveMixup(bent, turn('s', amount)).ok).toBe(false); // the D centre holds a ridge across Z
        expect(checkMoveMixup(bent, turn('e', amount)).ok).toBe(false); // the F centre holds a ridge across Y
      }
      // after `m` alone only the turns whose axis every ridge lies along stay open
      const ringed = play('m');
      expect(checkMoveMixup(ringed, move('m')).ok).toBe(true);
      expect(checkMoveMixup(ringed, move('e')).ok).toBe(false);
      expect(checkMoveMixup(ringed, move('s', 1, true)).ok).toBe(false);
      expect(checkMoveMixup(ringed, move('e', 2)).ok).toBe(true);
      for (const amount of [2, 4, 6, 8]) for (const name of ['m', 'e', 's']) expect(checkMoveMixup(bent, turn(name, amount)).ok).toBe(true);
      // faces, wide turns and rotations always turn
      for (const name of ['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw', 'x', 'y', 'z'])
        for (const amount of [1, 2, 3]) expect(checkMoveMixup(bent, turn(name, amount)).ok).toBe(true);
      // a zero net turn is never blocked
      expect(checkMoveMixup(bent, turn('m', 8)).ok).toBe(true);
    });

    test('a ridge parallel to the axis never blocks it, so m m m... walks the whole ring', () => {
      let state = SOLVED_MIXUP;
      for (let i = 0; i < 8; i++) {
        expect(checkMoveMixup(state, move('m')).ok).toBe(true);
        state = applyMoveMixup(state, move('m'));
        expectInvariants(state);
      }
      expect(statesEqualMixup(state, SOLVED_MIXUP)).toBe(true);
    });

    test('a blocked turn can be unblocked again', () => {
      expect(validateMoves(P, notation('m U m')).ok).toBe(false);
      expect(validateMoves(P, notation("m U U' m")).ok).toBe(true);
      expect(validateMoves(P, notation("m U2 U2 m")).ok).toBe(true);
      expect(validateMoves(P, notation("m U' R U2 R' m")).ok).toBe(false);
    });

    test('random legal play keeps every invariant and every turn it makes was allowed', () => {
      for (let seed = 1; seed <= 20; seed++) {
        const moves = randomLegal(60, seed);
        expect(validateMoves(P, moves)).toEqual({ok: true});
        expectInvariants(applyMovesMixup(SOLVED_MIXUP, moves));
      }
    });
  });

  describe('reachability', () => {
    test('a plain U turn flips nothing, an F turn flips four edges, as on the 3×3×3', () => {
      for (const text of ['U', "U'", 'R', 'L2', 'D', 'Rw2', 'U2 D']) expect(flippedEdges(play(text))).toEqual([]);
      expect(flippedEdges(play('F'))).toHaveLength(4);
      expect(flippedEdges(play('B'))).toHaveLength(4);
    });

    test('every turn of the 3×3×3 moves the middles exactly as the 3×3×3 does', () => {
      // MIDDLES holds the 6 centres then the 12 edges; an edge is unflipped at 0 and flipped at 2 where the 3×3×3 says 0 and 1
      const names = CUBE_3X3_FAMILIES;
      const next = rng(99);
      for (let run = 0; run < 40; run++) {
        const cubeMoves: Move[] = [], mixupMoves: Move[] = [];
        for (let i = 0; i < 25; i++) {
          const index = Math.floor(next() * names.length);
          const name = names[index]!;
          const amount = 1 + Math.floor(next() * 3), reversed = next() < 0.5;
          cubeMoves.push({family: index, amount, reversed});
          const slice = 'MES'.indexOf(name);
          mixupMoves.push(slice >= 0 ? {family: fam('mes'[slice]!), amount: amount * 2, reversed} : {family: fam(name), amount, reversed});
        }
        const cube = CUBE_3X3X3.applyMoves(CUBE_3X3X3.solvedState(), cubeMoves);
        const mixup = applyMovesMixup(SOLVED_MIXUP, mixupMoves);
        expect(mixup.CORNERS).toEqual(cube.CORNERS as never);
        expect(mixup.MIDDLES!.pieces.slice(0, 6)).toEqual([...cube.CENTERS!.pieces]);
        expect(mixup.MIDDLES!.orientation.slice(0, 6)).toEqual([...cube.CENTERS!.orientation]);
        expect(mixup.MIDDLES!.pieces.slice(6)).toEqual(cube.EDGES!.pieces.map(piece => piece + 6));
        expect(mixup.MIDDLES!.orientation.slice(6)).toEqual(cube.EDGES!.orientation.map(o => o * 2));
      }
    });

    test("s' U2 s leaves exactly one flipped edge, which an ordinary cube can never do", () => {
      const state = play("s' U2 s");
      const middles = state.MIDDLES!;
      // every piece is in a slot of its own kind, so the edge flip parity is directly comparable with the 3×3×3's
      expect(middles.pieces.every((piece, slot) => piece < 6 === slot < 6)).toBe(true);
      expect(flippedEdges(state)).toEqual([7]);
      const analysis = P.analyzeEffect(state);
      expect(analysis.orientationChanges.find(e => e.id === 'MIDDLES:7')).toMatchObject({change: 'half', moved: false, orientation: 2});
      expectInvariants(state);
      // on a 3×3×3 every sequence flips an even number of edges
      for (let seed = 1; seed <= 30; seed++) {
        const s = applyMovesMixup(SOLVED_MIXUP, randomLegal(25, seed).filter(m => MIXUP_FAMILIES[m.family]!.order === 4));
        expect(flippedEdges(s).length % 2).toBe(0);
      }
    });

    test('random legal walks keep the corner twist and the quarter-turn rules', () => {
      for (let seed = 40; seed < 70; seed++) expectInvariants(applyMovesMixup(SOLVED_MIXUP, randomLegal(80, seed)));
    });
  });

  describe('simplification', () => {
    const same = (a: readonly Move[], b: readonly Move[]) => expect(statesEqualMixup(applyMovesMixup(SOLVED_MIXUP, a), applyMovesMixup(SOLVED_MIXUP, b))).toBe(true);

    test('merges and cancels modulo each family order', () => {
      expect(simplifyMixup(notation("m m'"))).toEqual([]);
      expect(simplifyMixup(notation('m m'))).toEqual(notation('M'));
      expect(simplifyMixup(notation('M M'))).toEqual(notation('M2'));
      expect(simplifyMixup(notation('m4'))).toEqual(notation('M2'));
      expect(simplifyMixup(notation('m8'))).toEqual([]);
      expect(simplifyMixup(notation('m m m m m m m m'))).toEqual([]);
      expect(simplifyMixup(notation('m m m'))).toEqual(notation('m3'));
      expect(simplifyMixup(notation('m5'))).toEqual(notation("m3'"));
      expect(simplifyMixup(notation("m M'"))).toEqual(notation("m'"));
      expect(simplifyMixup(notation("R R'"))).toEqual([]);
      expect(simplifyMixup(notation('U U U'))).toEqual(notation("U'"));
      expect(simplifyMixup(notation('M R'))).toEqual(notation('R M')); // same-axis turns commute and sort by family
      expect(P.simplifyMoves([])).toEqual([]);
    });

    test('keeps both the final state and legality of every step on random playable sequences', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const moves = randomLegal(10 + (seed % 40), seed * 31);
        const simplified = simplifyMixup(moves);
        same(moves, simplified);
        expect(validateMoves(P, simplified)).toEqual({ok: true});
        expect(simplified.length).toBeLessThanOrEqual(moves.length);
      }
    });

    test('never introduces an illegal intermediate state', () => {
      // `m U2 m' ...`: m must stay apart from m' by U2 turns (they swing a ridge); merging is only valid for the whole product
      for (const text of ["m U m' U'", "m R2 m' L2", "m U2 m U2 m", "e R2 e' R2", "s m2 s' m2", "m Rw2 m' Lw2"]) {
        const moves = notation(text);
        if (!validateMoves(P, moves).ok) { expect(simplifyMixup(moves)).toEqual(moves); continue; }
        const simplified = simplifyMixup(moves);
        same(moves, simplified);
        expect(validateMoves(P, simplified)).toEqual({ok: true});
      }
      // a sequence that is not playable is returned unchanged
      const blocked = notation("m U m R R'");
      expect(simplifyMixup(blocked)).toEqual(blocked);
      // equal turns separated by a turn that changes what the later slice turn sees stay apart
      const legal = notation('m U2 m');
      expect(validateMoves(P, legal).ok).toBe(true);
      expect(simplifyMixup(legal).length).toBe(3);
    });
  });

  describe('view mapping', () => {
    test('conjugation round-trips every move through every view', () => {
      for (const view of CUBOID_VIEWS) {
        for (let family = 0; family < MIXUP_FAMILIES.length; family++) {
          for (const amount of [1, 2, 3, 4]) {
            for (const reversed of [false, true]) {
              const m: Move = {family, amount, reversed};
              const mapped = mapMixupMove(view.id, m);
              expect(unmapMixupMove(view.id, mapped)).toEqual(m);
              expect(MIXUP_FAMILIES[mapped.family]!.group).toBe(MIXUP_FAMILIES[family]!.group);
              expect(MIXUP_FAMILIES[mapped.family]!.order).toBe(MIXUP_FAMILIES[family]!.order);
              expect(mapped.amount).toBe(amount);
            }
          }
        }
      }
    });

    test('views are exact symmetries of the puzzle', () => {
      // the front of a right-hand view is the world right; a 45° slice stays a 45° slice
      expect(mapMixupMove('iso-ubr', move('F'))).toEqual(move('R'));
      expect(mapMixupMove('iso-ufr', move('U', 2, true))).toEqual(move('U', 2, true));
      expect(mapMixupMove('iso-ubl', move('m'))).toEqual(move('m', 1, true));
      expect(mapMixupMove('iso-ubr', move('s'))).toEqual(move('m', 1, true));
      expect(mapMixupMove('top', move('F'))).toEqual(move('U'));
      expect(mapMixupMove('bottom', move('U'))).toEqual(move('F', 1, false));
      // the views are rotations of the whole puzzle, so what a named sequence may do never depends on the view
      const texts = ['m U m', 'm s', 'e R e', 's R s', 'e U e', "m' R U R' U' m' U R U' R'", "s' U2 s", 'M2 e s'];
      const front = texts.map(text => validateMoves(P, resolveWorkspaceMoves(P, P.defaultPrimitives, 'iso-ufr', compileOk(text))).ok);
      expect(front).toEqual([false, false, false, false, true, true, true, false]);
      for (const view of CUBOID_VIEWS) {
        const here = texts.map(text => validateMoves(P, resolveWorkspaceMoves(P, P.defaultPrimitives, view.id, compileOk(text))).ok);
        expect(here).toEqual(front);
      }
    });

    test('a view-relative sequence plays the conjugated physical moves and names them back', () => {
      const mapped = resolveWorkspaceMoves(P, P.defaultPrimitives, 'iso-ubr', compileOk('F2 U'));
      expect(mapped[0]).toEqual({family: fam('R'), amount: 2, reversed: false});
      expect(mapped.map(m => formatPhysicalMove(P, P.defaultPrimitives, 'iso-ubr', m)).join(' ')).toBe('F2 U');
      for (const view of ['iso-ufr', 'iso-ubr', 'bottom']) {
        const text = "m' R U R' U' M2 s' e2";
        const physical = resolveWorkspaceMoves(P, P.defaultPrimitives, view, compileOk(text));
        expect(physical.map(m => formatPhysicalMove(P, P.defaultPrimitives, view, m)).join(' ')).toBe("m' R U R' U' M2 s' E");
      }
    });
  });

  describe('formatting', () => {
    const fmt = (m: Move, primitives = P.defaultPrimitives) => formatPhysicalMove(P, primitives, 'iso-ufr', m);
    test('amounts on the order-8 slices are named M, M2 and m', () => {
      expect(fmt(move('m'))).toBe('m');
      expect(fmt(move('m', 1, true))).toBe("m'");
      expect(fmt(move('m', 2))).toBe('M');
      expect(fmt(move('m', 2, true))).toBe("M'");
      expect(fmt(move('m', 4))).toBe('M2');
      expect(fmt(move('m', 4, true))).toBe("M2'");
      expect(fmt(move('e', 2))).toBe('E');
      expect(fmt(move('s', 2, true))).toBe("S'");
      expect(fmt(move('e', 4))).toBe('E2');
      expect(fmt(move('s', 4))).toBe('S2');
      expect(fmt(move('m', 3))).toBe('m3');
      expect(fmt(move('m', 6))).toBe('M3');
      expect(fmt(move('m', 8))).toBe('M4');
      expect(fmt(move('R', 2))).toBe('R2');
      expect(fmt(move('R', 1, true))).toBe("R'");
    });

    test('without M E S primitives the slices fall back to the 45° primitive', () => {
      const only = P.defaultPrimitives.filter(p => !'MES'.includes(p.symbol));
      expect(fmt(move('m', 2), only)).toBe('m2');
      expect(fmt(move('m', 4), only)).toBe('m4');
      expect(fmt(move('m', 2, true), only)).toBe("m2'");
      expect(fmt(move('s', 1), only)).toBe('s');
    });

    test('the other puzzles name their moves as before', () => {
      for (const puzzle of [CUBE_3X3X3, SUPER_3X3X3]) {
        const family = puzzle.legalMoves.find(l => l.id === 'R')!.family;
        expect(formatPhysicalMove(puzzle, puzzle.defaultPrimitives, 'iso-ufr', {family, amount: 2, reversed: false})).toBe('R2');
        expect(formatPhysicalMove(puzzle, puzzle.defaultPrimitives, 'iso-ufr', {family, amount: 3, reversed: false})).toBe('R3');
      }
    });

    test('text compiled with the default catalog round-trips through the notation', () => {
      for (const text of ["m' R U R' U' m'", 'M2 E S', 'e3 e5 U', "Rw u m3 m3'"]) {
        const own = compileOk(text);
        const physical = resolveWorkspaceMoves(P, P.defaultPrimitives, P.defaultView, own);
        const named = physical.map(m => formatPhysicalMove(P, P.defaultPrimitives, P.defaultView, m)).join(' ');
        expect(statesEqualMixup(applyMovesMixup(SOLVED_MIXUP, physical), applyMovesMixup(SOLVED_MIXUP, notation(named)))).toBe(true);
      }
    });
  });

  describe('analysis', () => {
    test('is the identity only for the solved state and reports every orbit', () => {
      expect(analyzeEffectMixup(SOLVED_MIXUP)).toEqual({identity: true, cycles: [], affected: [], orientationChanges: []});
      const a = analyzeEffectMixup(play('m'));
      expect(a.identity).toBe(false);
      expect(a.cycles.every(c => c.orbit === 'MIDDLES')).toBe(true);
      expect(a.cycles.map(c => c.cycle.length)).toEqual([8]); // the whole ring of eight slots turns one step
      for (const effect of a.affected) expect(effect.kind).toBe(effect.index < 6 ? 'center' : 'edge');
      // the pieces carried through the ring all moved
      expect(a.affected).toHaveLength(8);
      expect(analyzeEffectMixup(play('R')).cycles.some(c => c.orbit === 'CORNERS')).toBe(true);
      expect(analyzeEffectMixup(play('M4')).identity).toBe(true);
    });

    test('centres and edges swap slots inside one MIDDLES cycle', () => {
      const a = analyzeEffectMixup(play('m'));
      for (const {cycle} of a.cycles) {
        expect(cycle.some(i => i < 6)).toBe(true);
        expect(cycle.some(i => i >= 6)).toBe(true);
      }
      const changes = analyzeEffectMixup(play("m' R U R' U' m'")).orientationChanges.filter(c => c.orbit === 'MIDDLES');
      expect(changes.every(c => ['quarter-cw', 'half', 'quarter-ccw'].includes(c.change))).toBe(true);
    });
  });

  describe('sync codec', () => {
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    test('accepts and round-trips mixup 3×3×3 library entries, operations and snapshots', () => {
      const entry = {version: 1 as const, id: id(1), puzzle: 'mixup-3x3x3', notation: 1 as const, name: 'ridge', expression: "m' R U R' U' m'", bindings: []};
      expect(decodeEntry(entry)).toEqual(entry);
      const scoped = {...entry, id: id(2), puzzle: `mixup-3x3x3:${id(3)}`};
      expect(decodeEntry(scoped)).toEqual(scoped);
      const put = {version: 1 as const, id: id(4), deviceId: id(5), kind: 'put' as const, entry};
      expect(canonical(decodeOperation(JSON.parse(JSON.stringify(put))))).toBe(canonical(put));
      const del = {version: 1 as const, id: id(6), deviceId: id(5), kind: 'delete' as const, entryId: id(1), puzzle: 'mixup-3x3x3'};
      expect(decodeOperation(del)).toEqual(del);
      const snapshot = {
        version: 1 as const, revision: 2,
        records: [{id: id(1), puzzle: 'mixup-3x3x3', revision: 2, operationId: id(4), deviceId: id(5), deleted: false, entry}],
      };
      expect(decodeSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
      expect(() => decodeEntry({...entry, puzzle: 'mixup-9x9x9'})).toThrow();
    });

    test('accepts synced workspaces of the puzzle with its own primitives', () => {
      const workspace = {
        id: id(10), puzzleId: 'mixup-3x3x3', name: 'my mixup 3×3×3', background: '#fdf1e6', defaultView: 'iso-ufr',
        primitives: P.defaultPrimitives.map(p => ({...p})), libraryKey: `mixup-3x3x3:${id(10)}`,
      };
      expect(decodeSyncedWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
      const op = {version: 1 as const, kind: 'put' as const, workspace};
      expect(decodeWorkspaceOperation(JSON.parse(JSON.stringify(op)))).toEqual(op);
      expect(() => decodeSyncedWorkspace({...workspace, puzzleId: 'mixup-9x9x9'})).toThrow();
    });
  });

  describe('3D geometry and rendering', () => {
    const spec = createMixupVisualSpec();
    const rotated = (point: THREE.Vector3, quaternion: THREE.Quaternion) => point.clone().applyQuaternion(quaternion);
    const moved = (poses: Map<string, {quaternion: THREE.Quaternion}>, base: Map<string, {quaternion: THREE.Quaternion}>, id: string) =>
      poses.get(id)!.quaternion.angleTo(base.get(id)!.quaternion) > 1e-6;
    const solvedPoses = spec.computePoses(SOLVED_MIXUP);
    const close = (a: THREE.Vector3, b: THREE.Vector3) => expect(a.distanceTo(b)).toBeLessThan(1e-9);

    test('has the authentic Mixup proportions', () => {
      expect(MIXUP_H).toBe(1.5);
      expect(MIXUP_C).toBeCloseTo(0.62132, 5);
      expect(MIXUP_C).toBeCloseTo(MIXUP_H * (Math.SQRT2 - 1), 12);
      expect(MIXUP_OUTER).toBeCloseTo(0.87868, 5);
      expect(MIXUP_C + MIXUP_OUTER).toBeCloseTo(MIXUP_H, 12);
      // 2c, the bevel of a centre, equals the diagonal of the edge slot's square cross-section
      expect(2 * MIXUP_C).toBeCloseTo(Math.SQRT2 * MIXUP_OUTER, 12);
      const corner = mixupPieceShape(PIECE_BY_ID_MIXUP.get('CORNERS:0')!);
      expect(corner.size.toArray()).toEqual([MIXUP_OUTER, MIXUP_OUTER, MIXUP_OUTER]);
      close(corner.center, new THREE.Vector3(1, 1, 1).multiplyScalar((MIXUP_H + MIXUP_C) / 2));
      expect(corner.stickers).toHaveLength(3);
      const center = mixupPieceShape(PIECE_BY_ID_MIXUP.get('MIDDLES:0')!);
      expect(center.size.x).toBeCloseTo(2 * MIXUP_C, 12);
      expect(center.size.z).toBeCloseTo(2 * MIXUP_C, 12);
      expect(center.size.y).toBeCloseTo(CENTER_DEPTH, 12);
      expect(center.stickers).toHaveLength(1);
      expect(center.stickers[0]!.width).toBeLessThan(2 * MIXUP_C);
      expect(center.stickers[0]!.position.y).toBeCloseTo(MIXUP_H, 2);
      const edge = mixupPieceShape(PIECE_BY_ID_MIXUP.get('MIDDLES:6')!); // UF: ridge along X
      expect(edge.size.toArray().map(v => +v.toFixed(9))).toEqual([2 * MIXUP_C, MIXUP_OUTER, MIXUP_OUTER].map(v => +v.toFixed(9)));
      close(edge.center, new THREE.Vector3(0, (MIXUP_C + MIXUP_H) / 2, (MIXUP_C + MIXUP_H) / 2));
      expect(edge.stickers.map(s => s.face)).toEqual(['U', 'F']);
      for (const piece of PIECES_MIXUP)
        for (const s of mixupPieceShape(piece).stickers) {
          expect(new THREE.Vector3().crossVectors(s.u, s.v).distanceTo(s.normal)).toBeLessThan(1e-9);
          // every sticker lies on the outside of the home cube, at H from the centre along its normal
          expect(s.position.dot(s.normal)).toBeGreaterThan(MIXUP_H - 1e-9);
          expect(s.position.dot(s.normal)).toBeLessThan(MIXUP_H + 0.01);
        }
    });

    test('builds 26 pieces with 54 stickers, each pickable by its home face', () => {
      const scene = new THREE.Scene();
      const built = spec.buildPieces(scene, item => item);
      expect(built.pieces.size).toBe(26);
      let stickers = 0;
      for (const [id, view] of built.pieces) {
        const info = PIECE_BY_ID_MIXUP.get(id)!;
        stickers += view.stickers.size;
        expect(view.stickers.size).toBe(info.faces.length);
        expect(view.body.userData.id).toBe(id);
        for (const face of info.faces) expect(spec.parseSticker(`${id}/${face}`)).toEqual({piece: id, face});
      }
      expect(stickers).toBe(54);
      expect(spec.parseSticker('MIDDLES:18/U')).toBeNull();
      expect(spec.parseSticker('MIDDLES:0/F')).toBeNull();
      expect(spec.parseSticker('CORNERS:7/D')).toEqual({piece: 'CORNERS:7', face: 'D'});
    });

    test('solved poses are the identity and the end of a turn is exactly the state after it', () => {
      expect(solvedPoses.size).toBe(26);
      for (const pose of solvedPoses.values()) {
        expect(pose.position.length()).toBe(0);
        expect(pose.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-9);
      }
      for (const [text, name] of [['m', 'm'], ["e'", 'e'], ['s', 's'], ['R', 'R'], ['M2', 'm'], ['Uw', 'Uw'], ['z', 'z']] as const) {
        const turn = notation(text)[0]!;
        expect(MIXUP_FAMILIES[turn.family]!.name).toBe(name);
        const end = spec.computePoses(SOLVED_MIXUP, {move: turn, progress: 1});
        const after = spec.computePoses(play(text));
        for (const [id, pose] of after) expect(end.get(id)!.quaternion.angleTo(pose.quaternion)).toBeLessThan(1e-6);
        // and the turn is continuous: a hair before the end is a hair away
        const nearEnd = spec.computePoses(SOLVED_MIXUP, {move: turn, progress: 0.999});
        for (const [id, pose] of after) expect(nearEnd.get(id)!.quaternion.angleTo(pose.quaternion)).toBeLessThan(0.05);
      }
    });

    test('a 45° turn animates through its 45° and moves only the ring of the slice', () => {
      const half = spec.computePoses(SOLVED_MIXUP, {move: move('m'), progress: 0.5});
      const carried = new Set(['MIDDLES:0', 'MIDDLES:2', 'MIDDLES:4', 'MIDDLES:5', 'MIDDLES:6', 'MIDDLES:8', 'MIDDLES:10', 'MIDDLES:12']);
      for (const [id] of half) expect(moved(half, solvedPoses, id)).toBe(carried.has(id));
      expect(half.get('MIDDLES:0')!.quaternion.angleTo(solvedPoses.get('MIDDLES:0')!.quaternion)).toBeCloseTo(Math.PI / 8, 9);
      const quarter = spec.computePoses(SOLVED_MIXUP, {move: move('m', 2), progress: 1}).get('MIDDLES:0')!;
      expect(quarter.quaternion.angleTo(solvedPoses.get('MIDDLES:0')!.quaternion)).toBeCloseTo(Math.PI / 2, 6);
      const m135 = spec.computePoses(SOLVED_MIXUP, {move: move('m', 3), progress: 0.5});
      expect(m135.get('MIDDLES:0')!.quaternion.angleTo(solvedPoses.get('MIDDLES:0')!.quaternion)).toBeCloseTo((3 * Math.PI) / 8, 9);
      const half180 = spec.computePoses(SOLVED_MIXUP, {move: move('m', 4), progress: 0.5});
      expect(half180.get('MIDDLES:0')!.quaternion.angleTo(solvedPoses.get('MIDDLES:0')!.quaternion)).toBeCloseTo(Math.PI / 2, 6);
      const face = spec.computePoses(SOLVED_MIXUP, {move: move('U'), progress: 0.5});
      expect(face.get('CORNERS:0')!.quaternion.angleTo(solvedPoses.get('CORNERS:0')!.quaternion)).toBeCloseTo(Math.PI / 4, 9);
      expect(moved(face, solvedPoses, 'MIDDLES:0')).toBe(true); // the U centre turns with its layer
      expect(moved(face, solvedPoses, 'MIDDLES:1')).toBe(false); // the L centre does not
      expect(moved(face, solvedPoses, 'MIDDLES:6')).toBe(true); // the UF edge does
      const whole = spec.computePoses(SOLVED_MIXUP, {move: move('y'), progress: 0.5});
      for (const id of whole.keys()) expect(moved(whole, solvedPoses, id)).toBe(true);
    });

    test('a centre in an edge slot lies as a 45° bevel exactly on the slot, an edge in a centre slot stands as a ridge of height c', () => {
      const state = play('m');
      const poses = spec.computePoses(state);
      // the U centre lies in the UF slot: its sticker faces the bisector, H from the centre, and spans exactly the slot's inner corners
      const center = mixupPieceShape(PIECE_BY_ID_MIXUP.get('MIDDLES:0')!);
      const q = poses.get('MIDDLES:0')!.quaternion;
      const bisector = new THREE.Vector3(0, 1, 1).normalize();
      close(rotated(center.stickers[0]!.normal, q), bisector);
      expect(rotated(center.stickers[0]!.position, q).dot(bisector)).toBeCloseTo(MIXUP_H, 2);
      const ends = [new THREE.Vector3(0, MIXUP_H, MIXUP_C), new THREE.Vector3(0, MIXUP_H, -MIXUP_C)].map(p => rotated(p, q));
      const corners = [new THREE.Vector3(0, MIXUP_C, MIXUP_H), new THREE.Vector3(0, MIXUP_H, MIXUP_C)];
      expect(ends.some(e => e.distanceTo(corners[0]!) < 1e-9)).toBe(true);
      expect(ends.some(e => e.distanceTo(corners[1]!) < 1e-9)).toBe(true);
      // the UB edge stands in the U slot: its crest line rises c above the face, its ridge runs along X
      const edge = mixupPieceShape(PIECE_BY_ID_MIXUP.get('MIDDLES:8')!);
      const qe = poses.get('MIDDLES:8')!.quaternion;
      const crest = rotated(new THREE.Vector3(0, MIXUP_H, -MIXUP_H), qe);
      close(crest, new THREE.Vector3(0, MIXUP_H + MIXUP_C, 0));
      // the two stickers become the two slopes of a roof, each tilted 45° from the face
      for (const s of edge.stickers) expect(Math.abs(rotated(s.normal, qe).y)).toBeCloseTo(Math.SQRT1_2, 9);
      const topCorners = [new THREE.Vector3(0, MIXUP_H, -MIXUP_C), new THREE.Vector3(0, MIXUP_C, -MIXUP_H)];
      expect(rotated(topCorners[0]!, qe).y).toBeGreaterThan(MIXUP_H - 1e-9);
      // after a U turn the ridge lies across Z, and `s` is still legal there but `m` is not
      expect(axisOf(ridgeDirection(0, play('m U').MIDDLES!.orientation[0]!))).toEqual([0, 0, 1]);
    });

    test('the pieces of any reachable state stay inside the 3D envelope of the mechanism', () => {
      for (let seed = 1; seed <= 10; seed++) {
        const state = applyMovesMixup(SOLVED_MIXUP, randomLegal(40, seed + 500));
        const poses = spec.computePoses(state);
        expect(poses.size).toBe(26);
        for (const [id, pose] of poses) {
          const shape = mixupPieceShape(PIECE_BY_ID_MIXUP.get(id)!);
          for (const sticker of shape.stickers) {
            const p = rotated(sticker.position, pose.quaternion);
            // nothing pokes further than the ridge of an edge standing in a centre slot
            expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(MIXUP_H + MIXUP_C + 1e-6);
          }
        }
      }
    });

    test('sticker picking: a ray at any sticker hits its own piece, with the right face', () => {
      for (const text of ['', "m' R U R' U' m'", 'm', "s' U2 s", 'M E2 S']) {
        const state = play(text);
        const scene = new THREE.Scene();
        const built = spec.buildPieces(scene, item => item);
        for (const [id, pose] of spec.computePoses(state)) {
          const group = built.pieces.get(id)!.group;
          group.position.copy(pose.position);
          group.quaternion.copy(pose.quaternion);
        }
        scene.updateMatrixWorld(true);
        const bodies = [...built.pieces.values()].map(v => v.body);
        const raycaster = new THREE.Raycaster();
        for (const [id, view] of built.pieces) {
          for (const [face, sticker] of view.stickers) {
            const world = new THREE.Vector3(), q = new THREE.Quaternion();
            sticker.matrixWorld.decompose(world, q, new THREE.Vector3());
            const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
            raycaster.set(world.clone().addScaledVector(normal, 0.5), normal.clone().negate());
            const hit = raycaster.intersectObjects(bodies, false)[0]!;
            expect(hit.object.userData.id).toBe(id);
            // the scene picks the sticker whose rotated normal best matches the struck body face
            const struck = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
            let best = '', score = -Infinity;
            for (const letter of view.stickers.keys()) {
              const s = view.stickerNormal(letter).applyQuaternion(view.group.quaternion).dot(struck);
              if (s > score) { score = s; best = letter; }
            }
            expect(best).toBe(face);
          }
        }
      }
    });

    test('the analytics overlay anchors every slot, including centres and edges that swapped', () => {
      const cameras = [new THREE.Vector3(8, 8, 8), new THREE.Vector3(-8, 8, 8), new THREE.Vector3(8, 8, -8), new THREE.Vector3(-8, 8, -8), new THREE.Vector3(8, -8, 8), new THREE.Vector3(-8, -8, -8)];
      const kinds = new Set<string>();
      for (const text of ['m', "m' R U R' U' m'", 'R', "s' U2 s", 'M E2 S', 'F', "m U R' U' m'", 'm e2 m', "R U R' U' m' L2 m"]) {
        const state = play(text);
        const analysis = P.analyzeEffect(state);
        for (const camera of cameras) {
          const items = spec.computeOverlay(analysis, new Set(), camera);
          for (const item of items) {
            kinds.add(item.kind);
            for (const arc of item.arcs) for (const p of arc) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
            if (item.kind === 'cycle') {
              // an arrow never dives into the cube: every sample stays outside the core cube
              for (const arc of item.arcs) for (const p of arc) expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeGreaterThan(MIXUP_H - 1e-6);
              expect(item.ids.every(i => /^(CORNERS|MIDDLES):\d+$/.test(i))).toBe(true);
            }
          }
        }
        const focus = spec.focusSet(analysis, 'MIDDLES:0');
        expect(focus.has('MIDDLES:0')).toBe(true);
        for (const cycle of analysis.cycles) if (cycle.orbit === 'MIDDLES' && cycle.cycle.includes(0)) for (const i of cycle.cycle) expect(focus.has(`MIDDLES:${i}`)).toBe(true);
        expect(spec.focusSet(analysis, null).size).toBe(0);
      }
      expect([...kinds].sort()).toEqual(['cycle', 'flip', 'rotation', 'twist']);
    });

    test('a single m seen from the default view draws its visible middle marks', () => {
      // the default camera looks from (1,1,1); the ring of eight wraps behind the cube, the visible centre and ridge marks remain
      const camera = new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(9.3);
      const items = spec.computeOverlay(P.analyzeEffect(play('m')), new Set(), camera);
      expect(items.some(item => item.kind === 'cycle')).toBe(false);
      expect(items.map((item): string => (item.kind === 'cycle' ? '' : item.id)).sort()).toEqual(['MIDDLES:0', 'MIDDLES:6', 'MIDDLES:8']);
    });

    test('overlay samples stay out of every rendered piece body on a shape-shifted puzzle', () => {
      const cameras = [new THREE.Vector3(8, 8, 8), new THREE.Vector3(-8, 8, 8), new THREE.Vector3(8, 8, -8), new THREE.Vector3(-8, 8, -8), new THREE.Vector3(8, -8, 8), new THREE.Vector3(-8, -8, -8), new THREE.Vector3(0, 10, 3)];
      let ridgeSamples = 0;
      for (const text of ['m U', 'm', "m' R U R' U' m'"]) {
        const state = play(text);
        const analysis = P.analyzeEffect(state);
        // the rendered bodies, built from the public poses and piece shapes
        const poses = spec.computePoses(state);
        const bodies = PIECES_MIXUP.map(piece => {
          const shape = mixupPieceShape(piece);
          const q = poses.get(piece.id)!.quaternion;
          return {center: shape.center.clone().applyQuaternion(q), half: shape.size.clone().multiplyScalar(0.5), inverse: q.clone().invert()};
        });
        const strictlyInside = (p: THREE.Vector3) => bodies.some(b => {
          const l = p.clone().sub(b.center).applyQuaternion(b.inverse);
          return Math.abs(l.x) < b.half.x - 1e-3 && Math.abs(l.y) < b.half.y - 1e-3 && Math.abs(l.z) < b.half.z - 1e-3;
        });
        for (const camera of cameras) {
          for (const item of spec.computeOverlay(analysis, new Set(), camera))
            for (const arc of item.arcs) for (const p of arc) {
              expect(strictlyInside(p)).toBe(false);
              if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > MIXUP_H + 0.3) ridgeSamples++;
            }
        }
      }
      // the ridge case is really exercised: some samples ride above the face level
      expect(ridgeSamples).toBeGreaterThan(0);
    });

    test('overlay items do not overlap: no two items share a point and marks stay clear of arrow ends', () => {
      const camera = new THREE.Vector3(8, 8, 8);
      const key = (p: THREE.Vector3) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
      for (const text of ["m' R U R' U' m'", "s' U2 s", 'M E2 S F', 'm e2 m2', "m' R U R' U' m' U R U' R'"]) {
        const analysis = P.analyzeEffect(play(text));
        const items = spec.computeOverlay(analysis, new Set(), camera);
        const ends = new Map<string, number>();
        items.forEach((item, i) => {
          if (item.kind !== 'cycle') return;
          for (const arc of item.arcs) for (const p of [arc[0]!, arc[arc.length - 1]!]) {
            const owner = ends.get(key(p));
            // the two ends of one arrow of a swap are different points; two arrows never share an end
            expect(owner === undefined || owner === i).toBe(true);
            ends.set(key(p), i);
          }
        });
        const marks = items.filter(i => i.kind !== 'cycle');
        const seen = new Set<string>();
        for (const mark of marks) {
          expect(seen.has((mark as {id: string}).id)).toBe(false);
          seen.add((mark as {id: string}).id);
        }
        // a mark and an arrow end never coincide
        for (const mark of marks) for (const arc of mark.arcs) for (const p of arc) expect(ends.has(key(p))).toBe(false);
      }
    });
  });
});
