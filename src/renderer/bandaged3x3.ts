// Renderer side of `createBandaged3x3`: the shared cuboid scene for the 26 cubies of a 3×3×3, with the cubies of each bandaged block
// fused into one solid piece. Each cubie stays its own mesh (piece ids, sticker ids, picking, labels and turn animation are the plain
// 3×3×3 ones); inside a block the seams are removed:
// - stickers on a face shared by two cubies of a block grow to the cubie edge so they join into one tile (the selection outline follows);
// - grid lines on the faces where two cubies of a block touch are dropped (their bodies already touch), so only the block's outline is drawn;
// - centre orientation ticks are hidden on fused centres (the block's pose shows their orientation).
// Legal turns never split a block, so the fused cubies always move together.
//
// Analytics are per physical piece (`puzzle.pieces`): one arrow per moving block or singleton, anchored on the exposed face of its footprint
// that faces the camera most; one orientation mark per piece turned in place. Hover, selection and focus dimming take a block whole.
import * as THREE from 'three';
import {BANDAGED_ROTATIONS, type Bandaged3x3Analysis, type Bandaged3x3Puzzle, type BandagedPiece} from '../domain/bandaged3x3.ts';
import {CUBOID_STICKER_COLORS} from '../domain/cuboid.ts';
import {PIECE_BY_ID, PIECES_3X3, SOLVED_3X3, type PieceId, type PieceInfo} from '../domain/puzzle3x3.ts';
import {registerPuzzleRenderer, type PuzzleAnalysis, type PuzzlePieceEffect} from '../domain/puzzles.ts';
import {stickerAxes, type OverlayItem} from './analytics.ts';
import type {FlatAnchor} from './flat.ts';
import {toTurnDef} from './cuboid.ts';
import {centerUp, normalOf} from './poses.ts';
import {boxArcPath, createCuboidVisualSpec, facing, isBoxOccluded, PuzzleSceneRenderer, sweep, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';

const STICKER_HALF = 0.475;
/** a fused sticker side reaches exactly the cubie edge, where its neighbour's tile starts (no coplanar overlap to z-fight when faded) */
const FUSED_HALF = 0.5;

const offset = (a: PieceInfo, b: PieceInfo) => new THREE.Vector3(b.coordinates[0] - a.coordinates[0], b.coordinates[1] - a.coordinates[1], b.coordinates[2] - a.coordinates[2]);

/** Unit directions (in the cubie's solved frame, which is its group's local frame) toward its block neighbours. */
export function blockNeighbours(puzzle: Bandaged3x3Puzzle, piece: PieceInfo): THREE.Vector3[] {
  const block = puzzle.blockOf.get(piece.id);
  if (block === undefined) return [];
  return puzzle.blocks[block]!.map(other => offset(piece, other)).filter(d => d.manhattanLength() === 1);
}

/** The 12 edges of the unit cubie box, minus those on a face it shares with a block neighbour. */
export function fusedEdgePositions(neighbours: readonly THREE.Vector3[]): number[] {
  const positions: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const sb of [-0.5, 0.5]) for (const sc of [-0.5, 0.5]) {
      const onShared = neighbours.some(d => (d.getComponent(b) * 0.5 === sb) || (d.getComponent(c) * 0.5 === sc));
      if (onShared) continue;
      const from = new THREE.Vector3(), to = new THREE.Vector3();
      from.setComponent(axis, -0.5).setComponent(b, sb).setComponent(c, sc);
      to.setComponent(axis, 0.5).setComponent(b, sb).setComponent(c, sc);
      positions.push(...from.toArray(), ...to.toArray());
    }
  }
  return positions;
}

/** A sticker plane (in its own frame, +z out of the face) grown to the cubie edge on every side that faces a block neighbour. */
export function fusedStickerGeometry(quaternion: THREE.Quaternion, neighbours: readonly THREE.Vector3[]): THREE.PlaneGeometry | null {
  const lx = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
  const ly = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
  const reach = (axis: THREE.Vector3, sign: number) => (neighbours.some(d => d.dot(axis) * sign > 0.5) ? FUSED_HALF : STICKER_HALF);
  const [left, right, down, up] = [reach(lx, -1), reach(lx, 1), reach(ly, -1), reach(ly, 1)];
  if (left === STICKER_HALF && right === STICKER_HALF && down === STICKER_HALF && up === STICKER_HALF) return null;
  return new THREE.PlaneGeometry(left + right, down + up).translate((right - left) / 2, (up - down) / 2, 0);
}

