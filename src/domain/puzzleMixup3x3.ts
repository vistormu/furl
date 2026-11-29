// Exact Mixup 3×3×3 (Oskar van Deventer / WitEden Mixup Cube): 26 pieces, 45° middle-slice turns, state-dependent bandaging.
//
// The three middle slices turn in 45° steps, so a ring of eight slots (four centres and four edges alternating) rotates
// around each slice axis and centres and edges swap places. Two orbits describe the whole puzzle:
//   CORNERS (8 pieces, orientation mod 3) behave exactly like 3×3×3 corners;
//   MIDDLES (18 pieces in 18 slots, orientation mod 4): slots 0..5 are the centre slots U L F R B D, slots 6..17 the edge
//   slots UF UR UB UL DF DR DB DL FR FL BR BL. Pieces 0..5 are the centres and 6..17 the edges, and any piece can sit in any slot.
// Every middle slot owns an orthonormal reference frame (normal, tangent, bitangent). A piece at rest in a slot has the frame of
// that slot turned by `orientation` clockwise quarter turns about the slot's normal, so every table below is derived from
// 3D rigid rotations; nothing is written by hand.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, hexColor, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import type {OrbitState} from './puzzle3x3.ts';
import {
  registerPuzzle, type LegalMove, type MoveCheck, type Primitive, type PuzzleAnalysis, type PuzzleDefinition, type PuzzleRenderer,
  type PuzzleRendererOptions, type PuzzleState, type StickerMeta,
} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {simplifyWithSpec} from './simplify-generic.ts';

export type MixupOrbit = 'CORNERS' | 'MIDDLES';
export const MIXUP_ORBITS: readonly MixupOrbit[] = ['CORNERS', 'MIDDLES'];
/** Orientation modulus per orbit: corners mod 3, every middle piece mod 4. */
export const MIXUP_WIDTH: Readonly<Record<MixupOrbit, number>> = {CORNERS: 3, MIDDLES: 4};
/** Pieces 0..5 of MIDDLES are the centres, 6..17 the edges. */
export const CENTER_COUNT = 6;

export type Vec3 = readonly [number, number, number];
const NORMAL: Readonly<Record<string, Vec3>> = {
  U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1],
};
const CENTER_TANGENT: Readonly<Record<string, Vec3>> = {U: [0, 0, -1], D: [0, 0, 1], L: [0, 1, 0], F: [0, 1, 0], R: [0, 1, 0], B: [0, 1, 0]};

export const CORNER_SLOTS: readonly string[] = ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'];
export const CENTER_SLOTS: readonly string[] = ['U', 'L', 'F', 'R', 'B', 'D'];
export const EDGE_SLOTS: readonly string[] = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
/** The 18 slots of MIDDLES: six centre slots, then twelve edge slots. */
export const MIDDLE_SLOTS: readonly string[] = [...CENTER_SLOTS, ...EDGE_SLOTS];
export const MIXUP_SLOTS: Readonly<Record<MixupOrbit, readonly string[]>> = {CORNERS: CORNER_SLOTS, MIDDLES: MIDDLE_SLOTS};

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const normalize = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
/** Rodrigues rotation of `v` about unit `axis` by `angle` radians. */
export function rotateVec(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle), k = dot(axis, v) * (1 - c), cr = cross(axis, v);
  return [v[0] * c + cr[0] * s + axis[0] * k, v[1] * c + cr[1] * s + axis[1] * k, v[2] * c + cr[2] * s + axis[2] * k];
}
const near = (a: Vec3, b: Vec3) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3;

const coordsOf = (faces: string): Vec3 => {
  const sum: [number, number, number] = [0, 0, 0];
  for (const f of faces) {
    const n = NORMAL[f]!;
    sum[0] += n[0]; sum[1] += n[1]; sum[2] += n[2];
  }
  return sum;
};

// ---- pieces and slot frames ----

export type SlotFrame = {readonly normal: Vec3; readonly tangent: Vec3; readonly bitangent: Vec3};

