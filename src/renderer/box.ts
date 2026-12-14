// Renderer side of `createBoxPuzzle`: the visual spec of a shape-shifting cuboid, and its registration in the renderer registry.
// Kept out of `src/domain` so the sync server's bundle never reaches Three.js.
//
// Every piece is drawn as its real box, modelled once around its own centre and posed by the exact position and rotation the domain gives it,
// so a piece that sticks out of the solved shape is simply drawn where it is. Analytics geometry is computed against the transformed piece
// bodies of the shown state, not against a fixed bounding box: an anchor sits on a face of the occupant that is really exposed, an arc is lifted
// clear of every body, and an arrow is dropped when a sample of it lies behind a body (the same approach as `mixup3x3.ts`).
import * as THREE from 'three';
import {BOX_STICKER_COLORS} from '../domain/boxPuzzle.ts';
import type {BoxPuzzleImpl} from '../domain/boxPuzzle.ts';
import {registerPuzzleRenderer, type PuzzleAnalysis, type PuzzleRendererOptions, type PuzzleState} from '../domain/puzzles.ts';
import type {Move} from '../domain/sequence-types.ts';
import type {OverlayItem} from './analytics.ts';
import type {FlatSlot} from './flat.ts';
import {clampProgress, normalOf, type Pose} from './poses.ts';
import {boxArcPath, facing, PuzzleSceneRenderer, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';

const BODY_COLOR = 0x1a1a2e;
const GRID_COLOR = 0x1a1a2e;
const STICKER_INSET = 0.025;
const STICKER_LIFT = 0.002;
const ANCHOR_LIFT = 0.04;
const ANCHOR_OFFSET = 0.27;
const CLEARANCE = 0.06;

const v3 = (a: readonly [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2]);
const rotationQuaternion = (m: readonly (readonly number[])[]): THREE.Quaternion =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(
    m[0]![0]!, m[0]![1]!, m[0]![2]!, 0, m[1]![0]!, m[1]![1]!, m[1]![2]!, 0, m[2]![0]!, m[2]![1]!, m[2]![2]!, 0, 0, 0, 0, 1,
  )).normalize();
const WORLD_NORMALS: readonly THREE.Vector3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => new THREE.Vector3(x, y, z));

/** The in-plane axes of an anchor on a face with outward `normal`: the face's "up" (as for centre marks) and its clockwise tangent. */
const planeAxes = (normal: THREE.Vector3): [THREE.Vector3, THREE.Vector3] => {
  const u = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(0, 0, -Math.sign(normal.y)) : new THREE.Vector3(0, 1, 0);
  return [u, new THREE.Vector3().crossVectors(u, normal)];
};

