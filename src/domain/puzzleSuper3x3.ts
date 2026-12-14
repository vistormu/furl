// Exact Super 3×3×3 (WitEden crazy 0:0 with a circular cut on U and D): 42 pieces, bandaged turns.
//
// A circle of radius 1 is cut into the U face and the D face of a 3×3×3. It splits the four edges and four corners of
// each of those faces into an outer piece and an inner piece (a petal or a wedge). The circles are 0-type: each circle
// centre is fixed to the core, so it never turns about its own axis, and the core turns with the middle slice.
//
// Every turn is a rotation of some layers about one axis. Turns about an axis whose ends hold no circle centre are plain
// 3×3×3 turns. On the circle axis (wherever M, S or rotations carried the circle centres), each end face splits into its
// outer ring (which turns with its layer) and its circle (which turns with the core, that is with the middle slice):
// U turns only the outer ring, E turns the middle slice together with both circles, Uw turns everything but the D ring.
// A turn that moves an end ring and that end's circle apart needs the circle formed: every outer corner of the face sits
// with its circle-cut sticker on that face and every outer edge of the face is a split edge with its circle-cut sticker
// on that face. A face whose centre is a plain centre turns as a whole layer, so after M the old B centre on U lets U turn
// while the circle centre on F blocks F.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, hexColor, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import type {OrbitState} from './puzzle3x3.ts';
import {
  applyOrbitSteps, coordinatesOfFaces, deriveOrbitStep, dot, FACE_NORMALS, FACE_UPS, frameQuarterDelta, identityPermutation, inLayers, repeatStep, stickerShift, turnAngle, turnCount,
  type OrbitStep, type Vec3,
} from './rigid.ts';
import {createLegalSimplifier} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper} from './symmetry.ts';
import {
  registerPuzzle, type LegalMove, type MoveCheck, type Primitive, type PuzzleAnalysis, type PuzzleCycle, type PuzzleDefinition,
  type PuzzlePieceEffect, type PuzzleRenderer, type PuzzleRendererOptions, type PuzzleState, type StickerMeta,
} from './puzzles.ts';
import type {Move} from './sequence-types.ts';

export type SuperOrbit = 'CORNERS' | 'INNER_CORNERS' | 'EDGES' | 'INNER_EDGES' | 'CENTERS';
export const SUPER_ORBITS: readonly SuperOrbit[] = ['CORNERS', 'INNER_CORNERS', 'EDGES', 'INNER_EDGES', 'CENTERS'];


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

/** Slot geometry by orbit and slot index (inner orbits share the slots of their outer orbits). */
export const slotInfo = (orbit: SuperOrbit, slot: number): GenericPieceInfo => SLOT_INFOS[orbit][slot]!;
const SLOT_INFOS: Readonly<Record<SuperOrbit, readonly GenericPieceInfo[]>> = Object.fromEntries(
  SUPER_ORBITS.map(orbit => [orbit, SUPER_SLOTS[orbit].map((faces, index): GenericPieceInfo => ({
    id: `${orbit}:${index}`, orbit, kind: KIND[orbit], index, faces, coordinates: Object.freeze(coordinatesOfFaces(faces)) as Vec3,
  }))]),
) as Record<SuperOrbit, GenericPieceInfo[]>;

/** The 42 physical pieces: 8 corners, 8 inner corners, 12 edges, 8 inner edges, 6 centres. */
export const PIECES_SUPER: readonly GenericPieceInfo[] = Object.freeze(
  SUPER_ORBITS.flatMap(orbit => SLOT_INFOS[orbit].slice(0, SUPER_PIECE_COUNT[orbit])),
);
export const PIECE_BY_ID_SUPER: ReadonlyMap<string, GenericPieceInfo> = new Map(PIECES_SUPER.map(p => [p.id, p]));

const identity = identityPermutation;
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
  readonly group: 'face-y' | 'wide-y' | 'slice-y' | 'face-side' | 'wide-side' | 'slice' | 'rot-y' | 'rot-side';
  readonly layers: readonly number[];
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one base turn */
  readonly sign: 1 | -1;
  /** 4 for 90° base turns, 2 for 180° base turns */
  readonly order: 2 | 4;
};