/**
 * The reference frame of every middle slot. A centre slot's normal is the outward face normal and its tangent the canonical
 * "up" of the centre marker. An edge slot's normal is the unit bisector of its two faces and its tangent the slice axis the
 * edge's ridge runs along (X for UF DF DB UB, Y for FR FL BR BL, Z for UR UL DR DL). Its sign is that of `n1 × n2` for the slot's
 * two faces (UF: +X, UR: -Z), which puts the first-face sticker on the bitangent side in every edge slot: an edge between edge
 * slots then has orientation 0 or 2 exactly as it is unflipped or flipped on the 3×3×3, so a plain U turn flips nothing.
 */
export const MIDDLE_FRAMES: readonly SlotFrame[] = Object.freeze(
  MIDDLE_SLOTS.map((faces): SlotFrame => {
    let normal: Vec3, tangent: Vec3;
    if (faces.length === 1) {
      normal = NORMAL[faces]!;
      tangent = CENTER_TANGENT[faces]!;
    } else {
      normal = normalize(coordsOf(faces));
      const ridge = cross(NORMAL[faces[0]!]!, NORMAL[faces[1]!]!);
      tangent = [ridge[0] + 0, ridge[1] + 0, ridge[2] + 0]; // + 0 turns -0 into 0
    }
    return Object.freeze({normal, tangent, bitangent: cross(normal, tangent)});
  }),
);

/** Where a ridge runs in the world for a piece with `orientation` clockwise quarter turns in a slot: the slot tangent turned about the slot normal. */
export function ridgeDirection(slot: number, orientation: number): Vec3 {
  const frame = MIDDLE_FRAMES[slot]!;
  return rotateVec(frame.tangent, frame.normal, (-Math.PI / 2) * orientation);
}

const KIND: Readonly<Record<MixupOrbit, string>> = {CORNERS: 'corner', MIDDLES: 'middle'};
const slotInfos = (orbit: MixupOrbit): GenericPieceInfo[] =>
  MIXUP_SLOTS[orbit].map((faces, index) => ({
    id: `${orbit}:${index}`, orbit, kind: orbit === 'CORNERS' ? 'corner' : faces.length === 1 ? 'center' : 'edge', index, faces,
    coordinates: Object.freeze(coordsOf(faces)) as Vec3,
  }));
const SLOT_INFOS: Readonly<Record<MixupOrbit, readonly GenericPieceInfo[]>> = {CORNERS: slotInfos('CORNERS'), MIDDLES: slotInfos('MIDDLES')};
export const mixupSlotInfo = (orbit: MixupOrbit, slot: number): GenericPieceInfo => SLOT_INFOS[orbit][slot]!;

/** The 26 physical pieces: 8 corners, 6 centres, 12 edges. A piece's id is `ORBIT:index` of the slot it fills when solved. */
export const PIECES_MIXUP: readonly GenericPieceInfo[] = Object.freeze([...SLOT_INFOS.CORNERS, ...SLOT_INFOS.MIDDLES]);
export const PIECE_BY_ID_MIXUP: ReadonlyMap<string, GenericPieceInfo> = new Map(PIECES_MIXUP.map(p => [p.id, p]));

const identity = (n: number) => Array.from({length: n}, (_, i) => i);
const solvedOrbit = (orbit: MixupOrbit): OrbitState => {
  const count = MIXUP_SLOTS[orbit].length;
  return Object.freeze({pieces: Object.freeze(identity(count)) as number[], orientation: Object.freeze(Array<number>(count).fill(0)) as number[]});
};
export const SOLVED_MIXUP: PuzzleState = Object.freeze(Object.fromEntries(MIXUP_ORBITS.map(o => [o, solvedOrbit(o)])));

// ---- families ----