export function createBoxVisualSpec(puzzle: BoxPuzzleImpl): PuzzleVisualSpec {
  const {pieces, families, cells, rotations} = puzzle;
  const count = pieces.length;
  const half = [0, 1, 2].map(a => Math.max(...cells.map(c => Math.abs(c[a]!))) + 0.5) as [number, number, number];
  const solvedHalf = [0, 1, 2].map(a => Math.max(...pieces.map(p => Math.abs(p.home[a]!))) + 0.5) as [number, number, number];
  // a quarter turn about an axis swaps the other two, so each of them reaches as far as the longer (pieces are unit cubes: a body's half-size is half a cell)
  const maxHalf = [...solvedHalf] as [number, number, number];
  for (const f of families) {
    if (f.order !== 4) continue;
    const [b, c] = [0, 1, 2].filter(a => a !== f.axisIndex) as [number, number];
    const reach = Math.max(puzzle.mechanism.dims[b]!, puzzle.mechanism.dims[c]!) / 2;
    maxHalf[b] = Math.max(maxHalf[b]!, reach);
    maxHalf[c] = Math.max(maxHalf[c]!, reach);
  }
  const shifts = maxHalf.some((m, a) => m > solvedHalf[a]! + 1e-9);
  const rotationOf = (index: number) => rotationQuaternion(rotations[index]!);

  // ---- poses: the exact position and rotation of every piece ----

  const restingPoses = (state: PuzzleState): Map<string, Pose> => {
    const result = new Map<string, Pose>();
    const data = state.BOX!;
    puzzle.poses(state).forEach((p, i) => result.set(pieces[i]!.id, {position: v3(p.position), quaternion: rotationOf(data.orientation[i]!)}));
    return result;
  };

  const computePoses = (state: PuzzleState, turn?: {readonly move: Move; readonly progress: number}): Map<string, Pose> => {
    if (!turn) return restingPoses(state);
    const progress = clampProgress(turn.progress);
    if (progress >= 1) return restingPoses(puzzle.applyMove(state, turn.move));
    const spec = families[turn.move.family];
    if (!spec) throw new RangeError(`unknown family index ${turn.move.family}`);
    const resting = restingPoses(state);
    if (progress === 0) return resting;
    const angle = spec.sign * (turn.move.reversed ? -1 : 1) * turn.move.amount * ((2 * Math.PI) / spec.order) * progress;
    const q = new THREE.Quaternion().setFromAxisAngle(v3(spec.axisVec), angle);
    for (const pose of resting.values()) {
      const along = pose.position.getComponent(spec.axisIndex);
      if (along > spec.range[0] + 1e-9 && along < spec.range[1] - 1e-9) {
        pose.position.applyQuaternion(q);
        pose.quaternion.premultiply(q);
      }
    }
    return resting;
  };

  // ---- the current shape, read from the analysis: where every piece body really is ----

  type Body = {readonly index: number; readonly center: THREE.Vector3; readonly half: THREE.Vector3; readonly inverse: THREE.Quaternion; readonly aabb: THREE.Vector3};
  type Shape = {readonly bodies: readonly Body[]; /** piece index sitting in a cell slot */ readonly at: ReadonlyMap<number, number>};

  /** Pieces absent from the analysis sit in their home cell, unrotated. */
  const shapeOf = (analysis: PuzzleAnalysis): Shape => {
    const effects = new Map(analysis.affected.map(e => [e.index, e]));
    const bodies: Body[] = [];
    const at = new Map<number, number>();
    pieces.forEach((piece, index) => {
      const effect = effects.get(index);
      const slot = effect?.slot ?? index;
      const q = rotationOf(effect?.orientation ?? 0);
      const size = v3(piece.size);
      const aabb = size.clone().applyQuaternion(q);
      aabb.set(Math.abs(aabb.x), Math.abs(aabb.y), Math.abs(aabb.z));
      bodies.push({index, center: v3(cells[slot]!), half: size.multiplyScalar(0.5), inverse: q.clone().invert(), aabb});
      at.set(slot, index);
    });
    return {bodies, at};
  };
  const insideBody = (p: THREE.Vector3, body: Body, margin: number): boolean => {
    const l = p.clone().sub(body.center).applyQuaternion(body.inverse);
    return Math.abs(l.x) < body.half.x + margin && Math.abs(l.y) < body.half.y + margin && Math.abs(l.z) < body.half.z + margin;
  };
  const insideAny = (p: THREE.Vector3, shape: Shape, margin: number, except = -1) => shape.bodies.some(b => b.index !== except && insideBody(p, b, margin));
  /** Does the straight sight line from the camera to `p` pass through a piece body before reaching `p`? */
  const hidden = (p: THREE.Vector3, camera: THREE.Vector3, shape: Shape): boolean => {
    const q = new THREE.Vector3();
    for (let i = 1; i < 48; i++) if (insideAny(q.lerpVectors(camera, p, i / 48), shape, -0.02)) return true;
    return false;
  };
  /** Push a point radially outward until it is clear of every body. */
  const lifted = (p: THREE.Vector3, shape: Shape): THREE.Vector3 => {
    const q = p.clone();
    for (let i = 0; i < 80 && insideAny(q, shape, CLEARANCE); i++) q.multiplyScalar(1.03);
    return q;
  };

  // ---- analytics anchors ----

  type Anchor = {readonly point: THREE.Vector3; readonly normal: THREE.Vector3; readonly axes: readonly [THREE.Vector3, THREE.Vector3]; readonly offset: number};

  /**
   * The anchor of a cell slot: on the face of its occupant that is exposed and faces the camera most, or, for a cell the piece has left,
   * on the outward face of its solved cell. Null when no such face can be seen.
   */
  const slotAnchor = (slot: number, camera: THREE.Vector3, shape: Shape): Anchor | null => {
    let best: Anchor | null = null, bestScore = 1e-6;
    for (const anchor of slotAnchors(slot, shape)) {
      const score = facing(anchor.normal, anchor.point, camera);
      if (score > bestScore) { best = anchor; bestScore = score; }
    }
    return best;
  };

  /** Every exposed face of a cell slot (of its occupant, or of the home piece for a cell it has left), camera-free. */
  const slotAnchors = (slot: number, shape: Shape): Anchor[] => {
    const occupant = shape.at.get(slot);
    const centre = v3(cells[slot]!);
    const anchors: Anchor[] = [];
    const consider = (normal: THREE.Vector3, point: THREE.Vector3) => anchors.push({point, normal, axes: planeAxes(normal), offset: ANCHOR_OFFSET});
    if (occupant !== undefined) {
      const body = shape.bodies[occupant]!;
      for (const n of WORLD_NORMALS) {
        const reach = Math.abs(n.x) * body.aabb.x / 2 + Math.abs(n.y) * body.aabb.y / 2 + Math.abs(n.z) * body.aabb.z / 2;
        const surface = centre.clone().addScaledVector(n, reach);
        if (insideAny(surface.clone().addScaledVector(n, 0.05), shape, 0, occupant)) continue; // a neighbour covers this face
        consider(n, surface.addScaledVector(n, ANCHOR_LIFT));
      }
    } else if (slot < count) {
      for (const face of pieces[slot]!.faces) consider(normalOf(face), centre.clone().addScaledVector(normalOf(face), 0.5 + ANCHOR_LIFT));
    }
    return anchors;
  };

  const flatSlot = (analysis: PuzzleAnalysis, slot: number): FlatSlot | null =>
    cells[slot] ? {id: slot < count ? pieces[slot]!.id : null, anchors: slotAnchors(slot, shapeOf(analysis))} : null;

  const cycleItem = (cycle: readonly number[], focus: ReadonlySet<string>, camera: THREE.Vector3, shape: Shape): OverlayItem | null => {
    // a cycle of solved cells closes; a path of moved pieces ends in a cell the solved shape does not have and its last step does not exist
    const closed = cycle[cycle.length - 1]! < count;
    const centers = cycle.map(slot => slotAnchor(slot, camera, shape));
    if (centers.some(c => c === null)) return null;
    const n = cycle.length;
    const swap = closed && n === 2;
    const ids = cycle.filter(slot => slot < count).map(slot => pieces[slot]!.id as never);
    let arcs: THREE.Vector3[][];
    if (swap) arcs = [boxArcPath(centers[0]!, centers[1]!, half)];
    else {
      const edgeCount = closed ? n : n - 1;
      const anchors = cycle.map((_, i) => {
        const center = centers[i]!;
        const [a, b] = center.axes;
        const cardinals = [a, b, a.clone().negate(), b.clone().negate()];
        const pick = (target: Anchor, not?: THREE.Vector3) => {
          const v = target.point.clone().sub(center.point);
          v.addScaledVector(center.normal, -v.dot(center.normal));
          if (v.lengthSq() < 1e-9) v.copy(a);
          let best = cardinals[0]!, score = -Infinity;
          for (const c of cardinals) {
            if (not && c.dot(not) > 0.99) continue;
            const s = c.dot(v);
            if (s > score) { best = c; score = s; }
          }
          return best;
        };
        const hasNext = closed || i < n - 1, hasPrev = closed || i > 0;
        const outDir = hasNext ? pick(centers[(i + 1) % n]!) : undefined;
        const inDir = hasPrev ? pick(centers[(i - 1 + n) % n]!, outDir) : undefined;
        const at = (dir: THREE.Vector3 | undefined) => ({point: center.point.clone().addScaledVector(dir ?? a, center.offset), normal: center.normal});
        return {out: at(outDir), into: at(inDir)};
      });
      arcs = Array.from({length: edgeCount}, (_, i) => boxArcPath(anchors[i]!.out, anchors[(i + 1) % n]!.into, half));
    }
    // clear the current envelope (a piece may stick out), then drop the arrow when any sample is behind a piece
    arcs = arcs.map(arc => arc.map(point => lifted(point, shape)));
    if (arcs.some(arc => arc.some(point => hidden(point, camera, shape)))) return null;
    return {kind: 'cycle', orbit: 'BOX' as never, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap};
  };

  const computeOverlay: PuzzleVisualSpec['computeOverlay'] = (analysis, focus, camera) => {
    const items: OverlayItem[] = [];
    const shape = shapeOf(analysis);
    for (const {cycle} of analysis.cycles) {
      if (cycle.length < 2) continue;
      const item = cycleItem(cycle, focus, camera, shape);
      if (item) items.push(item);
    }
    return items;
  };

  // ---- meshes ----

  const buildPieces: PuzzleVisualSpec['buildPieces'] = (scene, track) => {
    const map = new Map<string, PieceVisual>();
    for (const piece of pieces) {
      const [sx, sy, sz] = piece.size;
      const group = new THREE.Group();
      const materials: THREE.Material[] = [];
      const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(track(m)); return m; };
      const stickers = new Map<string, THREE.Mesh>();

      const bodyGeometry = track(new THREE.BoxGeometry(sx, sy, sz));
      const body = new THREE.Mesh(bodyGeometry, material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})));
      body.userData.id = piece.id;
      group.add(body, new THREE.LineSegments(track(new THREE.EdgesGeometry(bodyGeometry)), material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));

      for (const face of piece.faces) {
        const normal = normalOf(face);
        const [width, height] = [[sz, sy], [sx, sz], [sx, sy]][[normal.x, normal.y, normal.z].findIndex(c => Math.abs(c) > 0.5)]!.map(s => s - 2 * STICKER_INSET) as [number, number];
        const reach = Math.abs(normal.x) * sx / 2 + Math.abs(normal.y) * sy / 2 + Math.abs(normal.z) * sz / 2;
        const plane = new THREE.Mesh(track(new THREE.PlaneGeometry(width, height)), material(new THREE.MeshBasicMaterial({color: BOX_STICKER_COLORS[face] ?? 0xcccccc, side: THREE.FrontSide})));
        plane.position.copy(normal).multiplyScalar(reach + STICKER_LIFT);
        plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        plane.userData.outlineScale = Math.min(width, height) / 0.94;
        group.add(plane);
        stickers.set(face, plane);
      }
      const outlineGeometry = new THREE.BoxGeometry(sx + 0.06, sy + 0.06, sz + 0.06);
      const outline = new THREE.LineSegments(track(new THREE.EdgesGeometry(outlineGeometry)), track(new THREE.LineBasicMaterial({color: 0xffffff})));
      outlineGeometry.dispose();
      outline.visible = false;
      group.add(outline);
      scene.add(group);
      map.set(piece.id, {id: piece.id, group, body, outline, materials, stickers, stickerNormal: normalOf, patches: []});
    }

    const unit = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)));
    const solvedOutline = new THREE.LineSegments(unit, track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
    solvedOutline.visible = false;
    scene.add(solvedOutline);
    const ring = track(new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x! * 0.47, y! * 0.47, 0))));
    const stickerOutline = new THREE.LineLoop(ring, track(new THREE.LineBasicMaterial({color: 0xffffff, depthTest: false})));
    stickerOutline.renderOrder = 5;
    stickerOutline.visible = false;
    scene.add(stickerOutline);
    return {pieces: map, solvedOutline, stickerOutline};
  };

  return {
    defaultStickerColors: BOX_STICKER_COLORS,
    solvedState: () => puzzle.solved,
    applyMove: puzzle.applyMove,
    viewHalf: Math.max(...solvedHalf) * 1.7,
    maxHalf: shifts ? maxHalf : undefined,
    parseSticker: id => {
      const meta = puzzle.definition.describeSticker(id);
      return meta ? {piece: meta.pieceId, face: meta.face} : null;
    },
    solvedOutlinePosition: pieceId => {
      const piece = puzzle.pieceById.get(pieceId);
      return piece ? v3(piece.home) : null;
    },
    buildPieces,
    computePoses,
    focusSet(analysis, pieceId) {
      if (!pieceId) return new Set();
      const set = new Set<string>([pieceId]);
      const home = pieces.findIndex(p => p.id === pieceId);
      if (analysis && home >= 0)
        for (const {cycle} of analysis.cycles)
          if (cycle.includes(home)) for (const slot of cycle) if (slot < count) set.add(pieces[slot]!.id);
      return set;
    },
    computeOverlay,
    flatSlot: (analysis, _orbit, slot) => flatSlot(analysis, slot),
  };
}

/** Gives a shape-shifting cuboid its scene renderer and registers it in the renderer registry. */
export function registerBoxPuzzleRenderer(puzzle: BoxPuzzleImpl): void {
  const spec = createBoxVisualSpec(puzzle);
  const factory = (options: PuzzleRendererOptions) => new PuzzleSceneRenderer(spec, options);
  puzzle.setRenderer(factory);
  registerPuzzleRenderer(puzzle.definition.id, factory);
}