const Y: Vec3 = [0, 1, 0], X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];
export const SUPER_FAMILIES: readonly SuperFamilySpec[] = Object.freeze([
  {name: 'U', id: 'U', description: 'top face, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'face-y', layers: [1], sign: -1, order: 4},
  {name: 'D', id: 'D', description: 'bottom face, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'face-y', layers: [-1], sign: 1, order: 4},
  {name: 'R', id: 'R', description: 'right face, 90°', axisIndex: 0, axisVec: X, orientVec: [1, 0, 0], group: 'face-side', layers: [1], sign: -1, order: 4},
  {name: 'L', id: 'L', description: 'left face, 90°', axisIndex: 0, axisVec: X, orientVec: [-1, 0, 0], group: 'face-side', layers: [-1], sign: 1, order: 4},
  {name: 'F', id: 'F', description: 'front face, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'face-side', layers: [1], sign: -1, order: 4},
  {name: 'B', id: 'B', description: 'back face, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, -1], group: 'face-side', layers: [-1], sign: 1, order: 4},
  {name: 'E', id: 'E', description: 'equator slice, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'slice-y', layers: [0], sign: 1, order: 4},
  {name: 'Uw', id: 'Uw', description: 'top 2 layers, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'wide-y', layers: [0, 1], sign: -1, order: 4},
  {name: 'Dw', id: 'Dw', description: 'bottom 2 layers, 90°', axisIndex: 1, axisVec: Y, orientVec: [0, -1, 0], group: 'wide-y', layers: [-1, 0], sign: 1, order: 4},
  {name: 'Rw', id: 'Rw', description: 'right 2 layers, 90°', axisIndex: 0, axisVec: X, orientVec: [1, 0, 0], group: 'wide-side', layers: [0, 1], sign: -1, order: 4},
  {name: 'Lw', id: 'Lw', description: 'left 2 layers, 90°', axisIndex: 0, axisVec: X, orientVec: [-1, 0, 0], group: 'wide-side', layers: [-1, 0], sign: 1, order: 4},
  {name: 'Fw', id: 'Fw', description: 'front 2 layers, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'wide-side', layers: [0, 1], sign: -1, order: 4},
  {name: 'Bw', id: 'Bw', description: 'back 2 layers, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, -1], group: 'wide-side', layers: [-1, 0], sign: 1, order: 4},
  {name: 'M', id: 'M', description: 'middle slice, 90°', axisIndex: 0, axisVec: X, orientVec: [-1, 0, 0], group: 'slice', layers: [0], sign: 1, order: 4},
  {name: 'S', id: 'S', description: 'standing slice, 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'slice', layers: [0], sign: -1, order: 4},
  {name: 'x', id: 'x', description: 'whole puzzle, X 90°', axisIndex: 0, axisVec: X, orientVec: [1, 0, 0], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 4},
  {name: 'y', id: 'y', description: 'whole puzzle, Y 90°', axisIndex: 1, axisVec: Y, orientVec: [0, 1, 0], group: 'rot-y', layers: [-1, 0, 1], sign: -1, order: 4},
  {name: 'z', id: 'z', description: 'whole puzzle, Z 90°', axisIndex: 2, axisVec: Z, orientVec: [0, 0, 1], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 4},
]);
export const SUPER_FAMILY_INDEX: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(SUPER_FAMILIES.map((f, i) => [f.id, i])));

// ---- exact permutation tables derived from 3D rigid rotations ----

type FamilyStep = Readonly<Record<SuperOrbit, OrbitStep>>;

/** Axis index (0 = X, 1 = Y, 2 = Z) of the centre slots that hold the two circle centres. */
export type CircleAxis = 0 | 1 | 2;
const AXIS_OF_FACE: Readonly<Record<string, CircleAxis>> = {R: 0, L: 0, U: 1, D: 1, F: 2, B: 2};
const AXES = [X, Y, Z] as const;
/** Centre piece 0 is the U circle centre (piece 5, the D one, always sits opposite it). */
export const circleAxis = (state: PuzzleState): CircleAxis => AXIS_OF_FACE[CENTER_SLOTS[state.CENTERS!.pieces.indexOf(0)]!]!;
/** The face letter at end `end` (+1 or -1) of an axis. */
const endFace = (axis: CircleAxis, end: 1 | -1): string =>
  Object.keys(FACE_NORMALS).find(f => dot(FACE_NORMALS[f]!, AXES[axis]) === end)!;

/** Whether the turned layers move the outer ring of end `end` and that end's circle (which turns with the middle slice) apart. */
const splitsCircle = (spec: SuperFamilySpec, end: 1 | -1): boolean => inLayers(end, spec.layers) !== inLayers(0, spec.layers);

/**
 * Whether the turn of `spec` carries the content of a slot while the circle centres sit on `axis`. A circle's content (its
 * centre and the wedges and petals of its face) turns with the middle slice; the rest turns with its layer. A circle is only
 * told apart from its ring when the turn is legal, that is when the circle is formed and every inner piece of the face is its.
 */
function carries(spec: SuperFamilySpec, axis: CircleAxis, orbit: SuperOrbit, info: GenericPieceInfo): boolean {
  const coord = dot(info.coordinates as Vec3, spec.axisVec);
  const circleContent = spec.axisIndex === axis && Math.abs(Math.abs(coord) - 1) < 1e-3 && (isInnerOrbit(orbit) || orbit === 'CENTERS');
  return inLayers(circleContent ? 0 : coord, spec.layers);
}

function buildFamilyStep(spec: SuperFamilySpec, axis: CircleAxis): FamilyStep {
  const angle = turnAngle(spec.sign, spec.order);
  const label = `super 3x3x3 rotation ${spec.name}`;
  const result = {} as Record<SuperOrbit, OrbitStep>;
  for (const orbit of SUPER_ORBITS) {
    const width = SUPER_WIDTH[orbit];
    result[orbit] = deriveOrbitStep({
      label,
      count: SUPER_SLOTS[orbit].length,
      position: slot => slotInfo(orbit, slot).coordinates,
      carries: slot => carries(spec, axis, orbit, slotInfo(orbit, slot)),
      orientation: (src, dst) => {
        const srcInfo = slotInfo(orbit, src), dstInfo = slotInfo(orbit, dst);
        return orbit === 'CENTERS'
          ? frameQuarterDelta(FACE_UPS[srcInfo.faces]!, FACE_NORMALS[dstInfo.faces]!, FACE_UPS[dstInfo.faces]!, spec.axisVec, angle, label)
          : stickerShift(srcInfo.faces, dstInfo.faces, width, spec.axisVec, angle, label);
      },
    }, spec.axisVec, angle);
  }
  return result;
}

/** `FAMILY_STEPS[axis][family]`: one base turn of a family while the circle centres sit on `axis`. */
export const FAMILY_STEPS: readonly (readonly FamilyStep[])[] = ([0, 1, 2] as const).map(axis => SUPER_FAMILIES.map(spec => buildFamilyStep(spec, axis)));

/** Slots whose content a family's turn carries from `state` (for animation): `[orbit][slot]`. */
export const turnedSlots = (state: PuzzleState, family: number, orbit: SuperOrbit): readonly boolean[] =>
  FAMILY_STEPS[circleAxis(state)]![family]![orbit].moves;

const applyStep = (state: PuzzleState, step: FamilyStep): PuzzleState => applyOrbitSteps(state, step, SUPER_WIDTH);

// ---- state-dependent legality ----

const FACE_NAMES: Readonly<Record<string, string>> = {U: 'top', D: 'bottom', R: 'right', L: 'left', F: 'front', B: 'back'};

/**
 * Whether the circle-cut sticker of the piece in a slot lies on `face`. Every corner and split edge has its cut on its home
 * U/D sticker (the first face letter); orientation `o` puts that sticker on the slot's face letter at `-o` (mod width).
 */
const cutOn = (slotFaces: string, orientation: number, face: string): boolean =>
  slotFaces[(slotFaces.length - orientation) % slotFaces.length] === face;

/** Why the circle of a face is not formed, or null when it is: the four corners and four edges of the face are aligned. */
export function circleFault(state: PuzzleState, face: string): string | null {
  for (const [slot, faces] of CORNER_SLOTS.entries())
    if (faces.includes(face) && !cutOn(faces, state.CORNERS!.orientation[slot]!, face)) return `the corner in ${faces} is twisted`;
  for (const [slot, faces] of EDGE_SLOTS.entries()) {
    if (!faces.includes(face)) continue;
    if (state.EDGES!.pieces[slot]! >= SPLIT_EDGE_COUNT) return `the edge in ${faces} is a plain edge`;
    if (!cutOn(faces, state.EDGES!.orientation[slot]!, face)) return `the edge in ${faces} is flipped`;
  }
  return null;
}

/**
 * Checks one turn against a state. A turn about the axis of the circle centres that moves an end ring and that end's circle
 * apart (U, D, E, Uw, Dw on the home axis) needs that circle formed; every other turn always turns.
 */
export function checkMoveSuper(state: PuzzleState, move: Move): MoveCheck {
  const spec = SUPER_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported super 3×3×3 family ${move.family}`);
  const axis = circleAxis(state);
  if (spec.axisIndex !== axis || turnCount(move, spec.order) === 0) return {ok: true};
  for (const end of [1, -1] as const) {
    if (!splitsCircle(spec, end)) continue;
    const face = endFace(axis, end);
    const fault = circleFault(state, face);
    if (fault !== null) return {ok: false, reason: `${FACE_NAMES[face]} circle is not aligned: ${fault}`};
  }
  return {ok: true};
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
  return repeatStep(state, turnCount(move, spec.order), cur => applyStep(cur, FAMILY_STEPS[circleAxis(cur)]![move.family]!));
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

const SIMPLIFIER = createLegalSimplifier({
  families: SUPER_FAMILIES,
  solved: SOLVED_SUPER,
  checkMove: checkMoveSuper,
  applyUnchecked: applyOne,
  statesEqual: statesEqualSuper,
});

/**
 * Same final state and, step by step, the same legality as the input played from solved. Turns on one axis commute (they
 * rotate the same rigid blocks: rings, circles and the middle slice, and never move the circle centres off or onto their
 * axis) and circle legality only depends on the rings, so the commuting reduction is tried first; if its result is not
 * provably equivalent from solved, only adjacent same-family turns are merged.
 * A sequence that is not playable from solved is returned unchanged.
 */
export const simplifySuper = SIMPLIFIER.simplify;

// ---- view-relative move conjugation (dihedral symmetries: Y rotations and the X 180° flip; U/D and E stay apart from the side groups) ----

const VIEW_MAPPER = createViewMapper(SUPER_FAMILIES, 'dihedral');
export const mapSuperMove = VIEW_MAPPER.map;
export const unmapSuperMove = VIEW_MAPPER.unmap;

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
  category: '3x3x3 modifications',
  defaultWorkspaceName: 'my super 3×3×3',
  defaultBackground: '#f3e8fa',
  defaultStickerColors: CUBOID_STICKER_COLORS,
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: SUPER_LEGAL_MOVES,
  defaultPrimitives: SUPER_DEFAULT_PRIMITIVES,
  thumbnailSequence: "U R2 U' R2",
  heroSequence: "U R2 U' R2",
  solvedState: () => SOLVED_SUPER,
  applyMoves: applyMovesSuper,
  applyMovesUnchecked: (state, moves) => moves.reduce(applyOne, state),
  checkMove: checkMoveSuper,
  analyzeEffect: analyzeEffectSuper,
  simplifyMoves: simplifySuper,
  familyOrder: family => SUPER_FAMILIES[family]?.order ?? 4,
  describeSticker: describeStickerSuper,
  mapMoveForView: mapSuperMove,
  unmapMoveForView: unmapSuperMove,
  mirrorPlanes: createMirrorPlanes(SUPER_FAMILIES),
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for super-3x3x3');
    return rendererFactory(options);
  },
  familyCount: SUPER_FAMILIES.length,
});

registerPuzzle(SUPER_3X3X3);