function fuse(puzzle: Bandaged3x3Puzzle, view: PieceVisual, track: <T extends {dispose(): void}>(item: T) => T) {
  const piece = PIECE_BY_ID.get(view.id as PieceInfo['id']);
  if (!piece) return;
  const neighbours = blockNeighbours(puzzle, piece);
  if (neighbours.length === 0) return;
  const grid = view.group.children.find((c): c is THREE.LineSegments => c instanceof THREE.LineSegments && c !== view.outline);
  if (grid) grid.geometry = track(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fusedEdgePositions(neighbours), 3)));
  for (const [face, sticker] of view.stickers) {
    const n = normalOf(face);
    const along = neighbours.filter(d => Math.abs(d.dot(n)) < 0.5);
    const geometry = fusedStickerGeometry(sticker.quaternion, along);
    if (!geometry) continue;
    sticker.geometry = track(geometry);
    // the selection outline follows the grown sticker: its centre and size in the sticker's own frame
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    sticker.userData.outlineBox = {x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, width: box.max.x - box.min.x, height: box.max.y - box.min.y};
  }
  for (const child of view.group.children) if (child.userData.tick) child.visible = false;
}

const HALF: readonly [number, number, number] = [1.5, 1.5, 1.5];
const ANCHOR_OFFSET = 0.27;
const FACES = ['U', 'D', 'R', 'L', 'F', 'B'] as const;
type Anchor = {readonly point: THREE.Vector3; readonly normal: THREE.Vector3};

const cubiePosition = (id: PieceId) => new THREE.Vector3(...PIECE_BY_ID.get(id)!.coordinates);

/** The cubie slots each analytics slot covers: from the analysis when it carries them, else the home footprints of the pieces. */
const footprintsOf = (puzzle: Bandaged3x3Puzzle, analysis: PuzzleAnalysis): readonly (readonly PieceId[])[] =>
  (analysis as Partial<Bandaged3x3Analysis>).footprints ?? puzzle.pieces.map(p => p.members.map(m => m.id));

/**
 * The anchor of a footprint: on each cube face it reaches, the centroid of its cubies' outer squares on that face; the one facing the
 * camera most wins. Null when the footprint shows no face to the camera.
 */
export function footprintAnchor(footprint: readonly PieceId[], camera: THREE.Vector3): Anchor | null {
  let best: Anchor | null = null, bestScore = 1e-6;
  for (const anchor of footprintAnchors(footprint)) {
    const score = facing(anchor.normal, anchor.point, camera);
    if (score > bestScore) { best = anchor; bestScore = score; }
  }
  return best;
}

/** Every face a footprint reaches, each with the centroid of its cubies' outer squares there (camera-free, for the flat view). */
export function footprintAnchors(footprint: readonly PieceId[]): FlatAnchor[] {
  const anchors: FlatAnchor[] = [];
  for (const face of FACES) {
    const cubies = footprint.filter(id => PIECE_BY_ID.get(id)!.faces.includes(face));
    if (cubies.length === 0) continue;
    const normal = normalOf(face);
    anchors.push({point: cubies.reduce((sum, id) => sum.add(cubiePosition(id)), new THREE.Vector3()).divideScalar(cubies.length).addScaledVector(normal, 0.5), normal});
  }
  return anchors;
}

/**
 * One arrow per moving piece: a closed cycle wraps around; a path ending in a footprint that is no piece's home stops there. Each arrow is
 * kept or dropped on its own: it needs both its footprints facing the camera and an arc clear of the cube, so a hidden slot only hides the
 * arrows that touch it.
 */
