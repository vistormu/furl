import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {
  analyzeEffect, applyMove, BANDAGED_3X3_CATALOG, BANDAGED_ROTATIONS, blockKind, BANDAGED_3X3_FAMILIES, compileLibrary, composerSource, createBandaged3x3, CUBE_3X3_FAMILIES, defaultCatalog,
  getPuzzle, IllegalBandagedMoveError, mirrorMoves, MONDRIAN_CUBE, PIECES_3X3, POCKET_CUBE, PUZZLES, resolveCubie, resolveWorkspaceMoves, SOLVED_3X3, validateBlocks, validateMoves,
  type CubeState3x3, type Move, type PuzzleState,
} from '../../src/domain/index.ts';
import {blockedMoveMessage} from '../../src/domain/puzzles.ts';
import {mirrorPlanesForView} from '../../src/domain/puzzles.ts';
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
  test('every offered view-relative mirror preserves solved block legality', () => {
    for (const puzzle of [P, MONDRIAN_CUBE.definition]) {
      for (const view of puzzle.views) {
        const offered = mirrorPlanesForView(puzzle, view.id);
        for (const physical of puzzle.legalMoves) {
          const move = {family: physical.family, amount: physical.amount, reversed: false};
          const relative = puzzle.unmapMoveForView(view.id, move);
          for (const plane of offered) {
            if (!puzzle.checkMove!(SOLVED_3X3, move).ok) continue;
            const [reflected] = mirrorMoves(puzzle, plane.id, [relative], view.id);
            const mapped = puzzle.mapMoveForView(view.id, reflected!);
            expect(puzzle.checkMove!(SOLVED_3X3, mapped).ok).toBe(true);
            expect(() => puzzle.applyMoves(SOLVED_3X3, [mapped])).not.toThrow();
          }
        }
        for (const plane of puzzle.mirrorPlanes.filter(p => !offered.some(o => o.id === p.id))) {
          expect(() => resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, view.id, [turn('R')], plane.id)).toThrow(RangeError);
          expect(() => mirrorMoves(puzzle, plane.id, [turn('R')], view.id)).toThrow(RangeError);
        }
      }
    }
    expect(mirrorPlanesForView(P, 'iso-ufr').map(p => p.id)).toEqual(['rf', 'uf', 'ur']);
    expect(mirrorPlanesForView(P, 'iso-ubr').map(p => p.id)).toEqual(['uf']);
    expect(mirrorPlanesForView(MONDRIAN_CUBE.definition, 'iso-ubr')).toEqual([]);
  });
  test('UBR checks the mapped physical face for both bandaged presets', () => {
    for (const puzzle of [P, MONDRIAN_CUBE.definition]) {
      const mapped = puzzle.mapMoveForView('iso-ubr', turn('R'));
      expect(mapped).toEqual(turn('B'));
      expect(puzzle.unmapMoveForView('iso-ubr', mapped)).toEqual(turn('R'));
      expect(puzzle.mapMoveForView('iso-ubr', turn('F'))).toEqual(turn('R'));
      const resolved = resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, 'iso-ubr', [turn('R')]);
      expect(resolved).toEqual([mapped]);
      const legal = puzzle === P;
      expect(puzzle.checkMove!(SOLVED_3X3, resolved[0]!).ok).toBe(legal);
      expect(validateMoves(puzzle, resolved).ok).toBe(legal);
      if (legal) expect(puzzle.applyMoves(SOLVED_3X3, resolved)).toEqual(applyMove(SOLVED_3X3, turn('B')));
      else expect(() => puzzle.applyMoves(SOLVED_3X3, resolved)).toThrow(IllegalBandagedMoveError);
    }
    const mapped = P.mapMoveForView('iso-ubr', turn('R'));
    expect(P.checkMove!(play('D'), mapped).ok).toBe(false);
    expect(() => P.applyMoves(play('D'), [mapped])).toThrow(IllegalBandagedMoveError);
  });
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

  test('view mapping round-trips through all cube rotations', () => {
    const moves = CUBE_3X3_FAMILIES.flatMap((_, family) => [1, 2].flatMap(amount => [false, true].map(reversed => ({family, amount, reversed}))));
    for (const view of P.views)
      for (const move of moves) expect(P.unmapMoveForView(view.id, P.mapMoveForView(view.id, move))).toEqual(move);
    expect(P.mapMoveForView('iso-ubr', turn('R'))).toEqual(turn('B'));
    // a symmetric preset does conjugate: a bar along the top middle is symmetric under a half turn about y
    const bar = createBandaged3x3({id: 'bar', name: 'bar', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'U', 'UB']]}).definition;
    expect(bar.mapMoveForView('back', turn('F'))).toEqual(turn('B'));
    expect(bar.mapMoveForView('right', turn('F'))).toEqual(turn('R'));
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
    expect(P).toMatchObject({id: 'pocket-cube', name: 'pocket cube', category: 'bandaged', defaultView: 'front', familyCount: 18});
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
      id: id(1), puzzleId: 'pocket-cube', name: 'my pocket cube', background: P.defaultBackground, defaultView: 'front',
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

