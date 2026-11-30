// Ordinary tests of the box-piece implementation and its renderer module: registration, notation, view mapping, analytics and poses.
// The laws that define the model are frozen in boxPieceLaws.test.ts; nothing here weakens them.
import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {createBoxPuzzle, BOX_2X3X4 as P} from '../../src/domain/boxPuzzle.ts';
import {MECHANISM_2X3X4} from '../../src/domain/boxPieceContract.ts';
import {CUBOID_CATALOG} from '../../src/domain/cuboidCatalog.ts';
import {buildCatalog, getPuzzle, PUZZLE_CATEGORIES, PUZZLES, resolveWorkspaceMoves, validateMoves, type PuzzleState} from '../../src/domain/puzzles.ts';
import '../../src/domain/builtin.ts';
import type {Move} from '../../src/domain/sequence-types.ts';
import {createBoxVisualSpec} from '../../src/renderer/box.ts';

const fam = (name: string) => P.familyIndex[name]!;
/** `U`, `U'`, `U2`, `Rw` (a half turn), ... as physical moves. */
const parse = (text: string): Move[] => text.trim().split(/\s+/).map(token => {
  const reversed = token.endsWith("'");
  const m = /^(\d?[A-Za-z]w?)(\d?)$/.exec(reversed ? token.slice(0, -1) : token)!;
  return {family: fam(m[1]!), amount: m[2] ? Number(m[2]) : 1, reversed};
});
const play = (text: string, from: PuzzleState = P.solved) => P.applyMoves(from, parse(text));
const analysisOf = (text: string) => P.analyzeEffect(play(text));
const poseKey = (state: PuzzleState, id: string) => P.pose(state, id).position.join(',');

describe('registration', () => {
  test('2×3×4 is a built-in cuboid puzzle, outside the generated catalog', () => {
    const d = getPuzzle('2x3x4')!;
    expect(d).toBe(P.definition);
    expect(d.name).toBe('2×3×4');
    expect(d.category).toBe('cuboids');
    expect(PUZZLE_CATEGORIES).toContain(d.category);
    expect(PUZZLES.filter(p => p.id === '2x3x4')).toHaveLength(1);
    expect(CUBOID_CATALOG.some(p => p.definition.id === '2x3x4')).toBe(false);
  });

  test('24 unit pieces: the 4 along x, 3 along y, 2 along z, listed y from top, then z from front, then x from left', () => {
    expect(P.mechanism).toBe(MECHANISM_2X3X4);
    expect(P.pieces).toHaveLength(24);
    expect(P.pieces.slice(0, 4).map(p => p.id)).toEqual(['UFL', 'UFl', 'UFr', 'UFR']);
    expect(P.pieces[23]!.id).toBe('DBR');
    expect(P.pieces.every(p => p.size.join() === '1,1,1')).toBe(true);
    expect(Math.max(...P.pieces.map(p => p.home[0]))).toBe(1.5);
    expect(Math.max(...P.pieces.map(p => p.home[1]))).toBe(1);
    expect(Math.max(...P.pieces.map(p => p.home[2]))).toBe(0.5);
  });

  test('the 24 solved cells and 8 more that only a changed shape uses', () => {
    expect(P.cells).toHaveLength(32);
    expect(P.cells.slice(0, 24).map(c => c.join())).toEqual(P.pieces.map(p => p.home.join()));
    expect(P.cells.slice(24).every(c => Math.abs(c[2]) === 1.5 && Math.abs(c[1]) === 1 && Math.abs(c[0]) === 0.5)).toBe(true);
    P.cells.forEach((c, i) => expect(P.slotOf(c)).toBe(i));
  });

  test('the family list is the cuboid family list, U and D by quarter turns', () => {
    expect(P.families.map(f => f.name)).toEqual(['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', '2R', '2L', 'E', 'x', 'y', 'z']);
    expect(P.definition.familyCount).toBe(16);
    expect(P.definition.legalMoves.map(m => m.id)).toEqual(['U', 'U2', 'D', 'D2', 'R2', 'L2', 'F2', 'B2', 'Uw2', 'Dw2', 'Rw2', 'Lw2', '2R2', '2L2', 'E2', 'x2', 'y2', 'z2']);
    expect(P.definition.defaultPrimitives.map(p => p.symbol)).toEqual(P.families.map(f => f.name));
  });

  test('a factory call with its own id builds another puzzle without registering it', () => {
    const other = createBoxPuzzle(MECHANISM_2X3X4, {id: 'copy', name: 'copy'});
    expect(other.definition.id).toBe('copy');
    expect(getPuzzle('copy')).toBeUndefined();
    expect(() => createBoxPuzzle({dims: [4, 3, 2], core: [3, 3, 2], quarterFaces: ['U']})).toThrow(RangeError);
    expect(() => createBoxPuzzle({dims: [4, 3, 2], core: [2, 3, 2], quarterFaces: ['Q']})).toThrow(RangeError);
  });

  test('thumbnail and hero sequences name default primitives and are playable from solved', () => {
    const d = P.definition;
    for (const text of [d.thumbnailSequence, d.heroSequence]) {
      const catalog = buildCatalog(d, d.defaultPrimitives);
      const moves = text.split(' ').map(token => {
        const reversed = token.endsWith("'");
        const symbol = reversed ? token.slice(0, -1) : token;
        expect(catalog[symbol]).toBeDefined();
        return {family: catalog[symbol]!, amount: 1, reversed};
      });
      expect(validateMoves(d, resolveWorkspaceMoves(d, d.defaultPrimitives, d.defaultView, moves)).ok).toBe(true);
    }
  });
});