function cycleItem(puzzle: Bandaged3x3Puzzle, cycle: readonly number[], footprints: readonly (readonly PieceId[])[], focus: ReadonlySet<string>, camera: THREE.Vector3): OverlayItem | null {
  const count = puzzle.pieces.length;
  const closed = cycle[cycle.length - 1]! < count;
  const centers = cycle.map(slot => (footprints[slot] ? footprintAnchor(footprints[slot]!, camera) : null));
  const n = cycle.length;
  const swap = closed && n === 2;
  const ids = cycle.filter(slot => slot < count).map(slot => puzzle.pieces[slot]!.id as never);
  const clear = (arc: THREE.Vector3[]) => arc.every(point => !isBoxOccluded(point, camera, HALF));
  let arcs: THREE.Vector3[][] = [];
  if (swap) {
    if (centers[0] && centers[1]) arcs = [boxArcPath(centers[0], centers[1], HALF)].filter(clear);
  } else {
    const ends = centers.map((center, i) => {
      if (!center) return null;
      const {u, t} = stickerAxes(center.normal);
      const cardinals = [u, t, u.clone().negate(), t.clone().negate()];
      const pick = (target: Anchor | null, not?: THREE.Vector3) => {
        const v = target ? target.point.clone().sub(center.point) : u.clone();
        v.addScaledVector(center.normal, -v.dot(center.normal));
        if (v.lengthSq() < 1e-9) v.copy(u);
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
      const at = (dir: THREE.Vector3 | undefined) => ({point: center.point.clone().addScaledVector(dir ?? u, ANCHOR_OFFSET), normal: center.normal});
      return {out: at(outDir), into: at(inDir)};
    });
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const from = ends[i], to = ends[(i + 1) % n];
      if (!from || !to) continue;
      const arc = boxArcPath(from.out, to.into, HALF);
      if (clear(arc)) arcs.push(arc);
    }
  }
  if (arcs.length === 0) return null;
  return {kind: 'cycle', orbit: 'PIECES' as never, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap};
}

/**
 * A block's in-place quarter turn as seen from outside a face with outward `normal`: `quarter-cw` or `quarter-ccw` when it turns about that
 * face's axis, otherwise null (drawn as an undirected mark). The axis of a +90° rotation is its skew part.
 */
function blockQuarter(rotation: number, normal: THREE.Vector3): string | null {
  const m = BANDAGED_ROTATIONS[rotation];
  if (!m || m[0][0] + m[1][1] + m[2][2] !== 1) return null;
  const axis = new THREE.Vector3(m[2][1] - m[1][2], m[0][2] - m[2][0], m[1][0] - m[0][1]).multiplyScalar(0.5);
  const along = axis.dot(normal);
  // right-handed about the outward normal is counterclockwise seen from outside
  return along > 0.99 ? 'quarter-ccw' : along < -0.99 ? 'quarter-cw' : null;
}

/** The mark of a piece turned in place: the 3×3×3 twist, flip and centre marks for singletons, a turn arc on its best face for a block. */
function orientationItem(piece: BandagedPiece, effect: PuzzlePieceEffect, focused: boolean, camera: THREE.Vector3): OverlayItem | null {
  const id = piece.id as never;
  const cubie = piece.members[0]!;
  const position = cubiePosition(cubie.id);
  if (piece.block === undefined && cubie.kind === 'corner') {
    const dir = position.clone().normalize();
    const vertex = position.clone().multiplyScalar(1.5).addScaledVector(dir, 0.12);
    if (facing(dir, vertex, camera) <= 1e-6) return null;
    const e1 = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const e2 = new THREE.Vector3().crossVectors(dir, e1);
    const arc = effect.change === 'twist-cw' ? sweep(vertex, e1, e2, 0.42, 20, -230, 30) : sweep(vertex, e1, e2, 0.42, -20, 230, 30);
    return {kind: 'twist', id, focused, arcs: [arc], doubleHeaded: false};
  }
  if (piece.block === undefined && cubie.kind === 'edge') {
    const n1 = normalOf(cubie.faces[0]!), n2 = normalOf(cubie.faces[1]!);
    const out = n1.clone().add(n2).normalize();
    const mid = position.clone().addScaledVector(n1, 0.5).addScaledVector(n2, 0.5);
    if (facing(out, mid, camera) <= 1e-6) return null;
    const s1 = position.clone().addScaledVector(n1, 0.5), s2 = position.clone().addScaledVector(n2, 0.5);
    const arc = Array.from({length: 17}, (_, i) => {
      const t = i / 16;
      return new THREE.Vector3().lerpVectors(s1, s2, t).addScaledVector(out, 0.3 * Math.sin(Math.PI * t) + 0.04);
    });
    return {kind: 'flip', id, focused, arcs: [arc], doubleHeaded: true};
  }
  // a centre, or a block: a rotation mark on the face of its footprint that faces the camera most
  const anchor = footprintAnchor(piece.members.map(m => m.id), camera);
  if (!anchor) return null;
  const c = anchor.point.clone().addScaledVector(anchor.normal, 0.01);
  const face = FACES.find(f => normalOf(f).dot(anchor.normal) > 0.99)!;
  const u = centerUp(face);
  const t = new THREE.Vector3().crossVectors(u, anchor.normal);
  const quarter = piece.block === undefined ? effect.change : blockQuarter(effect.orientation, anchor.normal);
  const arcs = quarter === 'quarter-cw' ? [sweep(c, u, t, 0.34, 6, 90)]
    : quarter === 'quarter-ccw' ? [sweep(c, u, t, 0.34, -6, -90)]
    : [sweep(c, u, t, 0.34, 8, 90), sweep(c, u, t, 0.34, 188, 270)];
  return {kind: 'rotation', id, focused, arcs, doubleHeaded: false};
}