export type MixupFamilySpec = {
  readonly name: string;
  readonly description: string;
  /** commutation axis: 0 = X, 1 = Y, 2 = Z */
  readonly axisIndex: 0 | 1 | 2;
  readonly axisVec: Vec3;
  /** signed axis direction used for view-relative conjugation (a turn follows its face: `m` follows L, `e` D, `s` F) */
  readonly orientVec: Vec3;
  readonly group: 'face' | 'wide' | 'slice' | 'rotation';
  /** integer layer coordinates along `axisVec` that the turn carries */
  readonly layers: readonly number[];
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one base turn */
  readonly sign: 1 | -1;
  /** 4 for 90° base turns, 8 for the 45° base turns of the middle slices */
  readonly order: 4 | 8;
};

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
const family = (
  name: string, description: string, axisIndex: 0 | 1 | 2, orient: Vec3, group: MixupFamilySpec['group'], layers: number[], sign: 1 | -1, order: 4 | 8 = 4,
): MixupFamilySpec => ({name, description, axisIndex, axisVec: [X, Y, Z][axisIndex]!, orientVec: orient, group, layers, sign, order});

export const MIXUP_FAMILIES: readonly MixupFamilySpec[] = Object.freeze([
  family('U', 'top face', 1, [0, 1, 0], 'face', [1], -1),
  family('R', 'right face', 0, [1, 0, 0], 'face', [1], -1),
  family('F', 'front face', 2, [0, 0, 1], 'face', [1], -1),
  family('D', 'bottom face', 1, [0, -1, 0], 'face', [-1], 1),
  family('L', 'left face', 0, [-1, 0, 0], 'face', [-1], 1),
  family('B', 'back face', 2, [0, 0, -1], 'face', [-1], 1),
  family('Uw', 'top 2 layers', 1, [0, 1, 0], 'wide', [0, 1], -1),
  family('Rw', 'right 2 layers', 0, [1, 0, 0], 'wide', [0, 1], -1),
  family('Fw', 'front 2 layers', 2, [0, 0, 1], 'wide', [0, 1], -1),
  family('Dw', 'bottom 2 layers', 1, [0, -1, 0], 'wide', [-1, 0], 1),
  family('Lw', 'left 2 layers', 0, [-1, 0, 0], 'wide', [-1, 0], 1),
  family('Bw', 'back 2 layers', 2, [0, 0, -1], 'wide', [-1, 0], 1),
  family('m', 'middle slice', 0, [-1, 0, 0], 'slice', [0], 1, 8),
  family('e', 'equator slice', 1, [0, -1, 0], 'slice', [0], 1, 8),
  family('s', 'standing slice', 2, [0, 0, 1], 'slice', [0], -1, 8),
  family('x', 'whole puzzle, X', 0, [1, 0, 0], 'rotation', [-1, 0, 1], -1),
  family('y', 'whole puzzle, Y', 1, [0, 1, 0], 'rotation', [-1, 0, 1], -1),
  family('z', 'whole puzzle, Z', 2, [0, 0, 1], 'rotation', [-1, 0, 1], -1),
]);
export const MIXUP_FAMILY_INDEX: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(MIXUP_FAMILIES.map((f, i) => [f.name, i])));

// ---- exact permutation tables derived from 3D rigid rotations ----

type OrbitStep = {
  /** `fromSlot[dst]` is the slot a piece comes from when one base turn lands it in `dst` */
  readonly fromSlot: readonly number[];
  readonly deltaOri: readonly number[];
  /** whether the piece in a slot is carried by this family's turn */
  readonly moves: readonly boolean[];
};
type FamilyStep = Readonly<Record<MixupOrbit, OrbitStep>>;

const slotPosition = (orbit: MixupOrbit, slot: number): Vec3 =>
  orbit === 'CORNERS' ? SLOT_INFOS.CORNERS[slot]!.coordinates : MIDDLE_FRAMES[slot]!.normal;