describe('state and moves', () => {
  test('the state is plain finite integers and moves leave the input untouched', () => {
    const before = JSON.stringify(P.solved);
    const after = play('U F');
    expect(JSON.stringify(P.solved)).toBe(before);
    for (const orbit of Object.values(after)) for (const v of [...orbit.pieces, ...orbit.orientation]) expect(Number.isInteger(v)).toBe(true);
    expect(JSON.parse(JSON.stringify(after))).toEqual(after);
  });

  test('validateMoves names the blocked turn and its reason', () => {
    const result = validateMoves(P.definition, parse("U R"));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.index).toBe(1);
      expect(result.reason).toContain('R2 cannot turn');
      expect(result.reason).toContain('x = 1');
    }
    expect(validateMoves(P.definition, parse('R U2 F')).ok).toBe(true);
  });

  test('pose reads one piece and rejects an unknown id', () => {
    expect(poseKey(play('U'), 'UFL')).toBe('-0.5,1,-1.5');
    expect(() => P.pose(P.solved, 'XYZ')).toThrow(RangeError);
  });

  test('simplify cancels across commuting turns on one axis and keeps the result legal', () => {
    const moves = parse("U D U' Rw Rw");
    const simple = P.simplify(moves);
    expect(simple.length).toBeLessThan(moves.length);
    expect(validateMoves(P.definition, simple).ok).toBe(true);
    expect(P.statesEqual(P.applyMoves(P.solved, simple), P.applyMoves(P.solved, moves))).toBe(true);
    // a sequence the puzzle blocks comes back unchanged
    const blocked = parse('U R R U');
    expect(P.simplify(blocked)).toEqual(blocked);
  });
});

