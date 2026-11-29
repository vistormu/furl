// Shared 3d rigid-rotation math and exact orbit-table derivation for orbit-based cuboid puzzles.
// Permutation and orientation tables are derived from rotations of slot positions and sticker normals, never hand-written.
// Pure domain code: no Three.js, no DOM (the sync server imports it through the built-in puzzle modules).
import type {OrbitState} from './puzzle3x3.ts';
import type {PuzzleState} from './puzzles.ts';

export type Vec3 = readonly [number, number, number];

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
export const near = (a: Vec3, b: Vec3): boolean =>
  Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3;

/** Rodrigues rotation of `v` about unit `axis` by `angle` radians. */
export function rotateVec(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle), k = dot(axis, v) * (1 - c), cr = cross(axis, v);
  return [v[0] * c + cr[0] * s + axis[0] * k, v[1] * c + cr[1] * s + axis[1] * k, v[2] * c + cr[2] * s + axis[2] * k];
}

export const identityPermutation = (n: number): number[] => Array.from({length: n}, (_, i) => i);

/** Outward unit normals of the six cube faces, by face letter. */
export const FACE_NORMALS: Readonly<Record<string, Vec3>> = Object.freeze({
  U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1],
});

/** The "up" of a single-sticker piece (a centre) on each face: the in-plane direction its orientation is measured against. */
export const FACE_UPS: Readonly<Record<string, Vec3>> = Object.freeze({
  U: [0, 0, -1], D: [0, 0, 1], L: [0, 1, 0], F: [0, 1, 0], R: [0, 1, 0], B: [0, 1, 0],
});

/** Sum of the face normals of a slot's face letters: a piece at the corner of a 3-layer cube sits at `UFR` -> (1, 1, 1). */
export function coordinatesOfFaces(faces: string): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  for (const f of faces) {
    const n = FACE_NORMALS[f]!;
    sum[0] += n[0]; sum[1] += n[1]; sum[2] += n[2];
  }
  return sum;
}

/** Whether `coordinate` lies on one of `layers` (layer coordinates along a turn axis). */
export const inLayers = (coordinate: number, layers: readonly number[]): boolean => layers.some(l => Math.abs(coordinate - l) < 1e-3);

/** A turn's rotation: right-handed `sign` times one base turn of `2π / order` about the unit axis. */
export const turnAngle = (sign: number, order: number): number => sign * ((2 * Math.PI) / order);

// ---- orientation resolvers (callbacks for `deriveOrbitStep`) ----

/**
 * Twist of a piece whose stickers are its slot's face letters: the sticker at index i of the source slot lands at index
 * `i - shift` of the destination slot, and `shift` (mod `width`) must be the same for every sticker.
 */
export function stickerShift(srcFaces: string, dstFaces: string, width: number, axis: Vec3, angle: number, label: string): number {
  let shift = -1;
  for (let i = 0; i < width; i++) {
    const n = rotateVec(FACE_NORMALS[srcFaces[i]!]!, axis, angle);
    const j = [...dstFaces].findIndex(f => near(FACE_NORMALS[f]!, n));
    if (j < 0) throw new Error(`${label}: a sticker of ${srcFaces} left its slot ${dstFaces}`);
    const s = (i - j + width) % width;
    if (shift >= 0 && s !== shift) throw new Error(`${label}: ${srcFaces} twisted inconsistently`);
    shift = s;
  }
  return shift;
}

/**
 * Quarter-turn count k in 0..3 such that the destination frame, rotated by `-k` quarter turns about its normal, equals the
 * source tangent carried by the turn. Used by centre-like pieces (one sticker, or a frame of their own).
 */
export function frameQuarterDelta(srcTangent: Vec3, dstNormal: Vec3, dstTangent: Vec3, axis: Vec3, angle: number, label: string): number {
  const carried = rotateVec(srcTangent, axis, angle);
  for (let k = 0; k < 4; k++) if (near(rotateVec(dstTangent, dstNormal, (-Math.PI / 2) * k), carried)) return k;
  throw new Error(`${label}: lost the frame of a piece`);
}

// ---- orbit steps ----

/** One base turn of one family on one orbit. */
export type OrbitStep = {
  /** `fromSlot[dst]` is the slot a piece comes from when one base turn lands it in `dst` */
  readonly fromSlot: readonly number[];
  /** orientation added to the piece that lands in `dst` */
  readonly deltaOri: readonly number[];
  /** whether the piece in a slot is carried by this turn */
  readonly moves: readonly boolean[];
};

export type OrbitStepModel = {
  /** for error messages, e.g. `3x3x2 rotation U` */
  readonly label: string;
  readonly count: number;
  /** position of the content of a slot; a turn maps slot positions onto slot positions */
  readonly position: (slot: number) => Vec3;
  /** whether the turn carries the content of `slot` (default: every slot) */
  readonly carries?: (slot: number) => boolean;
  /** orientation delta of the piece carried from `src` to `dst` (default: 0) */
  readonly orientation?: (src: number, dst: number) => number;
};

/** Derives the exact slot permutation and orientation deltas of one base turn about `axis` from rigid rotation. */
export function deriveOrbitStep(model: OrbitStepModel, axis: Vec3, angle: number): OrbitStep {
  const {count, position, carries, orientation, label} = model;
  const fromSlot = identityPermutation(count);
  const deltaOri = new Array<number>(count).fill(0);
  const moves = new Array<boolean>(count).fill(false);
  for (let src = 0; src < count; src++) {
    if (carries && !carries(src)) continue;
    moves[src] = true;
    const rotated = rotateVec(position(src), axis, angle);
    let dst = -1;
    for (let d = 0; d < count; d++) if (near(rotated, position(d))) { dst = d; break; }
    if (dst < 0) throw new Error(`${label} mapped slot ${src} off its slots`);
    fromSlot[dst] = src;
    if (orientation) deltaOri[dst] = orientation(src, dst);
  }
  return {fromSlot, deltaOri, moves};
}

/** Applies one base turn to every orbit of `widths` (orientation modulus per orbit); an empty slot (piece -1) stays orientation 0. */
export function applyOrbitSteps(state: PuzzleState, steps: Readonly<Record<string, OrbitStep>>, widths: Readonly<Record<string, number>>): PuzzleState {
  const next: Record<string, OrbitState> = {};
  for (const orbit of Object.keys(widths)) {
    const prev = state[orbit]!;
    const step = steps[orbit]!;
    const width = widths[orbit]!;
    const count = step.fromSlot.length;
    const pieces = new Array<number>(count);
    const orientation = new Array<number>(count);
    for (let dst = 0; dst < count; dst++) {
      const src = step.fromSlot[dst]!;
      const piece = prev.pieces[src]!;
      pieces[dst] = piece;
      orientation[dst] = piece < 0 ? 0 : (prev.orientation[src]! + step.deltaOri[dst]!) % width;
    }
    next[orbit] = {pieces, orientation};
  }
  return next;
}

/** Number of base turns a move amounts to, reduced modulo the family order (a reversed move counts backwards). */
export const turnCount = (move: {readonly amount: number; readonly reversed: boolean}, order: number): number =>
  (((move.reversed ? -move.amount : move.amount) % order) + order) % order;

/** Applies `turns` base turns of `step` (a function advancing a state by one base turn). */
export function repeatStep(state: PuzzleState, turns: number, advance: (state: PuzzleState) => PuzzleState): PuzzleState {
  let cur = state;
  for (let i = 0; i < turns; i++) cur = advance(cur);
  return cur;
}
