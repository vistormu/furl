import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {
  applyMove, BANDAGED_3X3_CATALOG, BANDAGED_3X3_FAMILIES, compileLibrary, composerSource, createBandaged3x3, CUBE_3X3_FAMILIES, defaultCatalog,
  getPuzzle, IllegalBandagedMoveError, mirrorMoves, PIECES_3X3, POCKET_CUBE, PUZZLES, resolveCubie, resolveWorkspaceMoves, SOLVED_3X3, validateBlocks, validateMoves,
  type CubeState3x3, type Move, type PuzzleState,
} from '../../src/domain/index.ts';
import {blockedMoveMessage} from '../../src/domain/puzzles.ts';
import {getPuzzle as getBuiltinPuzzle} from '../../src/domain/builtin.ts';
import {decodeSyncedWorkspace} from '../../src/storage/workspace-codec.ts';
import {createBandaged3x3VisualSpec, fusedEdgePositions, fusedStickerGeometry} from '../../src/renderer/bandaged3x3.ts';

const P = POCKET_CUBE.definition;
const fam = (name: string) => CUBE_3X3_FAMILIES.indexOf(name as never);
const turn = (name: string, amount = 1, reversed = false): Move => ({family: fam(name), amount, reversed});
const ALL = CUBE_3X3_FAMILIES.map(String);

function notation(text: string, puzzle = P): Move[] {
  const result = compileLibrary([composerSource('t', text)], 't', {catalog: defaultCatalog(puzzle)});
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves);
}
const play = (text: string, from: PuzzleState = SOLVED_3X3) => P.applyMoves(from, notation(text));
const legalFaces = (state: PuzzleState) => ALL.filter(name => P.checkMove!(state, turn(name)).ok);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function randomLegal(length: number, seed: number): Move[] {
  const next = rng(seed);
  const moves: Move[] = [];
  let state: PuzzleState = SOLVED_3X3;
  while (moves.length < length) {
    const move: Move = {family: Math.floor(next() * 18), amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5};
    if (!P.checkMove!(state, move).ok) continue;
    moves.push(move);
    state = P.applyMoves(state, [move]);
  }
  return moves;
}

/** Current coordinates of a solved cubie in a state. */
function whereIs(state: PuzzleState, id: string): readonly number[] {
  const piece = PIECES_3X3.find(p => p.id === id)!;
  const slot = state[piece.orbit]!.pieces.indexOf(piece.index);
  return PIECES_3X3.find(p => p.orbit === piece.orbit && p.index === slot)!.coordinates;
}
const distance = (a: readonly number[], b: readonly number[]) => Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) + Math.abs(a[2]! - b[2]!);

describe('block validation', () => {
  test('cubies are named by faces in any order or by piece id', () => {
    expect(resolveCubie('DFR').faces).toBe('DRF');
    expect(resolveCubie('RFD').id).toBe(resolveCubie('DRF').id);
    expect(resolveCubie('CORNERS:0').faces).toBe('UFR');
    expect(resolveCubie('U').kind).toBe('center');
    expect(() => resolveCubie('UD')).toThrow(/unknown/);
    expect(() => resolveCubie('X')).toThrow(/unknown/);
  });

  test('rejects duplicates, single cubies and blocks that are not face-connected', () => {
    expect(() => validateBlocks([['U', 'UF'], ['UF', 'F']])).toThrow(/more than one block/);
    expect(() => validateBlocks([['U', 'UF', 'FU']])).toThrow(/more than one block/);
    expect(() => validateBlocks([['U']])).toThrow(/at least two/);
    expect(() => validateBlocks([['UFR', 'U']])).toThrow(/not face-connected/);
    expect(() => validateBlocks([['UF', 'UB']])).toThrow(/not face-connected/);
    expect(validateBlocks([['UF', 'U', 'UB']])[0]!.map(p => p.faces)).toEqual(['UF', 'U', 'UB']);
    expect(() => createBandaged3x3({id: 'bad', name: 'bad', thumbnailSequence: '', heroSequence: '', blocks: [['UFR', 'DBL']]})).toThrow();
  });

  test('checks views and the default view', () => {
    const base = {id: 'v', name: 'v', thumbnailSequence: '', heroSequence: '', blocks: [['U', 'UF']]};
    expect(() => createBandaged3x3({...base, views: []})).toThrow(/at least one view/);
    expect(() => createBandaged3x3({...base, defaultView: 'nowhere'})).toThrow(/not one of its views/);
    expect(createBandaged3x3(base).definition.defaultView).toBe('iso-ufr');
    const only = [{id: 'side', label: 'side', direction: [1, 0, 0] as const}];
    expect(createBandaged3x3({...base, views: only}).definition.defaultView).toBe('side');
    expect(() => createBandaged3x3({...base, views: only, defaultView: 'iso-ufr'})).toThrow(/not one of its views/);
  });

  test('the pocket cube partitions 18 cubies into six blocks and leaves eight singletons', () => {
    expect(POCKET_CUBE.blocks.map(b => b.length)).toEqual([4, 4, 4, 2, 2, 2]);
    const singles = PIECES_3X3.filter(p => !POCKET_CUBE.blockOf.has(p.id)).map(p => p.faces).sort();
    expect(singles).toEqual(['DLB', 'F', 'FR', 'R', 'U', 'UF', 'UFR', 'UR'].sort());
  });
});