describe('view-relative moves', () => {
  test('turning the puzzle half way round y swaps R with L and F with B; U stays', () => {
    const d = P.definition;
    expect(d.mapMoveForView('back', {family: fam('R'), amount: 1, reversed: false})).toEqual({family: fam('L'), amount: 1, reversed: false});
    expect(d.mapMoveForView('back', {family: fam('F'), amount: 1, reversed: false})).toEqual({family: fam('B'), amount: 1, reversed: false});
    expect(d.mapMoveForView('back', {family: fam('U'), amount: 1, reversed: true})).toEqual({family: fam('U'), amount: 1, reversed: true});
    expect(d.mapMoveForView('back', {family: fam('2R'), amount: 1, reversed: false})).toEqual({family: fam('2L'), amount: 1, reversed: false});
  });

  test('looking from below swaps U with D, turning the same way round the axis', () => {
    const d = P.definition;
    expect(d.mapMoveForView('bottom', {family: fam('U'), amount: 1, reversed: false})).toEqual({family: fam('D'), amount: 1, reversed: false});
    expect(d.mapMoveForView('bottom', {family: fam('D'), amount: 2, reversed: true})).toEqual({family: fam('U'), amount: 2, reversed: true});
  });

  test('a view that is not a symmetry of the puzzle leaves moves alone', () => {
    const d = P.definition;
    for (const view of ['right', 'left', 'iso-ubr', 'iso-ufr', 'front'])
      for (const family of P.families.keys()) {
        const m = {family, amount: 1, reversed: false};
        expect(d.mapMoveForView(view, m)).toEqual(m);
      }
  });

  test('map and unmap are inverses, and the mapped move acts as the view says on the state', () => {
    const d = P.definition;
    for (const view of d.views.map(v => v.id))
      for (const family of P.families.keys()) {
        const m = {family, amount: 1, reversed: true};
        expect(d.unmapMoveForView(view, d.mapMoveForView(view, m))).toEqual(m);
      }
    // y2 then R2 is L2 then y2: conjugation by the half turn about y
    const viaView = P.applyMoves(P.solved, [d.mapMoveForView('back', {family: fam('R'), amount: 1, reversed: false})]);
    expect(P.statesEqual(viaView, play('L'))).toBe(true);
  });
});

describe('analytics of the model', () => {
  test('identity, and the pieces and kinds in cuboid shape', () => {
    expect(P.analyzeEffect(P.solved)).toEqual({identity: true, cycles: [], affected: [], orientationChanges: []});
    const a = P.analyzeEffect(play('Rw'));
    expect(P.isCuboid(play('Rw'))).toBe(true);
    const kinds = Object.fromEntries(a.affected.map(e => [e.id, e.kind]));
    expect(kinds.UFr).toBe('wing edge');
    expect(kinds.EFr).toBe('face center');
    expect(kinds.UFR).toBe('corner');
    expect(kinds.EFR).toBe('edge');
  });

  test('out of shape the core is a 2×2×3: its top and bottom pieces are corners and its middle pieces edges', () => {
    const a = P.analyzeEffect(play('U Rw'));
    expect(P.isCuboid(play('U Rw'))).toBe(false);
    const kinds = Object.fromEntries(a.affected.map(e => [e.id, e.kind]));
    expect(kinds.UFr).toBe('corner');
    expect(kinds.EFr).toBe('edge');
    expect(kinds.UFR).toBe('corner');
  });

  test('cycles: closed cycles over solved cells, and paths that end in a cell only a changed shape has', () => {
    const state = play('U');
    const a = P.analyzeEffect(state);
    const closed = a.cycles.filter(c => c.cycle[c.cycle.length - 1]! < 24);
    const open = a.cycles.filter(c => c.cycle[c.cycle.length - 1]! >= 24);
    expect(closed.map(c => c.cycle)).toEqual([[1, 5, 6, 2]]);
    expect(open.map(c => c.cycle)).toEqual([[0, 26], [3, 24], [4, 27], [7, 25]]);
    // every step of a path is a real piece move: the piece that started at a_i sits at a_(i+1)
    for (const {cycle} of analysisOf('U F').cycles)
      for (let i = 0; i + 1 < cycle.length; i++) expect(P.slotOf(P.poses(play('U F'))[cycle[i]!]!.position)).toBe(cycle[i + 1]!);
  });

  test('a piece that only turned in place is affected but not moved, and no orientation marks are claimed', () => {
    const a = P.analyzeEffect(play('U F'));
    expect(a.orientationChanges).toEqual([]);
    expect(a.affected.every(e => e.moved)).toBe(true);
    expect(a.cycles.length).toBeGreaterThan(0);
    expect(P.analyzeEffect(play("U U'")).identity).toBe(true);
  });

  test('stickers: ids are `piece/face` of a home face, unknown ones are rejected', () => {
    const d = P.definition;
    expect(d.describeSticker('UFl/U')).toMatchObject({pieceId: 'UFl', face: 'U'});
    expect(d.describeSticker('UFl/R')).toBeNull();
    expect(d.describeSticker('EFl/U')).toBeNull();
    expect(d.describeSticker('nope')).toBeNull();
  });
});