function buildFamilyStep(spec: MixupFamilySpec): FamilyStep {
  const angle = spec.sign * ((2 * Math.PI) / spec.order);
  const result = {} as Record<MixupOrbit, OrbitStep>;
  for (const orbit of MIXUP_ORBITS) {
    const count = MIXUP_SLOTS[orbit].length;
    const fromSlot = identity(count);
    const deltaOri = new Array<number>(count).fill(0);
    const moves = new Array<boolean>(count).fill(false);
    for (let src = 0; src < count; src++) {
      const srcInfo = SLOT_INFOS[orbit][src]!;
      const coord = dot(srcInfo.coordinates as Vec3, spec.axisVec);
      if (!spec.layers.some(l => Math.abs(coord - l) < 1e-3)) continue;
      moves[src] = true;
      const rotated = rotateVec(slotPosition(orbit, src), spec.axisVec, angle);
      let dst = -1;
      for (let d = 0; d < count; d++) if (near(rotated, slotPosition(orbit, d))) dst = d;
      if (dst < 0) throw new Error(`mixup 3x3x3 rotation ${spec.name} mapped ${srcInfo.id} off its slots`);
      fromSlot[dst] = src;
      if (orbit === 'MIDDLES') {
        const from = MIDDLE_FRAMES[src]!, to = MIDDLE_FRAMES[dst]!;
        const tangent = rotateVec(from.tangent, spec.axisVec, angle);
        let delta = -1;
        for (let k = 0; k < 4 && delta < 0; k++) if (near(rotateVec(to.tangent, to.normal, (-Math.PI / 2) * k), tangent)) delta = k;
        if (delta < 0) throw new Error(`mixup 3x3x3 rotation ${spec.name} took the frame of ${srcInfo.id} off its destination slot`);
        deltaOri[dst] = delta;
      } else {
        // the sticker at index i of the source slot lands at index i - shift of the destination slot; the shift is the twist
        const dstInfo = SLOT_INFOS.CORNERS[dst]!;
        let shift = -1;
        for (let i = 0; i < 3; i++) {
          const n = rotateVec(NORMAL[srcInfo.faces[i]!]!, spec.axisVec, angle);
          const j = [...dstInfo.faces].findIndex(f => near(NORMAL[f]!, n));
          if (j < 0) throw new Error(`mixup 3x3x3 rotation ${spec.name} sent a sticker of ${srcInfo.id} off its slot`);
          const s = (i - j + 3) % 3;
          if (shift >= 0 && s !== shift) throw new Error(`mixup 3x3x3 rotation ${spec.name} twisted ${srcInfo.id} inconsistently`);
          shift = s;
        }
        deltaOri[dst] = shift;
      }
    }
    result[orbit] = {fromSlot, deltaOri, moves};
  }
  return result;
}

export const FAMILY_STEPS: readonly FamilyStep[] = MIXUP_FAMILIES.map(buildFamilyStep);

/** Slots whose content a family's turn carries (for animation): `[orbit][slot]`. */
export const turnedSlots = (familyIndex: number, orbit: MixupOrbit): readonly boolean[] => FAMILY_STEPS[familyIndex]![orbit].moves;

function applyStep(state: PuzzleState, step: FamilyStep): PuzzleState {
  const next: Record<string, OrbitState> = {};
  for (const orbit of MIXUP_ORBITS) {
    const prev = state[orbit]!;
    const s = step[orbit];
    const width = MIXUP_WIDTH[orbit];
    const count = s.fromSlot.length;
    const pieces = new Array<number>(count);
    const orientation = new Array<number>(count);
    for (let dst = 0; dst < count; dst++) {
      const src = s.fromSlot[dst]!;
      pieces[dst] = prev.pieces[src]!;
      orientation[dst] = (prev.orientation[src]! + s.deltaOri[dst]!) % width;
    }
    next[orbit] = {pieces, orientation};
  }
  return next;
}

// ---- state-dependent legality ----

const turnCount = (move: Move, order: number) => (((move.reversed ? -move.amount : move.amount) % order) + order) % order;
const SLICE_NAMES: Readonly<Record<string, string>> = {m: 'middle', e: 'equator', s: 'standing'};

/** Centre slots of a slice: the four centre slots on its layer (M: U F D B, E: F R B L, S: U R D L). */
export const SLICE_CENTER_SLOTS: Readonly<Record<string, readonly number[]>> = Object.freeze(
  Object.fromEntries(
    MIXUP_FAMILIES.filter(f => f.group === 'slice').map(f => [
      f.name,
      CENTER_SLOTS.flatMap((_, slot) => (Math.abs(dot(SLOT_INFOS.MIDDLES[slot]!.coordinates as Vec3, f.axisVec)) < 1e-3 ? [slot] : [])),
    ]),
  ),
);