/** The solved bounding box of a piece: a block's outline covers its whole home footprint. */
export function homeBox(piece: BandagedPiece): {center: THREE.Vector3; size: THREE.Vector3} {
  const box = new THREE.Box3();
  for (const m of piece.members) box.expandByPoint(new THREE.Vector3(...m.coordinates));
  return {center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()).addScalar(1)};
}

export function createBandaged3x3VisualSpec(puzzle: Bandaged3x3Puzzle): PuzzleVisualSpec {
  const base = createCuboidVisualSpec({
    pieces: PIECES_3X3,
    pieceById: PIECE_BY_ID,
    colors: CUBOID_STICKER_COLORS,
    halfExtents: [1.5, 1.5, 1.5],
    solvedState: () => SOLVED_3X3,
    applyMove: puzzle.applyMove,
    turnDef: family => {
      const data = puzzle.turnData(family);
      return data && toTurnDef(data);
    },
  });
  const memberIds = (piece: BandagedPiece) => piece.members.map(m => m.id as string);
  return {
    ...base,
    solvedOutlinePosition(id) {
      const piece = puzzle.pieceOf.get(id as PieceId);
      return piece ? homeBox(piece).center : base.solvedOutlinePosition(id);
    },
    solvedOutlineSize(id) {
      const piece = puzzle.pieceOf.get(id as PieceId);
      return piece ? homeBox(piece).size : null;
    },
    physicalPiece(id) {
      const piece = puzzle.pieceOf.get(id as PieceId);
      return piece ? {id: piece.id, members: memberIds(piece)} : null;
    },
    focusSet(analysis, pieceId) {
      if (!pieceId) return new Set();
      const piece = puzzle.pieceOf.get(pieceId as PieceId);
      if (!piece) return new Set([pieceId]);
      const focused = new Set<BandagedPiece>([piece]);
      if (analysis)
        for (const {cycle} of analysis.cycles)
          if (cycle.includes(piece.index)) for (const slot of cycle) if (slot < puzzle.pieces.length) focused.add(puzzle.pieces[slot]!);
      return new Set([...focused].flatMap(p => [p.id, ...memberIds(p)]));
    },
    computeOverlay(analysis, focus, camera) {
      const items: OverlayItem[] = [];
      const footprints = footprintsOf(puzzle, analysis);
      for (const {cycle} of analysis.cycles) {
        if (cycle.length < 2) continue;
        const item = cycleItem(puzzle, cycle, footprints, focus, camera);
        if (item) items.push(item);
      }
      for (const effect of analysis.orientationChanges) {
        if (effect.moved) continue; // a moved piece shows its arrow; marks are for pieces turned in place
        const piece = puzzle.pieces[effect.index];
        if (!piece || piece.id !== effect.id) continue;
        const item = orientationItem(piece, effect, focus.has(piece.id), camera);
        if (item) items.push(item);
      }
      return items;
    },
    flatSlot(analysis, _orbit, slot) {
      const footprint = footprintsOf(puzzle, analysis)[slot];
      if (!footprint) return null;
      return {id: slot < puzzle.pieces.length ? puzzle.pieces[slot]!.id : null, anchors: footprintAnchors(footprint)};
    },
    buildPieces(scene, track) {
      const built = base.buildPieces(scene, track);
      for (const view of built.pieces.values()) fuse(puzzle, view, track);
      return built;
    },
  };
}

/** Gives a bandaged 3×3×3 preset its scene renderer and registers it in the renderer registry. */
export function registerBandaged3x3Renderer(puzzle: Bandaged3x3Puzzle): void {
  const spec = createBandaged3x3VisualSpec(puzzle);
  const factory = (options: Parameters<typeof puzzle.setRenderer>[0] extends (o: infer O) => unknown ? O : never) => new PuzzleSceneRenderer(spec, options);
  puzzle.setRenderer(factory);
  registerPuzzleRenderer(puzzle.definition.id, factory);
}
