// Renderer side of `createBandaged3x3`: the shared cuboid scene for the 26 cubies of a 3×3×3, with the cubies of each bandaged block
// fused into one solid piece. Each cubie stays its own mesh (piece ids, sticker ids, picking, labels, turn animation and analytics are
// the plain 3×3×3 ones); inside a block the seams are removed:
// - stickers on a face shared by two cubies of a block grow to the cubie edge so they join into one tile (the selection outline follows);
// - grid lines on the faces where two cubies of a block touch are dropped (their bodies already touch), so only the block's outline is drawn;
// - centre orientation ticks are hidden on fused centres (the block's pose shows their orientation).
// Legal turns never split a block, so the fused cubies always move together.
import * as THREE from 'three';
import type {Bandaged3x3Puzzle} from '../domain/bandaged3x3.ts';
import {CUBOID_STICKER_COLORS} from '../domain/cuboid.ts';
import {PIECE_BY_ID, PIECES_3X3, SOLVED_3X3, type PieceInfo} from '../domain/puzzle3x3.ts';
import {registerPuzzleRenderer} from '../domain/puzzles.ts';
import {toTurnDef} from './cuboid.ts';
import {normalOf} from './poses.ts';
import {createCuboidVisualSpec, PuzzleSceneRenderer, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';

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
  return {
    ...base,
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