/**
 * Checks one turn against a state. Faces, wide turns, rotations and even multiples of a slice (M E S and their half turns) always turn.
 * An odd multiple of 45° turns only if none of the slice's four centre slots holds an edge whose ridge is perpendicular to the axis.
 */
export function checkMoveMixup(state: PuzzleState, move: Move): MoveCheck {
  const spec = MIXUP_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported mixup 3×3×3 family ${move.family}`);
  if (spec.order !== 8 || turnCount(move, 8) % 2 === 0) return {ok: true};
  const middles = state.MIDDLES!;
  for (const slot of SLICE_CENTER_SLOTS[spec.name]!) {
    const piece = middles.pieces[slot]!;
    if (piece < CENTER_COUNT) continue;
    if (Math.abs(dot(ridgeDirection(slot, middles.orientation[slot]!), spec.axisVec)) < 1e-3)
      return {ok: false, reason: `the ${EDGE_SLOTS[piece - CENTER_COUNT]} edge stands in the ${CENTER_SLOTS[slot]} centre across the ${SLICE_NAMES[spec.name]} slice`};
  }
  return {ok: true};
}

export class IllegalMixupMoveError extends RangeError {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
    this.name = 'IllegalMixupMoveError';
  }
}

function applyOne(state: PuzzleState, move: Move): PuzzleState {
  const spec = MIXUP_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported mixup 3×3×3 family ${move.family}`);
  const step = FAMILY_STEPS[move.family]!;
  const turns = turnCount(move, spec.order);
  let cur = state;
  for (let i = 0; i < turns; i++) cur = applyStep(cur, step);
  return cur;
}

/** Applies one turn; throws `IllegalMixupMoveError` when the turn is blocked in `state`. */
export function applyMoveMixup(state: PuzzleState, move: Move): PuzzleState {
  const check = checkMoveMixup(state, move);
  if (!check.ok) throw new IllegalMixupMoveError(0, move, check.reason);
  return applyOne(state, move);
}

/** Applies turns in order; throws `IllegalMixupMoveError` (with the step index) at the first blocked turn. */
export function applyMovesMixup(state: PuzzleState, moves: readonly Move[]): PuzzleState {
  let cur = state;
  moves.forEach((move, index) => {
    const check = checkMoveMixup(cur, move);
    if (!check.ok) throw new IllegalMixupMoveError(index, move, check.reason);
    cur = applyOne(cur, move);
  });
  return cur;
}

export const statesEqualMixup = (a: PuzzleState, b: PuzzleState): boolean =>
  MIXUP_ORBITS.every(o => a[o]!.pieces.every((p, i) => p === b[o]!.pieces[i]) && a[o]!.orientation.every((t, i) => t === b[o]!.orientation[i]));

/** First blocked turn of a sequence from `start`, or null when all of it can be turned. */
function firstBlocked(moves: readonly Move[], start: PuzzleState): {index: number; reason: string} | null {
  let cur = start;
  for (let index = 0; index < moves.length; index++) {
    const check = checkMoveMixup(cur, moves[index]!);
    if (!check.ok) return {index, reason: check.reason};
    cur = applyOne(cur, moves[index]!);
  }
  return null;
}

// ---- analysis ----

const ANALYZED: readonly OrbitDescriptor[] = [
  {name: 'CORNERS', kind: 'corner', count: 8, orientationWidth: 3, changes: ['none', 'twist-cw', 'twist-ccw']},
  {name: 'MIDDLES', kind: 'middle', count: 18, orientationWidth: 4, changes: ['none', 'quarter-cw', 'half', 'quarter-ccw']},
];

export function analyzeEffectMixup(state: PuzzleState): PuzzleAnalysis {
  const base = analyzeOrbits(state, ANALYZED);
  const kinded = <T extends {orbit: string; index: number; kind: string}>(e: T): T =>
    e.orbit === 'MIDDLES' ? {...e, kind: e.index < CENTER_COUNT ? 'center' : 'edge'} : e;
  return {...base, affected: base.affected.map(kinded), orientationChanges: base.orientationChanges.map(kinded)};
}