describe('block-level analytics', () => {
  const N = POCKET_CUBE.pieces.length;
  const fused = new Set(POCKET_CUBE.blocks.flat().map(p => p.id as string));
  const analyze = (text: string) => POCKET_CUBE.analyze(play(text));
  const pieceIds = (text: string) => analyze(text).affected.map(e => e.id).sort();
  /** arrows drawn for a cycle list: a closed cycle has one per slot, an open path one fewer */
  const arrows = (cycles: readonly {cycle: readonly number[]}[], n = N) => cycles.reduce((sum, {cycle}) => sum + (cycle[cycle.length - 1]! < n ? cycle.length : cycle.length - 1), 0);
  const coords = (ids: readonly string[]) => ids.map(id => PIECES_3X3.find(p => p.id === id)!.coordinates.join(','));
  const rotate = (m: readonly (readonly number[])[], v: readonly number[]) => m.map(r => r[0]! * v[0]! + r[1]! * v[1]! + r[2]! * v[2]! + 0);

  /** The cycles, footprints and effects of an analysis agree with the state they came from. */
  function checkConsistent(state: PuzzleState, puzzle = POCKET_CUBE) {
    const a = puzzle.analyze(state);
    const n = puzzle.pieces.length;
    const moved = a.affected.filter(e => e.moved);
    expect(new Set(a.affected.map(e => e.id)).size).toBe(a.affected.length);
    const used = a.cycles.flatMap(c => c.cycle);
    expect(new Set(used).size).toBe(used.length); // no slot in two cycles or twice in one
    expect(arrows(a.cycles, n)).toBe(moved.length); // one arrow per moving physical piece
    for (const {cycle, orbit} of a.cycles) {
      expect(orbit).toBe('PIECES');
      cycle.slice(0, -1).forEach(slot => expect(slot).toBeLessThan(n)); // only a path's last slot can be extra
    }
    for (const e of a.affected) {
      const piece = puzzle.pieces[e.index]!;
      expect(e.id).toBe(piece.id);
      if (!e.moved) { expect(e.slot).toBe(e.index); expect(a.orientationChanges).toContainEqual(e); continue; }
      // a moved singleton with a changed orientation is counted as in the plain 3×3×3; a moved block never is
      expect(a.orientationChanges.includes(e)).toBe(piece.block === undefined && e.orientation !== 0);
      // the piece covers exactly the footprint its slot names, and its rotation carries each member there
      const now = piece.members.map(m => whereIs(state, m.id).join(','));
      expect(coords(a.footprints[e.slot]!).sort()).toEqual([...now].sort());
      if (piece.block !== undefined) expect(piece.members.map(m => rotate(BANDAGED_ROTATIONS[e.orientation]!, m.coordinates).join(','))).toEqual(now);
    }
    expect(a.orientationChanges.every(e => e.orientation !== 0)).toBe(true);
    for (const {cycle, open} of a.cycles) expect(!!open).toBe(cycle[cycle.length - 1]! >= n);
    expect(a.identity).toBe(a.affected.length === 0);
    return a;
  }

  test('partitions the pocket cube into 14 physical pieces shared by id, kind and members', () => {
    expect(N).toBe(14);
    const kinds = POCKET_CUBE.pieces.map(p => p.kind);
    expect(kinds.filter(k => k === '2×2×1').length).toBe(3);
    expect(kinds.filter(k => k === '1×1×2').length).toBe(3);
    expect(kinds.filter(k => ['corner', 'edge', 'center'].includes(k)).length).toBe(8);
    POCKET_CUBE.pieces.forEach((p, i) => expect(p.index).toBe(i));
    expect(POCKET_CUBE.pieceOf.size).toBe(26);
    for (const cubie of PIECES_3X3) expect(POCKET_CUBE.pieceOf.get(cubie.id)!.members).toContain(cubie);
    expect(POCKET_CUBE.pieceOf.get(resolveCubie('DF').id)!.id).toBe('BLOCK:0');
    expect(POCKET_CUBE.pieceOf.get(resolveCubie('UFR').id)!.id).toBe(resolveCubie('UFR').id);
    expect(blockKind(validateBlocks([['U', 'UF', 'UB']])[0]!)).toBe('1×1×3');
    expect(blockKind(validateBlocks([['U', 'UF', 'UR', 'UB', 'UL', 'UFR', 'URB', 'UBL', 'ULF']])[0]!)).toBe('3×3×1');
    expect(P.analyzeEffect).toBe(POCKET_CUBE.analyze);
  });

  test('solved is the identity with nothing affected', () => {
    const a = POCKET_CUBE.analyze(SOLVED_3X3);
    expect(a.identity).toBe(true);
    expect(a.affected).toEqual([]);
    expect(a.cycles).toEqual([]);
    expect(a.orientationChanges).toEqual([]);
  });

  test('D moves exactly four physical pieces, each on an open path', () => {
    const a = checkConsistent(play('D'));
    expect(a.affected.length).toBe(4);
    expect(pieceIds('D')).toEqual(['BLOCK:0', 'BLOCK:3', 'BLOCK:4', resolveCubie('DBL').id].sort());
    expect(a.affected.map(e => e.kind).sort()).toEqual(['1×1×2', '1×1×2', '2×2×1', 'corner']);
    for (const e of a.affected) expect(fused.has(e.id)).toBe(false); // no plain cubie leaks out of a block
    // D carries every piece onto cubies other pieces held: each is one arrow into a footprint that is no piece's home
    expect(a.cycles.length).toBe(4);
    for (const {cycle} of a.cycles) { expect(cycle.length).toBe(2); expect(cycle[0]).toBeLessThan(N); expect(cycle[1]).toBeGreaterThanOrEqual(N); }
    const quarter = a.affected.find(e => e.id === 'BLOCK:0')!;
    expect(coords(a.footprints[quarter.slot]!).sort()).toEqual(coords(['D', 'DR', 'DB', 'DBR'].map(f => resolveCubie(f).id)).sort());
  });

  test("D L' F' lists every affected block once with valid paths", () => {
    const a = checkConsistent(play("D L' F'"));
    for (const e of a.affected) expect(fused.has(e.id)).toBe(false);
    expect(a.affected.length).toBeLessThan(14);
    const ids = a.cycles.flatMap(c => c.cycle.filter(s => s < N).map(s => POCKET_CUBE.pieces[s]!.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('random legal sequences give consistent block analyses', () => {
    for (let seed = 1; seed <= 60; seed++) checkConsistent(P.applyMoves(SOLVED_3X3, randomLegal(1 + (seed % 25), seed)));
    for (const text of [P.heroSequence, P.thumbnailSequence, 'x', 'y2', "z'", 'Uw', 'Fw', "Rw'"]) checkConsistent(play(text));
  });

  test('blocks that trade home footprints close a cycle', () => {
    const ring = createBandaged3x3({id: 'ring', name: 'ring', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'UFR'], ['UR', 'URB'], ['UB', 'UBL'], ['UL', 'ULF']]});
    const run = (moves: Move[]) => ring.analyze(ring.definition.applyMoves(SOLVED_3X3, moves));
    const u = checkConsistent(ring.definition.applyMoves(SOLVED_3X3, [turn('U')]), ring);
    expect(u.affected.map(e => e.id).filter(id => id.startsWith('BLOCK')).length).toBe(4);
    const blockCycle = u.cycles.find(c => c.cycle.length === 4 && c.cycle.every(s => s < 4))!;
    expect(blockCycle).toBeDefined(); // a closed 4-cycle of the four 1×1×2 blocks, no extra slot
    expect(u.footprints.length).toBe(ring.pieces.length);
    const u2 = run([turn('U', 2)]);
    expect(u2.cycles.filter(c => c.cycle.length === 2 && c.cycle.every(s => s < 4)).length).toBe(2);
    expect(run([turn('U', 4)]).identity).toBe(true);
  });

  test('a piece turned in place is an orientation change, not a move', () => {
    // a singleton centre: Uw turns the U centre in place
    const uw = checkConsistent(play('Uw'));
    const centre = uw.orientationChanges.find(e => e.id === resolveCubie('U').id)!;
    expect(centre).toMatchObject({moved: false, kind: 'center'});
    const plain = analyzeEffect(play('Uw') as CubeState3x3).orientationChanges.find(e => e.id === resolveCubie('U').id)!;
    expect([centre.orientation, centre.change]).toEqual([plain.orientation, plain.change]);
    // blocks rotated onto their own footprint
    const bar = createBandaged3x3({id: 'bar', name: 'bar', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'U', 'UB']]});
    const half = bar.analyze(bar.definition.applyMoves(SOLVED_3X3, [turn('U', 2)]));
    expect(half.orientationChanges.filter(e => e.id === 'BLOCK:0')).toMatchObject([{moved: false, change: 'rotate-180', kind: '1×1×3'}]);
    expect(half.cycles.some(c => c.cycle.includes(0))).toBe(false);
    const plus = createBandaged3x3({id: 'plus', name: 'plus', thumbnailSequence: '', heroSequence: '', blocks: [['U', 'UF', 'UR', 'UB', 'UL']]});
    const quarter = checkConsistent(plus.definition.applyMoves(SOLVED_3X3, [turn('U')]), plus);
    expect(quarter.orientationChanges.filter(e => e.id === 'BLOCK:0')).toMatchObject([{moved: false, change: 'rotate-90'}]);
  });

  test('without blocks the analysis is the plain 3×3×3 one', () => {
    const plain = createBandaged3x3({id: 'plain', name: 'plain', thumbnailSequence: '', heroSequence: '', blocks: []});
    const next = rng(7);
    for (let i = 0; i < 40; i++) {
      const moves: Move[] = Array.from({length: 1 + (i % 12)}, () => ({family: Math.floor(next() * 18), amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5}));
      const state = plain.definition.applyMoves(SOLVED_3X3, moves);
      const a = checkConsistent(state, plain), b = analyzeEffect(state as CubeState3x3);
      const view = (e: {id: string; moved: boolean; orientation: number; change: string}) => `${e.id} ${e.moved} ${e.orientation} ${e.change === 'moved' ? '' : e.change}`;
      expect(a.orientationChanges.map(view).sort()).toEqual(b.orientationChanges.map(view).sort());
      expect(a.affected.map(view).sort()).toEqual(b.affected.map(view).sort());
      // the same cycles, written in piece ids and started at their smallest id
      const norm = (ids: string[]) => { const k = ids.indexOf([...ids].sort()[0]!); return [...ids.slice(k), ...ids.slice(0, k)].join(' '); };
      expect(a.cycles.map(c => norm(c.cycle.map(s => plain.pieces[s]!.id))).sort()).toEqual(b.cycles.map(c => norm(c.cycle.map(s => `${c.orbit}:${s}`))).sort());
    }
  });
});

