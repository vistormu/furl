// View-relative move mapping for cuboid puzzles. A workspace names its moves (`F`, `R`, `x`, ...) from its default view, so each
// one is conjugated by the rotation that carries the view's frame onto the world frame (right = +X, up = +Y, front = +Z).
// Conjugation is only exact through symmetries of the puzzle, so a frame is used only when it maps every family onto a family of the
// same group, order and layers; otherwise the view falls back to the next candidate frame, finally to the identity.
import {dot, type Vec3} from './rigid.ts';
import type {Move} from './sequence-types.ts';

/** Where the view's own right, up and front axes point in world axes. */
export type Frame = {readonly right: Vec3; readonly up: Vec3; readonly front: Vec3};

export const IDENTITY_FRAME: Frame = {right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1]};
export const Y_90: Frame = {right: [0, 0, -1], up: [0, 1, 0], front: [1, 0, 0]};
export const Y_180: Frame = {right: [-1, 0, 0], up: [0, 1, 0], front: [0, 0, -1]};
export const Y_270: Frame = {right: [0, 0, 1], up: [0, 1, 0], front: [-1, 0, 0]};
export const X_90: Frame = {right: [1, 0, 0], up: [0, 0, 1], front: [0, -1, 0]};
export const X_180: Frame = {right: [1, 0, 0], up: [0, -1, 0], front: [0, 0, -1]};
export const X_270: Frame = {right: [1, 0, 0], up: [0, 0, -1], front: [0, 1, 0]};

/** Frames of the canonical views for puzzles with the full octahedral symmetry group (cubes). */
export const OCTAHEDRAL_FRAMES: Readonly<Record<string, Frame>> = Object.freeze({
  'iso-ufr': IDENTITY_FRAME, front: IDENTITY_FRAME, 'iso-dfr': IDENTITY_FRAME,
  'iso-ubr': Y_90, right: Y_90, 'iso-dbr': Y_90,
  'iso-ubl': Y_180, back: Y_180, 'iso-dbl': Y_180,
  'iso-ufl': Y_270, left: Y_270, 'iso-dfl': Y_270,
  top: X_270, bottom: X_90,
});

/**
 * Frames for puzzles with dihedral symmetry (Y rotations and the X 180° flip): top and bottom views can only be the front frame
 * or the 180° flip, so an order-4 axis is never swapped with an order-2 axis.
 */
export const DIHEDRAL_FRAMES: Readonly<Record<string, Frame>> = Object.freeze({
  'iso-ufr': IDENTITY_FRAME, front: IDENTITY_FRAME, 'iso-dfr': IDENTITY_FRAME, top: IDENTITY_FRAME,
  'iso-ubr': Y_90, right: Y_90, 'iso-dbr': Y_90,
  'iso-ubl': Y_180, back: Y_180, 'iso-dbl': Y_180,
  'iso-ufl': Y_270, left: Y_270, 'iso-dfl': Y_270,
  bottom: X_180,
});

/** A view-frame vector expressed in world axes. */
export const frameToWorld = (f: Frame, v: Vec3): Vec3 => [
  v[0] * f.right[0] + v[1] * f.up[0] + v[2] * f.front[0],
  v[0] * f.right[1] + v[1] * f.up[1] + v[2] * f.front[1],
  v[0] * f.right[2] + v[1] * f.up[2] + v[2] * f.front[2],
];
/** A world vector expressed in view-frame axes. */
export const frameToView = (f: Frame, v: Vec3): Vec3 => [dot(v, f.right), dot(v, f.up), dot(v, f.front)];

/** The facts about a family that conjugation needs. */
export type SymmetryFamily = {
  /** families conjugate into one another only within a group (faces, wide turns, slices, rotations, ...) */
  readonly group: string;
  /** signed axis direction the family follows (`M` follows `L`, `E` follows `D`, `S` follows `F`) */
  readonly orientVec: Vec3;
  /** unsigned turn axis, for the layer check */
  readonly axisVec: Vec3;
  /** layer coordinates along `axisVec` that the family turns */
  readonly layers: readonly number[];
  readonly order: number;
};

/** A reflection plane of a puzzle that maps every move family onto an exact counterpart. */
export type MirrorPlane = {
  readonly id: string;
  readonly label: string;
  /** Reflects a single move in the puzzle's canonical frame. */
  readonly mirrorMove: (move: Move) => Move;
};

export type MirrorPlaneCandidate = {
  readonly id: string;
  readonly label: string;
  /** Unit normal of the reflection plane in canonical world axes. */
  readonly normal: Vec3;
};

/** The three orthogonal reflection planes shared by cubes and cuboids. */
export const ORTHOGONAL_MIRROR_PLANES: readonly MirrorPlaneCandidate[] = Object.freeze([
  Object.freeze({id: 'lr', label: 'left–right', normal: Object.freeze([1, 0, 0]) as Vec3}),
  Object.freeze({id: 'ud', label: 'top–bottom', normal: Object.freeze([0, 1, 0]) as Vec3}),
  Object.freeze({id: 'fb', label: 'front–back', normal: Object.freeze([0, 0, 1]) as Vec3}),
]);

/** Reflects vector `v` across the plane through the origin with unit normal `normal`. */
export const reflectVec = (v: Vec3, normal: Vec3): Vec3 => {
  const k = 2 * dot(v, normal);
  // diagonal normals carry irrational components: snap results that are integers up to rounding so family axes still match exactly
  const snap = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) + 0 : x);
  return [snap(v[0] - k * normal[0]), snap(v[1] - k * normal[1]), snap(v[2] - k * normal[2])];
};

