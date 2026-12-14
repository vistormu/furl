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
  applyOrbitSteps, coordinatesOfFaces, cross, deriveOrbitStep, dot, FACE_NORMALS, FACE_UPS, frameQuarterDelta, identityPermutation, normalize, repeatStep, rotateVec,
  stickerShift, turnAngle, turnCount, inLayers, type OrbitStep, type Vec3,
} from './rigid.ts';
import {createLegalSimplifier} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper} from './symmetry.ts';
import {
  registerPuzzle, type LegalMove, type MoveCheck, type Primitive, type PuzzleAnalysis, type PuzzleDefinition, type PuzzleRenderer,
  type PuzzleRendererOptions, type PuzzleState, type StickerMeta,
} from './puzzles.ts';
import type {Move} from './sequence-types.ts';

export {rotateVec, type Vec3};

export type MixupOrbit = 'CORNERS' | 'MIDDLES';
export const MIXUP_ORBITS: readonly MixupOrbit[] = ['CORNERS', 'MIDDLES'];
/** Orientation modulus per orbit: corners mod 3, every middle piece mod 4. */
export const MIXUP_WIDTH: Readonly<Record<MixupOrbit, number>> = {CORNERS: 3, MIDDLES: 4};
/** Pieces 0..5 of MIDDLES are the centres, 6..17 the edges. */
export const CENTER_COUNT = 6;

const NORMAL = FACE_NORMALS;
const CENTER_TANGENT = FACE_UPS;

export const CORNER_SLOTS: readonly string[] = ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'];
export const CENTER_SLOTS: readonly string[] = ['U', 'L', 'F', 'R', 'B', 'D'];
export const EDGE_SLOTS: readonly string[] = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
/** The 18 slots of MIDDLES: six centre slots, then twelve edge slots. */
export const MIDDLE_SLOTS: readonly string[] = [...CENTER_SLOTS, ...EDGE_SLOTS];
export const MIXUP_SLOTS: Readonly<Record<MixupOrbit, readonly string[]>> = {CORNERS: CORNER_SLOTS, MIDDLES: MIDDLE_SLOTS};

const coordsOf = coordinatesOfFaces;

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

const identity = identityPermutation;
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

type FamilyStep = Readonly<Record<MixupOrbit, OrbitStep>>;

const slotPosition = (orbit: MixupOrbit, slot: number): Vec3 =>
  orbit === 'CORNERS' ? SLOT_INFOS.CORNERS[slot]!.coordinates : MIDDLE_FRAMES[slot]!.normal;

function buildFamilyStep(spec: MixupFamilySpec): FamilyStep {
  const angle = turnAngle(spec.sign, spec.order);
  const label = `mixup 3x3x3 rotation ${spec.name}`;
  const result = {} as Record<MixupOrbit, OrbitStep>;
  for (const orbit of MIXUP_ORBITS) {
    result[orbit] = deriveOrbitStep({
      label,
      count: MIXUP_SLOTS[orbit].length,
      position: slot => slotPosition(orbit, slot),
      carries: slot => inLayers(dot(SLOT_INFOS[orbit][slot]!.coordinates as Vec3, spec.axisVec), spec.layers),
      orientation: (src, dst) =>
        orbit === 'MIDDLES'
          ? frameQuarterDelta(MIDDLE_FRAMES[src]!.tangent, MIDDLE_FRAMES[dst]!.normal, MIDDLE_FRAMES[dst]!.tangent, spec.axisVec, angle, label)
          : stickerShift(SLOT_INFOS.CORNERS[src]!.faces, SLOT_INFOS.CORNERS[dst]!.faces, 3, spec.axisVec, angle, label),
    }, spec.axisVec, angle);
  }
  return result;
}

export const FAMILY_STEPS: readonly FamilyStep[] = MIXUP_FAMILIES.map(buildFamilyStep);

/** Slots whose content a family's turn carries (for animation): `[orbit][slot]`. */
export const turnedSlots = (familyIndex: number, orbit: MixupOrbit): readonly boolean[] => FAMILY_STEPS[familyIndex]![orbit].moves;

const applyStep = (state: PuzzleState, step: FamilyStep): PuzzleState => applyOrbitSteps(state, step, MIXUP_WIDTH);

// ---- state-dependent legality ----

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
  return repeatStep(state, turnCount(move, spec.order), cur => applyStep(cur, step));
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

const SIMPLIFIER = createLegalSimplifier({
  families: MIXUP_FAMILIES,
  solved: SOLVED_MIXUP,
  checkMove: checkMoveMixup,
  applyUnchecked: applyOne,
  statesEqual: statesEqualMixup,
});

/**
 * Same final state and, step by step, the same legality as the input played from solved. Turns about one axis commute exactly
 * (they are rotations about that axis), so the commuting reduction is tried first; it is only accepted when the result is
 * playable from solved and lands on the same state. Otherwise only adjacent same-family turns are merged. A sequence that is not
 * playable from solved is returned unchanged.
 */
export const simplifyMixup = SIMPLIFIER.simplify;

// ---- view-relative move conjugation (the full octahedral group, as on the 3×3×3) ----

const VIEW_MAPPER = createViewMapper(MIXUP_FAMILIES, 'octahedral');
export const mapMixupMove = VIEW_MAPPER.map;
export const unmapMixupMove = VIEW_MAPPER.unmap;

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
  category: '3x3x3 modifications',
  defaultWorkspaceName: 'my mixup 3×3×3',
  defaultBackground: '#fdf1e6',
  defaultStickerColors: CUBOID_STICKER_COLORS,
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: MIXUP_LEGAL_MOVES,
  defaultPrimitives: MIXUP_DEFAULT_PRIMITIVES,
  thumbnailSequence: "m U R' U' m'",
  heroSequence: "m' R U R' U' m'",
  solvedState: () => SOLVED_MIXUP,
  applyMoves: applyMovesMixup,
  applyMovesUnchecked: (state, moves) => moves.reduce(applyOne, state),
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
  mirrorPlanes: createMirrorPlanes(MIXUP_FAMILIES),
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for mixup-3x3x3');
    return rendererFactory(options);
  },
  familyCount: MIXUP_FAMILIES.length,
});

registerPuzzle(MIXUP_3X3X3);