describe('move legality', () => {
  test('from solved only D, L, B, their wide complements and rotations turn', () => {
    expect(legalFaces(SOLVED_3X3)).toEqual(['D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'x', 'y', 'z']);
    for (const name of ['U', 'F', 'R', 'M', 'E', 'S', 'Dw', 'Bw', 'Lw']) {
      const check = P.checkMove!(SOLVED_3X3, turn(name));
      expect(check.ok).toBe(false);
      if (!check.ok) expect(check.reason).toMatch(/^the cut would split the bandaged block \{/);
    }
  });

  test('legality agrees with the layers bend turns', () => {
    for (const [family, spec] of BANDAGED_3X3_FAMILIES.entries()) {
      const moved = applyMove(SOLVED_3X3, {family, amount: 1, reversed: false});
      for (const piece of PIECES_3X3) {
        const data = moved[piece.orbit];
        const changed = data.pieces[piece.index] !== piece.index || data.orientation[piece.index] !== 0;
        const inside = spec.layers.some(l => Math.abs(piece.coordinates[spec.axisIndex] - l) < 1e-9);
        expect(changed).toBe(inside);
      }
    }
  });

  test('turns unlock and lock faces as the blocks move', () => {
    expect(P.checkMove!(play("D L'"), turn('F')).ok).toBe(true);
    expect(P.checkMove!(play("D' B"), turn('R')).ok).toBe(true);
    expect(P.checkMove!(play("L B'"), turn('U')).ok).toBe(true);
    expect(P.checkMove!(play('D'), turn('B')).ok).toBe(false);
    expect(P.checkMove!(play('D2'), turn('L')).ok).toBe(false);
    expect(P.checkMove!(play('D4'), turn('L')).ok).toBe(true);
    // a zero turn and whole-cube rotations always pass
    expect(P.checkMove!(SOLVED_3X3, turn('U', 4)).ok).toBe(true);
    expect(legalFaces(play('x y z'))).toContain('y');
  });

  test('validateMoves reports the first blocked turn and applyMoves throws there', () => {
    expect(validateMoves(P, notation("D L' F' D"))).toEqual({ok: true});
    const blocked = validateMoves(P, notation("D L' F' U"));
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.index).toBe(3);
    expect(() => P.applyMoves(SOLVED_3X3, notation('D B'))).toThrow(IllegalBandagedMoveError);
    expect(P.applyMovesUnchecked!(SOLVED_3X3, notation('U'))).toEqual(applyMove(SOLVED_3X3, turn('U')));
    expect(blockedMoveMessage('pocket-cube', 'U', 0, 'the cut would split the bandaged block {L UL FL UFL}')).toBe('U is blocked at step 1: cut would split a bandaged block');
  });

  test('legal turns keep every block rigid', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let state: PuzzleState = SOLVED_3X3;
      for (const move of randomLegal(30, seed)) {
        state = P.applyMoves(state, [move]);
        for (const block of POCKET_CUBE.blocks)
          for (const a of block) for (const b of block) expect(distance(whereIs(state, a.id), whereIs(state, b.id))).toBe(distance(a.coordinates, b.coordinates));
      }
    }
  });
});