// ---- simplification ----

const SIMPLIFY_SPEC = {
  order: (f: number) => MIXUP_FAMILIES[f]?.order ?? 4,
  axis: (f: number) => MIXUP_FAMILIES[f]?.axisIndex ?? -1,
};
// adjacent turns of the same family only: merging or cancelling them never changes what the later turns see
const MERGE_ONLY_SPEC = {order: SIMPLIFY_SPEC.order, axis: () => -1};
const applyAll = (state: PuzzleState, moves: readonly Move[]) => moves.reduce(applyOne, state);

/**
 * Same final state and, step by step, the same legality as the input played from solved. Turns about one axis commute exactly
 * (they are rotations about that axis), so the commuting reduction is tried first; it is only accepted when the result is
 * playable from solved and lands on the same state. Otherwise only adjacent same-family turns are merged. A sequence that is not
 * playable from solved is returned unchanged.
 */
export function simplifyMixup(moves: readonly Move[]): Move[] {
  const solved = SOLVED_MIXUP;
  if (firstBlocked(moves, solved)) return moves.slice();
  const target = applyAll(solved, moves);
  for (const spec of [SIMPLIFY_SPEC, MERGE_ONLY_SPEC]) {
    const candidate = simplifyWithSpec(moves, spec);
    if (!firstBlocked(candidate, solved) && statesEqualMixup(applyAll(solved, candidate), target)) return candidate;
  }
  return moves.slice();
}

// ---- view-relative move conjugation (the full octahedral group, as on the 3×3×3) ----

type Frame = {readonly right: Vec3; readonly up: Vec3; readonly front: Vec3};
const IDENTITY: Frame = {right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1]};
const Y_90: Frame = {right: [0, 0, -1], up: [0, 1, 0], front: [1, 0, 0]};
const Y_180: Frame = {right: [-1, 0, 0], up: [0, 1, 0], front: [0, 0, -1]};
const Y_270: Frame = {right: [0, 0, 1], up: [0, 1, 0], front: [-1, 0, 0]};
const X_270: Frame = {right: [1, 0, 0], up: [0, 0, -1], front: [0, 1, 0]};
const X_90: Frame = {right: [1, 0, 0], up: [0, 0, 1], front: [0, -1, 0]};

const MIXUP_FRAMES: Readonly<Record<string, Frame>> = {
  'iso-ufr': IDENTITY, front: IDENTITY, 'iso-dfr': IDENTITY,
  'iso-ubr': Y_90, right: Y_90, 'iso-dbr': Y_90,
  'iso-ubl': Y_180, back: Y_180, 'iso-dbl': Y_180,
  'iso-ufl': Y_270, left: Y_270, 'iso-dfl': Y_270,
  top: X_270, bottom: X_90,
};
const toWorld = (f: Frame, v: Vec3): Vec3 => [
  v[0] * f.right[0] + v[1] * f.up[0] + v[2] * f.front[0],
  v[0] * f.right[1] + v[1] * f.up[1] + v[2] * f.front[1],
  v[0] * f.right[2] + v[1] * f.up[2] + v[2] * f.front[2],
];
const toView = (f: Frame, v: Vec3): Vec3 => [dot(v, f.right), dot(v, f.up), dot(v, f.front)];

