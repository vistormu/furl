// Exact Super 3×3×3 (WitEden crazy 0:0 with a circular cut on U and D): 42 pieces, bandaged U/D turns.
//
// A circle of radius 1 is cut into the U face and the D face of a 3×3×3. It splits the four edges and four corners of
// each of those faces into an outer piece and an inner piece (a petal or a wedge). The circles are 0-type: when U or D
// turns, only the outer ring turns and the inner circle (with its centre) stays put. U and D can only turn while the
// circle is formed, that is while every outer corner of the face sits with its circle-cut sticker on that face and every
// outer edge of the face is a split edge with its circle-cut sticker on that face.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, hexColor, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import type {OrbitState} from './puzzle3x3.ts';
import {
  registerPuzzle, type LegalMove, type MoveCheck, type Primitive, type PuzzleAnalysis, type PuzzleCycle, type PuzzleDefinition,
  type PuzzlePieceEffect, type PuzzleRenderer, type PuzzleRendererOptions, type PuzzleState, type StickerMeta,
} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {simplifyWithSpec} from './simplify-generic.ts';

export type SuperOrbit = 'CORNERS' | 'INNER_CORNERS' | 'EDGES' | 'INNER_EDGES' | 'CENTERS';
export const SUPER_ORBITS: readonly SuperOrbit[] = ['CORNERS', 'INNER_CORNERS', 'EDGES', 'INNER_EDGES', 'CENTERS'];

type Vec3 = readonly [number, number, number];
const NORMAL: Readonly<Record<string, Vec3>> = {
  U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1],
};
const CENTER_UP: Readonly<Record<string, Vec3>> = {U: [0, 0, -1], D: [0, 0, 1], L: [0, 1, 0], F: [0, 1, 0], R: [0, 1, 0], B: [0, 1, 0]};

const CORNER_SLOTS = ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'];
const EDGE_SLOTS = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
const CENTER_SLOTS = ['U', 'L', 'F', 'R', 'B', 'D'];

/** Face letters of every slot of an orbit; a move's `family` indexes the puzzle's families, a slot index indexes these. */
export const SUPER_SLOTS: Readonly<Record<SuperOrbit, readonly string[]>> = {
  CORNERS: CORNER_SLOTS,
  INNER_CORNERS: CORNER_SLOTS,
  EDGES: EDGE_SLOTS,
  INNER_EDGES: EDGE_SLOTS,
  CENTERS: CENTER_SLOTS,
};
/** Orientation modulus per orbit. */
export const SUPER_WIDTH: Readonly<Record<SuperOrbit, number>> = {CORNERS: 3, INNER_CORNERS: 3, EDGES: 2, INNER_EDGES: 2, CENTERS: 4};
/** Number of physical pieces per orbit (inner edges: 8 petals across 12 slots). */
export const SUPER_PIECE_COUNT: Readonly<Record<SuperOrbit, number>> = {CORNERS: 8, INNER_CORNERS: 8, EDGES: 12, INNER_EDGES: 8, CENTERS: 6};
const KIND: Readonly<Record<SuperOrbit, string>> = {CORNERS: 'corner', INNER_CORNERS: 'corner', EDGES: 'edge', INNER_EDGES: 'edge', CENTERS: 'center'};
export const isInnerOrbit = (orbit: string): boolean => orbit === 'INNER_CORNERS' || orbit === 'INNER_EDGES';
/** Edges 0..7 (UF..DL) are split by the circles; 8..11 (FR, FL, BR, BL) are plain. */
export const SPLIT_EDGE_COUNT = 8;

const coordsOf = (faces: string): Vec3 => {
  const sum: [number, number, number] = [0, 0, 0];
  for (const f of faces) {
    const n = NORMAL[f]!;
    sum[0] += n[0]; sum[1] += n[1]; sum[2] += n[2];
  }
  return sum;
};