describe('block-level renderer analytics', () => {
  const spec = createBandaged3x3VisualSpec(POCKET_CUBE);
  const below = new THREE.Vector3(0.3, -10, 0.2);

  test('draws one arrow per moving physical piece', () => {
    const items = spec.computeOverlay(POCKET_CUBE.analyze(play('D')), new Set(), below);
    const cycles = items.filter(i => i.kind === 'cycle');
    expect(cycles.length).toBe(4);
    for (const item of cycles) {
      expect(item.kind === 'cycle' && (item.orbit as string)).toBe('PIECES');
      expect(item.arcs.length).toBe(1); // an open path draws its one step and does not wrap back
      expect(item.doubleHeaded).toBe(false);
    }
    // from the UFR corner the D layer is mostly hidden: never more arrows than pieces
    expect(spec.computeOverlay(POCKET_CUBE.analyze(play('D')), new Set(), new THREE.Vector3(10, 10, 10)).length).toBeLessThanOrEqual(4);
  });

  test('a hidden slot hides only the arrows that touch it', () => {
    // x: the F centre moves to U (both seen from UFR), the U centre moves on to B (hidden); the F → U arrow stays and the path does not wrap
    const a = POCKET_CUBE.analyze(play('x'));
    const [f, u] = [resolveCubie('F').id, resolveCubie('U').id].map(id => POCKET_CUBE.pieceOf.get(id as never)!.index);
    const path = a.cycles.find(c => c.cycle[0] === f)!;
    expect(path).toMatchObject({cycle: [f, u, path.cycle[2]], open: true});
    const item = spec.computeOverlay(a, new Set(), new THREE.Vector3(10, 10, 10)).find(i => i.kind === 'cycle' && i.cycle[0] === f)!;
    expect(item.arcs.length).toBe(1);
    // moved singletons with a changed orientation draw no mark: their arrow shows the move
    const ids = (items: ReturnType<typeof spec.computeOverlay>) => items.flatMap(i => (i.kind === 'cycle' ? [] : [i.id as string]));
    expect(ids(spec.computeOverlay(a, new Set(), new THREE.Vector3(10, 10, 10)))).toEqual([resolveCubie('R').id]);
  });

  test('the solved outline of a block covers its whole home footprint', () => {
    const df = resolveCubie('DF').id;
    expect(spec.solvedOutlinePosition(df)!.toArray()).toEqual([0.5, -1, 0.5]);
    expect(spec.solvedOutlineSize!(df)!.toArray()).toEqual([2, 1, 2]);
    expect(spec.solvedOutlineSize!(resolveCubie('UFR').id)!.toArray()).toEqual([1, 1, 1]);
    expect(spec.solvedOutlinePosition(resolveCubie('UFR').id)!.toArray()).toEqual([1, 1, 1]);
  });

  test('a closed block cycle wraps around and in-place turns get one mark each', () => {
    const ring = createBandaged3x3({id: 'ring2', name: 'ring', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'UFR'], ['UR', 'URB'], ['UB', 'UBL'], ['UL', 'ULF']]});
    const ringSpec = createBandaged3x3VisualSpec(ring);
    const above = new THREE.Vector3(0.2, 10, 0.3);
    const u = ringSpec.computeOverlay(ring.analyze(ring.definition.applyMoves(SOLVED_3X3, [turn('U')])), new Set(), above);
    const blockCycle = u.find(i => i.kind === 'cycle' && i.cycle.length === 4 && i.cycle.every(s => s < 4))!;
    expect(blockCycle.arcs.length).toBe(4);
    const plus = createBandaged3x3({id: 'plus2', name: 'plus', thumbnailSequence: '', heroSequence: '', blocks: [['U', 'UF', 'UR', 'UB', 'UL']]});
    const marks = createBandaged3x3VisualSpec(plus).computeOverlay(plus.analyze(plus.definition.applyMoves(SOLVED_3X3, [turn('U')])), new Set(), above);
    expect(marks.filter(i => i.kind === 'rotation').map(i => i.kind !== 'cycle' && (i.id as string))).toEqual(['BLOCK:0']);
    expect(marks.find(i => i.kind === 'rotation')!.arcs.length).toBe(1); // a quarter turn about U, drawn with its direction
    // same footprint centroid and turn as the plain U centre under U, so the same mark, clockwise from above
    const plain = createBandaged3x3({id: 'plain2', name: 'plain', thumbnailSequence: '', heroSequence: '', blocks: []});
    const centre = createBandaged3x3VisualSpec(plain).computeOverlay(plain.analyze(plain.definition.applyMoves(SOLVED_3X3, [turn('U')])), new Set(), above)
      .find(i => i.kind === 'rotation')!;
    const round = (arcs: readonly THREE.Vector3[][]) => arcs.map(arc => arc.map(p => p.toArray().map(v => v.toFixed(2)).join(',')));
    expect(round(marks.find(i => i.kind === 'rotation')!.arcs)).toEqual(round(centre.arcs));
    const uw = spec.computeOverlay(POCKET_CUBE.analyze(play('Uw')), new Set(), new THREE.Vector3(10, 10, 10));
    expect(uw.filter(i => i.kind === 'rotation').map(i => i.kind !== 'cycle' && i.id)).toEqual([resolveCubie('U').id]);
  });

  test('focus takes a block whole, with the blocks of its cycle', () => {
    const df = resolveCubie('DF').id;
    const members = POCKET_CUBE.blocks[0]!.map(p => p.id as string);
    expect(spec.physicalPiece!(df)).toEqual({id: 'BLOCK:0', members});
    expect(spec.physicalPiece!(resolveCubie('UFR').id)).toEqual({id: resolveCubie('UFR').id, members: [resolveCubie('UFR').id]});
    const a = POCKET_CUBE.analyze(play('D'));
    const focus = spec.focusSet(a, df);
    expect([...focus].sort()).toEqual(['BLOCK:0', ...members].sort());
    expect(focus.has(resolveCubie('DB').id)).toBe(false);
    const items = spec.computeOverlay(a, focus, below).filter(i => i.kind === 'cycle');
    expect(items.filter(i => i.focused).length).toBe(1);
    // a closed cycle focuses every block on it: the ring's U is a 4-cycle of its four blocks
    const ring = createBandaged3x3({id: 'ring3', name: 'ring', thumbnailSequence: '', heroSequence: '', blocks: [['UF', 'UFR'], ['UR', 'URB'], ['UB', 'UBL'], ['UL', 'ULF']]});
    const u = ring.analyze(ring.definition.applyMoves(SOLVED_3X3, [turn('U')]));
    const cycle = u.cycles.find(c => c.cycle.length === 4 && c.cycle.every(s => s < 4));
    expect(cycle).toBeDefined();
    expect(cycle!.open).toBeUndefined();
    const set = createBandaged3x3VisualSpec(ring).focusSet(u, resolveCubie('UF').id);
    expect([...set].filter(id => id.startsWith('BLOCK')).sort()).toEqual(['BLOCK:0', 'BLOCK:1', 'BLOCK:2', 'BLOCK:3']);
    for (const block of ring.blocks) for (const m of block) expect(set.has(m.id)).toBe(true);
    expect(set.has(resolveCubie('U').id)).toBe(false);
    expect(spec.focusSet(a, null).size).toBe(0);
  });
});