describe('simplification', () => {
  test('merges and cancels same-family turns', () => {
    expect(P.simplifyMoves(notation('D D'))).toEqual([turn('D', 2)]);
    expect(P.simplifyMoves(notation("D D'"))).toEqual([]);
    expect(P.simplifyMoves(notation("D L' F F'"))).toEqual(notation("D L'"));
  });

  test('keeps the state and every intermediate turn legal from solved', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const moves = randomLegal(14, seed);
      const out = P.simplifyMoves(moves);
      expect(out.length).toBeLessThanOrEqual(moves.length);
      expect(validateMoves(P, out).ok).toBe(true);
      expect(P.applyMoves(SOLVED_3X3, out)).toEqual(P.applyMoves(SOLVED_3X3, moves));
    }
  });

  test('a sequence blocked from solved comes back unchanged', () => {
    const moves = notation('U D U');
    expect(P.simplifyMoves(moves)).toEqual(moves);
  });
});

describe('symmetry', () => {
  test('the pocket cube keeps the six axis permutations: three turns about UFR–DBL and three diagonal mirrors', () => {
    expect(POCKET_CUBE.symmetries).toHaveLength(6);
    expect(POCKET_CUBE.symmetries.filter(m => m.det === 1)).toHaveLength(3);
    expect(P.mirrorPlanes.map(p => [p.id, p.label])).toEqual([['rf', 'right–front'], ['uf', 'top–front'], ['ur', 'top–right']]);
  });

  test('mirror planes swap the faces they name and keep legality and cycle structure', () => {
    const plane = (id: string) => P.mirrorPlanes.find(p => p.id === id)!;
    expect(plane('ur').mirrorMove(turn('U'))).toEqual(turn('R', 1, true));
    expect(plane('ur').mirrorMove(turn('F'))).toEqual(turn('F', 1, true));
    expect(plane('uf').mirrorMove(turn('D'))).toEqual(turn('B', 1, true));
    expect(plane('rf').mirrorMove(turn('M'))).toEqual(turn('S')); // M follows L, which mirrors to B'; S follows F
    for (let seed = 1; seed <= 8; seed++) {
      const moves = randomLegal(16, seed);
      const affected = P.analyzeEffect(P.applyMoves(SOLVED_3X3, moves)).affected.length;
      for (const {id, mirrorMove} of P.mirrorPlanes) {
        const mirrored = mirrorMoves(P, id, moves);
        expect(mirrored.map(mirrorMove)).toEqual(moves);
        expect(validateMoves(P, mirrored).ok).toBe(true);
        expect(P.analyzeEffect(P.applyMoves(SOLVED_3X3, mirrored)).affected.length).toBe(affected);
      }
    }
  });

  test('view mapping round-trips and only conjugates through block symmetries', () => {
    const moves = CUBE_3X3_FAMILIES.flatMap((_, family) => [1, 2].flatMap(amount => [false, true].map(reversed => ({family, amount, reversed}))));
    for (const view of P.views)
      for (const move of moves) expect(P.unmapMoveForView(view.id, P.mapMoveForView(view.id, move))).toEqual(move);
    // no face view is a symmetry of the pocket cube's blocks, so every view names moves physically
    for (const view of ['front', 'right', 'back', 'top', 'iso-dbl']) expect(P.mapMoveForView(view, turn('F'))).toEqual(turn('F'));
    // a symmetric preset does conjugate: a bar along the top middle is symmetric under a half turn about y
    const bar = createBandaged3x3({id: 'bar', name: 'bar', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'U', 'UB']]}).definition;
    expect(bar.mapMoveForView('back', turn('F'))).toEqual(turn('B'));
    expect(bar.mapMoveForView('right', turn('F'))).toEqual(turn('F'));
    expect(bar.mirrorPlanes.map(p => p.id)).toEqual(['lr', 'fb']);
    for (const move of moves) expect(bar.unmapMoveForView('back', bar.mapMoveForView('back', move))).toEqual(move);
  });
});