/** Slot geometry by orbit and slot index (inner orbits share the slots of their outer orbits). */
export const slotInfo = (orbit: SuperOrbit, slot: number): GenericPieceInfo => SLOT_INFOS[orbit][slot]!;
const SLOT_INFOS: Readonly<Record<SuperOrbit, readonly GenericPieceInfo[]>> = Object.fromEntries(
  SUPER_ORBITS.map(orbit => [orbit, SUPER_SLOTS[orbit].map((faces, index): GenericPieceInfo => ({
    id: `${orbit}:${index}`, orbit, kind: KIND[orbit], index, faces, coordinates: Object.freeze(coordsOf(faces)) as Vec3,
  }))]),
) as Record<SuperOrbit, GenericPieceInfo[]>;

/** The 42 physical pieces: 8 corners, 8 inner corners, 12 edges, 8 inner edges, 6 centres. */
export const PIECES_SUPER: readonly GenericPieceInfo[] = Object.freeze(
  SUPER_ORBITS.flatMap(orbit => SLOT_INFOS[orbit].slice(0, SUPER_PIECE_COUNT[orbit])),
);
export const PIECE_BY_ID_SUPER: ReadonlyMap<string, GenericPieceInfo> = new Map(PIECES_SUPER.map(p => [p.id, p]));

const identity = (n: number) => Array.from({length: n}, (_, i) => i);
const solvedOrbit = (orbit: SuperOrbit): OrbitState => {
  const slots = SUPER_SLOTS[orbit].length;
  const pieces = identity(slots).map(i => (i < SUPER_PIECE_COUNT[orbit] ? i : -1));
  return Object.freeze({pieces: Object.freeze(pieces) as number[], orientation: Object.freeze(Array<number>(slots).fill(0)) as number[]});
};
export const SOLVED_SUPER: PuzzleState = Object.freeze(Object.fromEntries(SUPER_ORBITS.map(o => [o, solvedOrbit(o)])));

// ---- families ----

export type SuperFamilySpec = {
  readonly name: string;
  readonly id: string;
  readonly description: string;
  /** commutation axis: 0 = X, 1 = Y, 2 = Z */
  readonly axisIndex: 0 | 1 | 2;
  readonly axisVec: Vec3;
  /** signed axis direction used for view-relative conjugation */
  readonly orientVec: Vec3;
  readonly group: 'face-y' | 'wide-y' | 'slice-y' | 'face-side' | 'slice' | 'rot-y' | 'rot-side';
  readonly layers: readonly number[];
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one base turn */
  readonly sign: 1 | -1;
  /** 4 for 90° base turns, 2 for 180° base turns */
  readonly order: 2 | 4;
  /** +1 (U/Uw) or -1 (D/Dw): the circle on that face does not turn with the outer ring (0-type) and needs the circle formed */
  readonly circle?: 1 | -1;
};