describe('mondrian cube', () => {
  const M = MONDRIAN_CUBE.definition;
  const playM = (text: string, from: PuzzleState = SOLVED_3X3) => M.applyMoves(from, notation(text, M));

  test('partitions 25 cubies into eleven 1×1×2 blocks and one L-shaped 3-cubie block, leaving UFR single', () => {
    expect(MONDRIAN_CUBE.blocks.map(b => b.length)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3]);
    expect(MONDRIAN_CUBE.pieces).toHaveLength(13);
    const singles = PIECES_3X3.filter(p => !MONDRIAN_CUBE.blockOf.has(p.id)).map(p => p.faces);
    expect(singles).toEqual(['UFR']);
    expect(MONDRIAN_CUBE.pieceOf.get(resolveCubie('DL').id)!.members.map(m => m.faces).sort()).toEqual(['D', 'DL', 'L']);
  });

  test('from solved only U, R, F, their wide complements and rotations turn', () => {
    expect(ALL.filter(name => M.checkMove!(SOLVED_3X3, turn(name)).ok)).toEqual(['U', 'R', 'F', 'Dw', 'Lw', 'Bw', 'x', 'y', 'z']);
    expect(validateMoves(M, notation('U F R', M))).toEqual({ok: true});
    expect(validateMoves(M, notation("R U F'", M))).toEqual({ok: true});
    expect(validateMoves(M, notation('D', M)).ok).toBe(false);
    expect(validateMoves(M, notation('L', M)).ok).toBe(false);
    expect(validateMoves(M, notation('B', M)).ok).toBe(false);
  });

  test('is asymmetric (identity symmetry only, no mirror planes) and registered in catalog', () => {
    expect(MONDRIAN_CUBE.symmetries).toHaveLength(1);
    expect(M.mirrorPlanes).toEqual([]);
    expect(BANDAGED_3X3_CATALOG).toContain(MONDRIAN_CUBE);
    expect(getPuzzle('mondrian-cube')).toBe(M);
    expect(getBuiltinPuzzle('mondrian-cube')).toBe(M);
    expect(PUZZLES.filter(p => p.id === 'mondrian-cube')).toHaveLength(1);
    expect(M).toMatchObject({id: 'mondrian-cube', name: 'mondrian cube', category: 'bandaged', defaultView: 'iso-ufr', familyCount: 18});
    for (const text of [M.thumbnailSequence, M.heroSequence]) {
      const moves = notation(text, M);
      expect(validateMoves(M, moves).ok).toBe(true);
      expect(M.analyzeEffect(M.applyMoves(SOLVED_3X3, moves)).identity).toBe(false);
    }
  });

  test('legal turns keep every block rigid and simplification stays legal', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const next = rng(seed + 100);
      const moves: Move[] = [];
      let state: PuzzleState = SOLVED_3X3;
      while (moves.length < 18) {
        const move: Move = {family: Math.floor(next() * 18), amount: 1 + Math.floor(next() * 3), reversed: next() < 0.5};
        if (!M.checkMove!(state, move).ok) continue;
        moves.push(move);
        state = M.applyMoves(state, [move]);
        for (const block of MONDRIAN_CUBE.blocks)
          for (const a of block) for (const b of block) expect(distance(whereIs(state, a.id), whereIs(state, b.id))).toBe(distance(a.coordinates, b.coordinates));
      }
      const simplified = M.simplifyMoves(moves);
      expect(simplified.length).toBeLessThanOrEqual(moves.length);
      expect(validateMoves(M, simplified).ok).toBe(true);
      expect(M.applyMoves(SOLVED_3X3, simplified)).toEqual(state);
    }
  });

  test('synced workspaces of the mondrian cube decode and visual spec builds', () => {
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const workspace = {
      id: id(2), puzzleId: 'mondrian-cube', name: 'my mondrian cube', background: M.defaultBackground, defaultView: M.defaultView,
      primitives: M.defaultPrimitives.map(p => ({...p})), libraryKey: `mondrian-cube:${id(2)}`,
    };
    expect(decodeSyncedWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
    const spec = createBandaged3x3VisualSpec(MONDRIAN_CUBE);
    expect(spec.physicalPiece!(resolveCubie('DL').id)).toEqual({
      id: 'BLOCK:11',
      members: MONDRIAN_CUBE.blocks[11]!.map(p => p.id as string),
    });
    expect(MONDRIAN_CUBE.analyze(playM('U F R')).identity).toBe(false);
  });
});