describe('catalog', () => {
  test('registers the pocket cube with its contract identity', () => {
    expect(BANDAGED_3X3_CATALOG).toContain(POCKET_CUBE);
    expect(getPuzzle('pocket-cube')).toBe(P);
    expect(getBuiltinPuzzle('pocket-cube')).toBe(P);
    expect(PUZZLES.filter(p => p.id === 'pocket-cube')).toHaveLength(1);
    expect(P).toMatchObject({id: 'pocket-cube', name: 'Pocket Cube', category: '3x3x3 modifications', defaultView: 'front', familyCount: 18});
    expect(P.views.find(v => v.id === P.defaultView)!.direction).toEqual([1, 1, 1]);
    expect(new Set(P.views.map(v => v.id)).size).toBe(P.views.length);
  });

  test('thumbnail and hero sequences are legal from solved and scramble the blocks', () => {
    for (const text of [P.thumbnailSequence, P.heroSequence]) {
      const moves = notation(text);
      expect(validateMoves(P, moves).ok).toBe(true);
      expect(P.analyzeEffect(P.applyMoves(SOLVED_3X3, moves)).identity).toBe(false);
    }
  });

  test('synced workspaces of the pocket cube decode', () => {
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const workspace = {
      id: id(1), puzzleId: 'pocket-cube', name: 'my Pocket Cube', background: P.defaultBackground, defaultView: 'front',
      primitives: P.defaultPrimitives.map(p => ({...p})), libraryKey: `pocket-cube:${id(1)}`,
    };
    expect(decodeSyncedWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
  });
});

describe('renderer fusion', () => {
  test('drops the grid edges on faces shared with block neighbours', () => {
    expect(fusedEdgePositions([]).length / 6).toBe(12);
    expect(fusedEdgePositions([new THREE.Vector3(1, 0, 0)]).length / 6).toBe(8);
    expect(fusedEdgePositions([new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]).length / 6).toBe(5);
  });

  test('grows stickers to the cubie edge toward block neighbours only', () => {
    const q = new THREE.Quaternion();
    expect(fusedStickerGeometry(q, [])).toBeNull();
    const grown = fusedStickerGeometry(q, [new THREE.Vector3(1, 0, 0)])!;
    grown.computeBoundingBox();
    expect(grown.boundingBox!.max.x).toBeCloseTo(0.5);
    expect(grown.boundingBox!.min.x).toBeCloseTo(-0.475);
    expect(grown.boundingBox!.max.y).toBeCloseTo(0.475);
  });

  test('fuses the pocket cube blocks while keeping one mesh per cubie and every sticker', () => {
    const spec = createBandaged3x3VisualSpec(POCKET_CUBE);
    const {pieces} = spec.buildPieces(new THREE.Scene(), item => item);
    expect(pieces.size).toBe(26);
    const size = (id: string, face: string) => {
      const geometry = pieces.get(id)!.stickers.get(face)!.geometry;
      geometry.computeBoundingBox();
      return geometry.boundingBox!.getSize(new THREE.Vector3());
    };
    const dfr = resolveCubie('DFR').id;
    expect(size(dfr, 'D').x).toBeCloseTo(0.975); // grows toward DF
    expect(size(dfr, 'D').y).toBeCloseTo(0.975); // and toward DR
    expect(size(resolveCubie('UFR').id, 'U').x).toBeCloseTo(0.95); // singletons keep plain stickers
    const box = pieces.get(dfr)!.stickers.get('D')!.userData.outlineBox;
    expect(box.width).toBeCloseTo(0.975);
    expect(Math.abs(box.x)).toBeCloseTo(0.0125);
    expect(pieces.get(resolveCubie('UFR').id)!.stickers.get('U')!.userData.outlineBox).toBeUndefined();
    for (const piece of PIECES_3X3) expect([...pieces.get(piece.id)!.stickers.keys()].sort().join('')).toBe([...piece.faces].sort().join(''));
    // a legal turn moves whole blocks; poses at the end of the turn match the domain state
    const mid = spec.computePoses(SOLVED_3X3, {move: turn('D'), progress: 0.5});
    const d = mid.get(resolveCubie('D').id)!, df = mid.get(resolveCubie('DF').id)!;
    expect(d.position.distanceTo(df.position)).toBeCloseTo(1);
    const end = spec.computePoses(SOLVED_3X3, {move: turn('D'), progress: 1});
    const state = applyMove(SOLVED_3X3, turn('D')) as CubeState3x3;
    expect(end.get(resolveCubie('DF').id)!.position.toArray().map(Math.round)).toEqual([...whereIs(state, resolveCubie('DF').id)]);
  });
});