const Y: Vec3 = [0, 1, 0], X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];
export const SUPER_FAMILIES: readonly SuperFamilySpec[] = Object.freeze([
  {name: 'U', id: 'U', description: 'top face, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'face-y', layers: [1], sign: -1, order: 4, circle: 1},
  {name: 'D', id: 'D', description: 'bottom face, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'face-y', layers: [-1], sign: 1, order: 4, circle: -1},
  {name: 'R', id: 'R', description: 'right face, 90°', axisIndex: 0, axisVec: X, orientVec: [1, 0, 0], group: 'face-side', layers: [1], sign: -1, order: 4},
  {name: 'L', id: 'L', description: 'left face, 90°', axisIndex: 0, axisVec: X, orientVec: [-1, 0, 0], group: 'face-side', layers: [-1], sign: 1, order: 4},
  {name: 'F', id: 'F', description: 'front face, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'face-side', layers: [1], sign: -1, order: 4},
  {name: 'B', id: 'B', description: 'back face, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, -1], group: 'face-side', layers: [-1], sign: 1, order: 4},
  {name: 'E', id: 'E', description: 'equator slice, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'slice-y', layers: [0], sign: 1, order: 4},
  {name: 'Uw', id: 'Uw', description: 'top 2 layers, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'wide-y', layers: [0, 1], sign: -1, order: 4, circle: 1},
  {name: 'Dw', id: 'Dw', description: 'bottom 2 layers, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'wide-y', layers: [-1, 0], sign: 1, order: 4, circle: -1},
  {name: 'M', id: 'M2', description: 'middle slice, 180°', axisIndex: 0, axisVec: X, orientVec: [-1, 0, 0], group: 'slice', layers: [0], sign: 1, order: 2},
  {name: 'S', id: 'S2', description: 'standing slice, 180°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'slice', layers: [0], sign: -1, order: 2},
  {name: 'x', id: 'x2', description: 'whole puzzle, X 180°', axisIndex: 0, axisVec: X, orientVec: [1, 0, 0], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 2},
  {name: 'y', id: 'y', description: 'whole puzzle, Y 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'rot-y', layers: [-1, 0, 1], sign: -1, order: 4},
  {name: 'z', id: 'z2', description: 'whole puzzle, Z 180°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 2},
]);
export const SUPER_FAMILY_INDEX: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(SUPER_FAMILIES.map((f, i) => [f.id, i])));

// ---- exact permutation tables derived from 3D rigid rotations ----

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Rodrigues rotation of `v` about unit `axis` by `angle` radians. */
function rotateVec(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle), k = dot(axis, v) * (1 - c), cr = cross(axis, v);
  return [v[0] * c + cr[0] * s + axis[0] * k, v[1] * c + cr[1] * s + axis[1] * k, v[2] * c + cr[2] * s + axis[2] * k];
}
const near = (a: Vec3, b: Vec3) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3;

type OrbitStep = {
  /** `fromSlot[dst]` is the slot a piece comes from when one base turn lands it in `dst` */
  readonly fromSlot: readonly number[];
  readonly deltaOri: readonly number[];
  /** whether the piece in a slot is carried by this family's turn */
  readonly moves: readonly boolean[];
};
type FamilyStep = Readonly<Record<SuperOrbit, OrbitStep>>;

/** Whether the turn of `spec` carries the content of a slot: it lies in a turned layer and is not the fixed (0-type) circle. */
function carries(spec: SuperFamilySpec, orbit: SuperOrbit, info: GenericPieceInfo): boolean {
  const coord = dot(info.coordinates as Vec3, spec.axisVec);
  if (!spec.layers.some(l => Math.abs(coord - l) < 1e-3)) return false;
  const circleContent = isInnerOrbit(orbit) || (orbit === 'CENTERS' && (info.faces === 'U' || info.faces === 'D'));
  return !(spec.circle !== undefined && circleContent && Math.abs(coord - spec.circle) < 1e-3);
}

function buildFamilyStep(spec: SuperFamilySpec): FamilyStep {
  const angle = spec.sign * ((2 * Math.PI) / spec.order);
  const result = {} as Record<SuperOrbit, OrbitStep>;
  for (const orbit of SUPER_ORBITS) {
    const count = SUPER_SLOTS[orbit].length;
    const width = SUPER_WIDTH[orbit];
    const fromSlot = identity(count);
    const deltaOri = new Array<number>(count).fill(0);
    const moves = new Array<boolean>(count).fill(false);
    for (let src = 0; src < count; src++) {
      const srcInfo = slotInfo(orbit, src);
      if (!carries(spec, orbit, srcInfo)) continue;
      moves[src] = true;
      const rotated = rotateVec(srcInfo.coordinates as Vec3, spec.axisVec, angle);
      const dst = SLOT_INFOS[orbit].findIndex(i => near(rotated, i.coordinates as Vec3));
      if (dst < 0) throw new Error(`super 3x3x3 rotation ${spec.name} mapped ${srcInfo.id} off-grid`);
      fromSlot[dst] = src;
      const dstInfo = slotInfo(orbit, dst);
      if (orbit === 'CENTERS') {
        const rotatedUp = rotateVec(CENTER_UP[srcInfo.faces]!, spec.axisVec, angle);
        const dstNormal = NORMAL[dstInfo.faces]!;
        const dstUp = CENTER_UP[dstInfo.faces]!;
        let delta = -1;
        for (let k = 0; k < 4 && delta < 0; k++) if (near(rotateVec(dstUp, dstNormal, (-Math.PI / 2) * k), rotatedUp)) delta = k;
        if (delta < 0) throw new Error(`super 3x3x3 rotation ${spec.name} lost the up of ${srcInfo.id}`);
        deltaOri[dst] = delta;
      } else {
        // the sticker at index i of the source slot lands at index i - shift of the destination slot; the shift is the twist
        let shift = -1;
        for (let i = 0; i < width; i++) {
          const n = rotateVec(NORMAL[srcInfo.faces[i]!]!, spec.axisVec, angle);
          const j = [...dstInfo.faces].findIndex(f => near(NORMAL[f]!, n));
          if (j < 0) throw new Error(`super 3x3x3 rotation ${spec.name} sent a sticker of ${srcInfo.id} off its slot`);
          const s = (i - j + width) % width;
          if (shift >= 0 && s !== shift) throw new Error(`super 3x3x3 rotation ${spec.name} twisted ${srcInfo.id} inconsistently`);
          shift = s;
        }
        deltaOri[dst] = shift;
      }
    }
    result[orbit] = {fromSlot, deltaOri, moves};
  }
  return result;
}

export const FAMILY_STEPS: readonly FamilyStep[] = SUPER_FAMILIES.map(buildFamilyStep);

/** Slots whose content a family's turn carries (for animation): `[orbit][slot]`. */
export const turnedSlots = (family: number, orbit: SuperOrbit): readonly boolean[] => FAMILY_STEPS[family]![orbit].moves;

function applyStep(state: PuzzleState, step: FamilyStep): PuzzleState {
  const next: Record<string, OrbitState> = {};
  for (const orbit of SUPER_ORBITS) {
    const prev = state[orbit]!;
    const s = step[orbit];
    const width = SUPER_WIDTH[orbit];
    const count = s.fromSlot.length;
    const pieces = new Array<number>(count);
    const orientation = new Array<number>(count);
    for (let dst = 0; dst < count; dst++) {
      const src = s.fromSlot[dst]!;
      const piece = prev.pieces[src]!;
      pieces[dst] = piece;
      // an empty inner-edge slot has no orientation to carry
      orientation[dst] = piece < 0 ? 0 : (prev.orientation[src]! + s.deltaOri[dst]!) % width;
    }
    next[orbit] = {pieces, orientation};
  }
  return next;
}

// ---- state-dependent legality ----

const turnCount = (move: Move, order: number) => (((move.reversed ? -move.amount : move.amount) % order) + order) % order;

const RING_SLOTS: Readonly<Record<1 | -1, {corners: readonly number[]; edges: readonly number[]}>> = {
  1: {corners: CORNER_SLOTS.flatMap((f, i) => (f[0] === 'U' ? [i] : [])), edges: EDGE_SLOTS.flatMap((f, i) => (f[0] === 'U' ? [i] : []))},
  [-1]: {corners: CORNER_SLOTS.flatMap((f, i) => (f[0] === 'D' ? [i] : [])), edges: EDGE_SLOTS.flatMap((f, i) => (f[0] === 'D' ? [i] : []))},
};

/** Why the circle of a face is not formed, or null when it is: the four corners and four edges of the face are aligned. */
export function circleFault(state: PuzzleState, face: 'U' | 'D'): string | null {
  const ring = RING_SLOTS[face === 'U' ? 1 : -1];
  for (const slot of ring.corners)
    if (state.CORNERS!.orientation[slot] !== 0) return `the corner in ${CORNER_SLOTS[slot]} is twisted`;
  for (const slot of ring.edges) {
    if (state.EDGES!.pieces[slot]! >= SPLIT_EDGE_COUNT) return `the edge in ${EDGE_SLOTS[slot]} is a plain edge`;
    if (state.EDGES!.orientation[slot] !== 0) return `the edge in ${EDGE_SLOTS[slot]} is flipped`;
  }
  return null;
}

/** Checks one turn against a state. U/D/Uw/Dw need the circle of their face formed; everything else always turns. */
export function checkMoveSuper(state: PuzzleState, move: Move): MoveCheck {
  const spec = SUPER_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported super 3×3×3 family ${move.family}`);
  if (spec.circle === undefined || turnCount(move, spec.order) === 0) return {ok: true};
  const face = spec.circle === 1 ? 'U' : 'D';
  const fault = circleFault(state, face);
  return fault === null ? {ok: true} : {ok: false, reason: `${face === 'U' ? 'top' : 'bottom'} circle is not aligned: ${fault}`};
}

export class IllegalSuperMoveError extends RangeError {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
    this.name = 'IllegalSuperMoveError';
  }
}

function applyOne(state: PuzzleState, move: Move): PuzzleState {
  const spec = SUPER_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported super 3×3×3 family ${move.family}`);
  const step = FAMILY_STEPS[move.family]!;
  const turns = turnCount(move, spec.order);
  let cur = state;
  for (let i = 0; i < turns; i++) cur = applyStep(cur, step);
  return cur;
}

/** Applies one turn; throws `IllegalSuperMoveError` when the turn is blocked in `state`. */
export function applyMoveSuper(state: PuzzleState, move: Move): PuzzleState {
  const check = checkMoveSuper(state, move);
  if (!check.ok) throw new IllegalSuperMoveError(0, move, check.reason);
  return applyOne(state, move);
}

/** Applies turns in order; throws `IllegalSuperMoveError` (with the step index) at the first blocked turn. */
export function applyMovesSuper(state: PuzzleState, moves: readonly Move[]): PuzzleState {
  let cur = state;
  moves.forEach((move, index) => {
    const check = checkMoveSuper(cur, move);
    if (!check.ok) throw new IllegalSuperMoveError(index, move, check.reason);
    cur = applyOne(cur, move);
  });
  return cur;
}

export const statesEqualSuper = (a: PuzzleState, b: PuzzleState): boolean =>
  SUPER_ORBITS.every(o => a[o]!.pieces.every((p, i) => p === b[o]!.pieces[i]) && a[o]!.orientation.every((t, i) => t === b[o]!.orientation[i]));

/** First blocked turn of a sequence from `start`, or null when all of it can be turned. */
function firstBlocked(moves: readonly Move[], start: PuzzleState): {index: number; reason: string} | null {
  let cur = start;
  for (let index = 0; index < moves.length; index++) {
    const check = checkMoveSuper(cur, moves[index]!);
    if (!check.ok) return {index, reason: check.reason};
    cur = applyOne(cur, moves[index]!);
  }
  return null;
}

// ---- analysis ----

const ANALYZED: readonly OrbitDescriptor[] = [
  {name: 'CORNERS', kind: 'corner', count: 8, orientationWidth: 3, changes: ['none', 'twist-cw', 'twist-ccw']},
  {name: 'INNER_CORNERS', kind: 'corner', count: 8, orientationWidth: 3, changes: ['none', 'twist-cw', 'twist-ccw']},
  {name: 'EDGES', kind: 'edge', count: 12, orientationWidth: 2, changes: ['none', 'flip']},
  {name: 'CENTERS', kind: 'center', count: 6, orientationWidth: 4, changes: ['none', 'quarter-cw', 'half', 'quarter-ccw']},
];

/** The 8 inner-edge petals only (never the empty slots); cycles are closed loops among the home slots 0..7. */
function analyzeInnerEdges(data: OrbitState): {cycles: PuzzleCycle[]; affected: PuzzlePieceEffect[]; changes: PuzzlePieceEffect[]} {
  const count = SUPER_PIECE_COUNT.INNER_EDGES;
  const pieceToSlot = new Array<number>(count).fill(-1);
  data.pieces.forEach((piece, slot) => { if (piece >= 0) pieceToSlot[piece] = slot; });
  const cycles: PuzzleCycle[] = [];
  const seen = new Array<boolean>(count).fill(false);
  for (let start = 0; start < count; start++) {
    if (seen[start] || pieceToSlot[start] === start) continue;
    const cycle: number[] = [];
    let cur = start;
    while (cur < count && !seen[cur]) { seen[cur] = true; cycle.push(cur); cur = pieceToSlot[cur]!; }
    if (cur === start && cycle.length >= 2) cycles.push({orbit: 'INNER_EDGES', cycle});
  }
  const affected: PuzzlePieceEffect[] = [];
  const changes: PuzzlePieceEffect[] = [];
  for (let index = 0; index < count; index++) {
    const slot = pieceToSlot[index]!;
    const orientation = data.orientation[slot]!;
    if (slot === index && orientation === 0) continue;
    const effect: PuzzlePieceEffect = {
      id: `INNER_EDGES:${index}`, orbit: 'INNER_EDGES', kind: 'edge', index, slot, moved: slot !== index, orientation, change: orientation === 0 ? 'none' : 'flip',
    };
    affected.push(effect);
    if (orientation !== 0) changes.push(effect);
  }
  return {cycles, affected, changes};
}

export function analyzeEffectSuper(state: PuzzleState): PuzzleAnalysis {
  const base = analyzeOrbits(state, ANALYZED);
  const inner = analyzeInnerEdges(state.INNER_EDGES!);
  const affected = [...base.affected, ...inner.affected];
  return {
    identity: affected.length === 0,
    cycles: [...base.cycles, ...inner.cycles],
    affected,
    orientationChanges: [...base.orientationChanges, ...inner.changes],
  };
}

// ---- simplification ----

const SIMPLIFY_SPEC = {
  order: (family: number) => SUPER_FAMILIES[family]?.order ?? 4,
  axis: (family: number) => SUPER_FAMILIES[family]?.axisIndex ?? -1,
};
// adjacent turns of the same family only: merging or cancelling them never changes what the later turns see
const MERGE_ONLY_SPEC = {order: SIMPLIFY_SPEC.order, axis: () => -1};

/**
 * Same final state and, step by step, the same legality as the input played from solved. Turns on one axis commute and
 * U/D legality only depends on the rings (which no turn about the same axis can change), so the commuting reduction is
 * tried first; if its result is not provably equivalent from solved, only adjacent same-family turns are merged.
 * A sequence that is not playable from solved is returned unchanged.
 */
export function simplifySuper(moves: readonly Move[]): Move[] {
  const solved = SOLVED_SUPER;
  if (firstBlocked(moves, solved)) return moves.slice();
  const target = applyAll(solved, moves);
  for (const spec of [SIMPLIFY_SPEC, MERGE_ONLY_SPEC]) {
    const candidate = simplifyWithSpec(moves, spec);
    if (!firstBlocked(candidate, solved) && statesEqualSuper(applyAll(solved, candidate), target)) return candidate;
  }
  return moves.slice();
}
const applyAll = (state: PuzzleState, moves: readonly Move[]) => moves.reduce(applyOne, state);

// ---- view-relative move conjugation (dihedral symmetries: Y rotations and the X 180° flip) ----

type Frame = {readonly right: Vec3; readonly up: Vec3; readonly front: Vec3};
const IDENTITY: Frame = {right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1]};
const Y_90: Frame = {right: [0, 0, -1], up: [0, 1, 0], front: [1, 0, 0]};
const Y_180: Frame = {right: [-1, 0, 0], up: [0, 1, 0], front: [0, 0, -1]};
const Y_270: Frame = {right: [0, 0, 1], up: [0, 1, 0], front: [-1, 0, 0]};
const X_180: Frame = {right: [1, 0, 0], up: [0, -1, 0], front: [0, 0, -1]};

const SUPER_FRAMES: Readonly<Record<string, Frame>> = {
  'iso-ufr': IDENTITY, front: IDENTITY, 'iso-dfr': IDENTITY, top: IDENTITY,
  'iso-ubr': Y_90, right: Y_90, 'iso-dbr': Y_90,
  'iso-ubl': Y_180, back: Y_180, 'iso-dbl': Y_180,
  'iso-ufl': Y_270, left: Y_270, 'iso-dfl': Y_270,
  bottom: X_180,
};
const toWorld = (f: Frame, v: Vec3): Vec3 => [
  v[0] * f.right[0] + v[1] * f.up[0] + v[2] * f.front[0],
  v[0] * f.right[1] + v[1] * f.up[1] + v[2] * f.front[1],
  v[0] * f.right[2] + v[1] * f.up[2] + v[2] * f.front[2],
];
const toView = (f: Frame, v: Vec3): Vec3 => [dot(v, f.right), dot(v, f.up), dot(v, f.front)];

function conjugate(move: Move, carry: (v: Vec3) => Vec3): Move {
  const spec = SUPER_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported super 3×3×3 family ${move.family}`);
  const axis = carry(spec.orientVec);
  for (const sign of [1, -1]) {
    for (let family = 0; family < SUPER_FAMILIES.length; family++) {
      const candidate = SUPER_FAMILIES[family]!;
      if (candidate.group !== spec.group || dot(axis, candidate.orientVec) !== sign) continue;
      const reversed = candidate.order === 2 ? move.reversed : sign > 0 ? move.reversed : !move.reversed;
      return {family, amount: move.amount, reversed};
    }
  }
  return move;
}
const frameOf = (viewId: string) => SUPER_FRAMES[viewId] ?? IDENTITY;
export const mapSuperMove = (viewId: string, move: Move): Move => conjugate(move, v => toWorld(frameOf(viewId), v));
export const unmapSuperMove = (viewId: string, move: Move): Move => conjugate(move, v => toView(frameOf(viewId), v));

// ---- stickers ----

/** Outer pieces carry a sticker on every face; an inner piece (petal or wedge) only on its circle face. */
export const stickerFaces = (info: GenericPieceInfo): string => (isInnerOrbit(info.orbit) ? info.faces[0]! : info.faces);

export function describeStickerSuper(id: string): StickerMeta | null {
  const at = id.lastIndexOf('/');
  if (at < 0) return null;
  const pieceId = id.slice(0, at);
  const face = id.slice(at + 1);
  const info = PIECE_BY_ID_SUPER.get(pieceId);
  if (!info || face.length !== 1 || !stickerFaces(info).includes(face)) return null;
  const inner = isInnerOrbit(info.orbit) ? 'inner ' : '';
  return {id, pieceId, face, colorHex: hexColor(CUBOID_STICKER_COLORS[face] ?? 0xcccccc), ariaLabel: `${face} sticker of ${inner}${info.faces}`};
}

// ---- PuzzleDefinition ----

const SUPER_LEGAL_MOVES: readonly LegalMove[] = Object.freeze(
  SUPER_FAMILIES.flatMap((spec, family): LegalMove[] =>
    spec.order === 4
      ? [
          {id: spec.id, description: spec.description, family, amount: 1, order: 4},
          {id: `${spec.id}2`, description: spec.description.replace('90°', '180°'), family, amount: 2, order: 4},
        ]
      : [{id: spec.id, description: spec.description, family, amount: 1, order: 2}],
  ),
);

const SUPER_DEFAULT_PRIMITIVES: readonly Primitive[] = Object.freeze(SUPER_FAMILIES.map(spec => ({symbol: spec.name, move: spec.id})));

let rendererFactory: ((options: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
export function registerSuperRenderer(factory: (options: PuzzleRendererOptions) => PuzzleRenderer): void {
  rendererFactory = factory;
}

export const SUPER_3X3X3: PuzzleDefinition = Object.freeze({
  id: 'super-3x3x3',
  name: 'super 3×3×3',
  defaultWorkspaceName: 'my super 3×3×3',
  defaultBackground: '#f3e8fa',
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: SUPER_LEGAL_MOVES,
  defaultPrimitives: SUPER_DEFAULT_PRIMITIVES,
  thumbnailSequence: "U R2 U' R2",
  heroSequence: "U R2 U' R2",
  solvedState: () => SOLVED_SUPER,
  applyMoves: applyMovesSuper,
  checkMove: checkMoveSuper,
  analyzeEffect: analyzeEffectSuper,
  simplifyMoves: simplifySuper,
  familyOrder: family => SUPER_FAMILIES[family]?.order ?? 4,
  describeSticker: describeStickerSuper,
  mapMoveForView: mapSuperMove,
  unmapMoveForView: unmapSuperMove,
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for super-3x3x3');
    return rendererFactory(options);
  },
  familyCount: SUPER_FAMILIES.length,
});

registerPuzzle(SUPER_3X3X3);