export type SymmetryKind = 'octahedral' | 'dihedral' | 'auto';
export type ViewMapper = {
  /** a move named in `viewId`'s frame, as the physical (world-frame) move it performs */
  readonly map: (viewId: string, move: Move) => Move;
  /** the inverse of `map`: a physical move as it is named in `viewId`'s frame */
  readonly unmap: (viewId: string, move: Move) => Move;
  /** the frame a view resolved to (after the symmetry check) */
  readonly frameOf: (viewId: string) => Frame;
};

const sameLayers = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every(x => b.some(y => Math.abs(x - y) < 1e-3));

/** The family `spec` conjugates into when its orientation vector is carried to `axis`, or -1; with the sign of the match. */
function match<F extends SymmetryFamily>(families: readonly F[], spec: F, axis: Vec3, carry: (v: Vec3) => Vec3): {family: number; sign: number} | null {
  const axisImage = carry(spec.axisVec);
  for (const sign of [1, -1]) {
    for (let family = 0; family < families.length; family++) {
      const c = families[family]!;
      if (c.group !== spec.group || dot(axis, c.orientVec) !== sign) continue;
      // exact symmetry: same order, and the turned layers map onto the candidate's layers
      if (c.order !== spec.order) continue;
      const flip = dot(axisImage, c.axisVec);
      if (!sameLayers(spec.layers.map(l => l * flip), c.layers)) continue;
      return {family, sign};
    }
  }
  return null;
}

/** Whether a frame is an exact symmetry of the puzzle: every family carried by it lands on a matching family. */
export function isSymmetryFrame(families: readonly SymmetryFamily[], frame: Frame): boolean {
  const carry = (v: Vec3) => frameToWorld(frame, v);
  return families.every(spec => match(families, spec, carry(spec.orientVec), carry) !== null);
}

/**
 * Builds the view mapper of a puzzle. `kind` picks the candidate frame tables: octahedral (cubes), dihedral (cuboids with
 * square cross-sections), or `auto` (octahedral, then dihedral, then identity: whichever frame is an exact symmetry wins).
 * `accept` narrows the candidates further (bandaged puzzles accept only frames that map their blocks onto blocks).
 * A move whose family has no counterpart is returned unchanged.
 */
export function createViewMapper(families: readonly SymmetryFamily[], kind: SymmetryKind, accept?: (frame: Frame) => boolean): ViewMapper {
  const tables = kind === 'octahedral' ? [OCTAHEDRAL_FRAMES] : kind === 'dihedral' ? [DIHEDRAL_FRAMES] : [OCTAHEDRAL_FRAMES, DIHEDRAL_FRAMES];
  const resolved = new Map<string, Frame>();
  const frameOf = (viewId: string): Frame => {
    let frame = resolved.get(viewId);
    if (!frame) {
      const candidates = tables.flatMap(t => (t[viewId] ? [t[viewId]!] : []));
      frame = candidates.find(f => isSymmetryFrame(families, f) && (accept?.(f) ?? true)) ?? IDENTITY_FRAME;
      resolved.set(viewId, frame);
    }
    return frame;
  };
  const conjugate = (move: Move, carry: (v: Vec3) => Vec3): Move => {
    const spec = families[move.family];
    if (!spec) throw new RangeError(`unsupported family ${move.family}`);
    const found = match(families, spec, carry(spec.orientVec), carry);
    if (!found) return move;
    // half-turn families are their own inverse: a flipped axis does not reverse them
    const reversed = families[found.family]!.order === 2 ? move.reversed : found.sign > 0 ? move.reversed : !move.reversed;
    return {family: found.family, amount: move.amount, reversed};
  };
  return {
    frameOf,
    map: (viewId, move) => conjugate(move, v => frameToWorld(frameOf(viewId), v)),
    unmap: (viewId, move) => conjugate(move, v => frameToView(frameOf(viewId), v)),
  };
}

/** Whether reflecting across `normal` is an exact symmetry of the puzzle's move families. */
export function isMirrorSymmetry(families: readonly SymmetryFamily[], normal: Vec3): boolean {
  const carry = (v: Vec3) => reflectVec(v, normal);
  return families.every(spec => match(families, spec, carry(spec.orientVec), carry) !== null);
}

/**
 * Builds the exact mirror planes of a puzzle from candidate reflection planes (default: the three orthogonal planes).
 * Only planes that map every family onto a matching family of the same group, order and layers are kept.
 * Because a reflection is orientation-reversing (det = -1), non-half-turn rotations flip direction once extra.
 */
export function createMirrorPlanes(
  families: readonly SymmetryFamily[],
  candidates: readonly MirrorPlaneCandidate[] = ORTHOGONAL_MIRROR_PLANES,
): readonly MirrorPlane[] {
  const planes: MirrorPlane[] = [];
  for (const candidate of candidates) {
    if (!isMirrorSymmetry(families, candidate.normal)) continue;
    const carry = (v: Vec3) => reflectVec(v, candidate.normal);
    const mirrorMove = (move: Move): Move => {
      const spec = families[move.family];
      if (!spec) throw new RangeError(`unsupported family ${move.family}`);
      const found = match(families, spec, carry(spec.orientVec), carry);
      if (!found) return move;
      const order = families[found.family]!.order;
      const selfInverse = (move.amount * 2) % order === 0;
      const reversed = selfInverse ? move.reversed : found.sign > 0 ? !move.reversed : move.reversed;
      return {family: found.family, amount: move.amount, reversed};
    };
    planes.push(Object.freeze({id: candidate.id, label: candidate.label, mirrorMove}));
  }
  return Object.freeze(planes);
}