describe('bandaged catalog and ore cubes', () => {
  const ores = BANDAGED_3X3_CATALOG.filter(p => p.definition.id.startsWith('ore-'));

  test('all 20 presets are registered in the bandaged category', () => {
    expect(BANDAGED_3X3_CATALOG).toHaveLength(20);
    expect(ores).toHaveLength(18);
    for (const p of BANDAGED_3X3_CATALOG) {
      expect(p.definition.category).toBe('bandaged');
      expect(getPuzzle(p.definition.id)).toBe(p.definition);
      expect(getBuiltinPuzzle(p.definition.id)).toBe(p.definition);
    }
  });

  test('every preset thumbnail and hero sequence parses and is legal from solved', () => {
    for (const p of BANDAGED_3X3_CATALOG) {
      const d = p.definition;
      for (const text of [d.thumbnailSequence, d.heroSequence]) {
        const moves = notation(text, d);
        expect(moves.length).toBeGreaterThan(1);
        expect(validateMoves(d, moves).ok).toBe(true);
        expect(d.analyzeEffect(d.applyMoves(SOLVED_3X3, moves)).identity).toBe(false);
      }
    }
  });

  const BASE = ['DBL', 'DL', 'BL', 'L', 'DB', 'D', 'B'];
  const TOP = ['U', 'UB', 'UBL', 'UL'];
  const EXPECTED: Record<string, string[][]> = {
    'ore-coal': [],
    'ore-opal': [['DFR', 'FR', 'UFR']],
    'ore-obsidian': [['BR', 'DBR', 'UBR'], ['DFL', 'FL', 'UFL']],
    'ore-quartz': [TOP, ['DFR', 'FR', 'UFR']],
    'ore-diamond': [['DFR', 'FR'], ['UBR', 'UR'], ['UF', 'UFL']],
    'ore-topaz': [TOP, ['DFR', 'FR'], ['UBR', 'UR'], ['UF', 'UFL']],
    'ore-amethyst': [['DFR', 'FR', 'UFR'], ['DBR', 'DR'], ['DF', 'DFL'], ['UBR', 'UR'], ['UF', 'UFL']],
    'ore-sapphire': [['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R']],
    'ore-ruby': [['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['U', 'UB']],
    'ore-emerald': [['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL']],
    'ore-copper': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['UBR', 'UR'], ['UF', 'UFL']],
    'ore-iron': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R']],
    'ore-cobalt': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB']],
    'ore-nickel': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL']],
    'ore-silver': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['UBR', 'UR'], ['UF', 'UFL']],
    'ore-gold': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL'], ['UBR', 'UR']],
    'ore-platinum': [TOP, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R']],
    'ore-tin': [['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UF'], ['UB', 'UBL'], ['UBR', 'UR'], ['UFL', 'UL']],
  };
  const partition = (blocks: readonly (readonly string[])[]) => blocks.map(b => b.map(f => resolveCubie(f).id as string).sort().join()).sort();

  test('every ore cube has its exact block partition, the DBL base block and the shared background', () => {
    expect(ores.map(p => p.definition.id).sort()).toEqual(Object.keys(EXPECTED).sort());
    for (const p of ores) {
      const id = p.definition.id;
      expect(p.blocks.map(b => b.map(m => m.id as string).sort().join()).sort(), id).toEqual(partition([BASE, ...EXPECTED[id]!]));
      expect(p.definition.defaultBackground, id).toBe('#fdf6e3');
      expect(p.definition.name).toBe(id.replace('-', ' '));
      expect(p.definition.defaultWorkspaceName).toBe(`my ${p.definition.name}`);
    }
  });
});