describe('renderer module', () => {
  const spec = createBoxVisualSpec(P);
  const poseNear = (state: PuzzleState) => {
    const poses = spec.computePoses(state);
    expect(poses.size).toBe(24);
    P.poses(state).forEach((p, i) => expect(poses.get(P.pieces[i]!.id)!.position.distanceTo(new THREE.Vector3(...p.position))).toBeLessThan(1e-9));
    return poses;
  };

  test('resting poses are the domain poses, with the piece boxes rotated by the state', () => {
    poseNear(P.solved);
    const poses = poseNear(play('U'));
    const q = poses.get('UFL')!.quaternion;
    // U is -90° about y: the home +x of the piece points to +z
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(q).distanceTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(1e-9);
    expect(poses.get('DFL')!.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-9);
  });

  test('a turn in progress carries the pieces in the cut, the rest stay; the end is the exact state', () => {
    const move = parse('U')[0]!;
    const half = spec.computePoses(P.solved, {move, progress: 0.5});
    expect(half.get('UFL')!.position.length()).toBeCloseTo(Math.hypot(1.5, 0.5, 1) , 9);
    expect(half.get('UFL')!.position.y).toBeCloseTo(1, 9);
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(half.get('UFL')!.quaternion).angleTo(new THREE.Vector3(0, 0, 1))).toBeCloseTo(Math.PI / 4, 6);
    expect(half.get('EFL')!.position.toArray()).toEqual([-1.5, 0, 0.5]);
    const end = spec.computePoses(P.solved, {move, progress: 1});
    const rest = spec.computePoses(play('U'));
    for (const [id, pose] of end) expect(pose.position.distanceTo(rest.get(id)!.position)).toBeLessThan(1e-9);
    expect(spec.computePoses(P.solved, {move, progress: -3}).get('UFL')!.position.toArray()).toEqual([-1.5, 1, 0.5]);
    expect(spec.computePoses(P.solved, {move, progress: 7}).get('UFL')!.position.toArray()).toEqual(rest.get('UFL')!.position.toArray());
  });

  test('half-turn families use the 180° step and the family range from a shape-shifted state', () => {
    const from = play('U');
    const move = parse('Rw')[0]!; // x > 0, half turn about +x, direction -1
    const mid = spec.computePoses(from, {move, progress: 0.5});
    expect(mid.get('UBR')!.position.x).toBeCloseTo(0.5, 9);
    expect(mid.get('UFl')!.position.x).toBeCloseTo(-0.5, 9); // x < 0 stays
    const end = spec.computePoses(from, {move, progress: 1});
    expect(end.get('UBR')!.position.toArray().map(Math.abs)).toEqual(spec.computePoses(play('U Rw')).get('UBR')!.position.toArray().map(Math.abs));
  });

  test('the visual spec holds one mesh group per piece with a sticker per home face', () => {
    const scene = new THREE.Scene();
    const built = spec.buildPieces(scene, item => item);
    expect(built.pieces.size).toBe(24);
    for (const piece of P.pieces) {
      const view = built.pieces.get(piece.id)!;
      expect([...view.stickers.keys()].sort().join('')).toBe([...piece.faces].sort().join(''));
      expect(view.body.userData.id).toBe(piece.id);
    }
    expect(spec.parseSticker('UFl/U')).toEqual({piece: 'UFl', face: 'U'});
    expect(spec.parseSticker('UFl/R')).toBeNull();
    expect(spec.solvedOutlinePosition('UFR')!.toArray()).toEqual([1.5, 1, 0.5]);
    expect(spec.solvedOutlinePosition('nope')).toBeNull();
  });

  test('focus: a piece brings in the pieces of its own cycle, never the empty cells', () => {
    const a = P.analyzeEffect(play('U'));
    expect([...spec.focusSet(a, 'UFl')].sort()).toEqual(['UBl', 'UBr', 'UFl', 'UFr'].sort());
    expect([...spec.focusSet(a, 'UFL')].sort()).toEqual(['UFL']);
    expect(spec.focusSet(a, null).size).toBe(0);
  });

  /** Boxes of the pieces, axis-aligned unit cubes: where a drawn arrow must not go. */
  const insideSomePiece = (state: PuzzleState, point: THREE.Vector3, shrink: number) =>
    P.poses(state).some(p => [0, 1, 2].every(a => Math.abs(point.getComponent(a) - p.position[a]!) < 0.5 - shrink));

  test('overlay arrows of a shape-shifted state stay clear of every transformed piece and every sample is in view', () => {
    const state = play('U F');
    const analysis = P.analyzeEffect(state);
    let drawn = 0;
    for (const direction of [[1, 1, 1], [-1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const camera = new THREE.Vector3(...direction).normalize().multiplyScalar(30);
      const items = spec.computeOverlay(analysis, new Set(), camera);
      for (const item of items) {
        expect(item.kind).toBe('cycle');
        for (const arc of item.arcs) {
          drawn++;
          for (const point of arc) expect(insideSomePiece(state, point, 0.0)).toBe(false);
          // raycast occlusion: no piece between the camera and any sample
          for (const point of arc)
            for (let i = 1; i < 40; i++) expect(insideSomePiece(state, new THREE.Vector3().lerpVectors(camera, point, i / 40), 0.03)).toBe(false);
        }
      }
    }
    expect(drawn).toBeGreaterThan(0);
  });

  test('an arrow to a piece sticking out is anchored on the stuck-out piece, not on the old cuboid face', () => {
    const state = play('U');
    const analysis = P.analyzeEffect(state);
    const camera = new THREE.Vector3(-1, 1, -1).normalize().multiplyScalar(30); // from behind-left: UFL stands at (-0.5, 1, -1.5)
    const arcs = spec.computeOverlay(analysis, new Set(), camera).flatMap(item => item.arcs);
    const ends = arcs.map(arc => arc[arc.length - 1]!);
    expect(ends.some(end => end.z < -1.5 && Math.abs(end.x + 0.5) < 0.8 && end.y > 0.4)).toBe(true);
  });

  test('a hidden target drops the arrow: from below nothing of the top layer is drawn', () => {
    const state = play('U F');
    const analysis = P.analyzeEffect(state);
    const below = spec.computeOverlay(analysis, new Set(), new THREE.Vector3(0, -30, 0));
    const above = spec.computeOverlay(analysis, new Set(), new THREE.Vector3(0, 30, 0));
    expect(above.length).toBeGreaterThan(below.length);
    for (const item of below) if (item.kind === 'cycle') for (const id of item.ids) expect(String(id).startsWith('U')).toBe(false);
  });

  test('items are focused when their cycle holds the focused piece', () => {
    const analysis = P.analyzeEffect(play('U'));
    const camera = new THREE.Vector3(30, 30, 30);
    const items = spec.computeOverlay(analysis, spec.focusSet(analysis, 'UFl'), camera);
    expect(items.some(i => i.focused)).toBe(true);
    expect(items.filter(i => i.focused).every(i => i.kind === 'cycle' && i.ids.includes('UFl' as never))).toBe(true);
  });
});