function conjugate(move: Move, carry: (v: Vec3) => Vec3): Move {
  const spec = MIXUP_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported mixup 3×3×3 family ${move.family}`);
  const axis = carry(spec.orientVec);
  // a family of the same group turning the same way about the carried axis, else (slices and rotations) its inverse
  for (const sign of [1, -1]) {
    for (let candidate = 0; candidate < MIXUP_FAMILIES.length; candidate++) {
      const c = MIXUP_FAMILIES[candidate]!;
      if (c.group !== spec.group || dot(axis, c.orientVec) !== sign) continue;
      return {family: candidate, amount: move.amount, reversed: sign > 0 ? move.reversed : !move.reversed};
    }
  }
  return move;
}
const frameOf = (viewId: string) => MIXUP_FRAMES[viewId] ?? IDENTITY;
export const mapMixupMove = (viewId: string, move: Move): Move => conjugate(move, v => toWorld(frameOf(viewId), v));
export const unmapMixupMove = (viewId: string, move: Move): Move => conjugate(move, v => toView(frameOf(viewId), v));

// ---- stickers ----

export function describeStickerMixup(id: string): StickerMeta | null {
  const at = id.lastIndexOf('/');
  if (at < 0) return null;
  const pieceId = id.slice(0, at);
  const face = id.slice(at + 1);
  const info = PIECE_BY_ID_MIXUP.get(pieceId);
  if (!info || face.length !== 1 || !info.faces.includes(face)) return null;
  return {id, pieceId, face, colorHex: hexColor(CUBOID_STICKER_COLORS[face] ?? 0xcccccc), ariaLabel: `${face} sticker of the ${info.faces} ${info.kind}`};
}

// ---- PuzzleDefinition ----

/** Legal moves: order-4 families offer a quarter and a half turn; `m e s` offer 45° (`m`), 90° (`M`) and 180° (`M2`) of the order-8 family. */
const MIXUP_LEGAL_MOVES: readonly LegalMove[] = Object.freeze(
  MIXUP_FAMILIES.flatMap((spec, index): LegalMove[] => {
    if (spec.order === 4)
      return [
        {id: spec.name, description: `${spec.description}, 90°`, family: index, amount: 1, order: 4},
        {id: `${spec.name}2`, description: `${spec.description}, 180°`, family: index, amount: 2, order: 4},
      ];
    const big = spec.name.toUpperCase();
    return [
      {id: spec.name, description: `${spec.description}, 45°`, family: index, amount: 1, order: 8},
      {id: big, description: `${spec.description}, 90°`, family: index, amount: 2, order: 8},
      {id: `${big}2`, description: `${spec.description}, 180°`, family: index, amount: 4, order: 8},
    ];
  }),
);

const MIXUP_DEFAULT_PRIMITIVES: readonly Primitive[] = Object.freeze(
  ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'M', 'E', 'S', 'm', 'e', 's', 'x', 'y', 'z'].map(symbol => ({symbol, move: symbol})),
);

let rendererFactory: ((options: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
export function registerMixupRenderer(factory: (options: PuzzleRendererOptions) => PuzzleRenderer): void {
  rendererFactory = factory;
}

export const MIXUP_3X3X3: PuzzleDefinition = Object.freeze({
  id: 'mixup-3x3x3',
  name: 'mixup 3×3×3',
  defaultWorkspaceName: 'my mixup 3×3×3',
  defaultBackground: '#fdf1e6',
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: MIXUP_LEGAL_MOVES,
  defaultPrimitives: MIXUP_DEFAULT_PRIMITIVES,
  thumbnailSequence: "m U R' U' m'",
  heroSequence: "m' R U R' U' m'",
  solvedState: () => SOLVED_MIXUP,
  applyMoves: applyMovesMixup,
  checkMove: checkMoveMixup,
  analyzeEffect: analyzeEffectMixup,
  simplifyMoves: simplifyMixup,
  familyOrder: f => MIXUP_FAMILIES[f]?.order ?? 4,
  describeSticker: describeStickerMixup,
  extraAliases: (primitives, catalog) => {
    const extra: Record<string, number> = {};
    primitives.forEach(({symbol, move}, index) => {
      if (!/^[UDLRFB]w$/.test(symbol) || move !== symbol || catalog[symbol] !== index) return;
      const lower = symbol[0]!.toLowerCase();
      if (!primitives.some(p => p.symbol === lower)) extra[lower] = index;
    });
    return extra;
  },
  mapMoveForView: mapMixupMove,
  unmapMoveForView: unmapMixupMove,
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for mixup-3x3x3');
    return rendererFactory(options);
  },
  familyCount: MIXUP_FAMILIES.length,
});

registerPuzzle(MIXUP_3X3X3);
