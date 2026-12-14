// Exact 3×3×2 (Domino Cube) puzzle definition: 18 pieces (8 corners, 8 edges, 2 centers),
// order-4 U/D/y turns and order-2 R/L/F/B/M/S/x/z half-turns.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, makeStickerDescriber, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import {registerPuzzle, type LegalMove, type Primitive, type PuzzleAnalysis, type PuzzleDefinition, type PuzzleRenderer, type PuzzleRendererOptions, type PuzzleState} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {
  applyOrbitSteps, deriveOrbitStep, dot, FACE_NORMALS, FACE_UPS, frameQuarterDelta, identityPermutation, inLayers, repeatStep, turnAngle, turnCount,
  type OrbitStep, type Vec3,
} from './rigid.ts';
import {createSimplifier} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper} from './symmetry.ts';

export type DominoOrbit = 'CORNERS' | 'EDGES' | 'CENTERS';
export const DOMINO_ORBITS: readonly DominoOrbit[] = ['CORNERS', 'EDGES', 'CENTERS'];

const ORBIT_DESCRIPTORS: readonly OrbitDescriptor[] = [
  {name: 'CORNERS', kind: 'corner', count: 8, orientationWidth: 1, changes: ['none']},
  {name: 'EDGES', kind: 'edge', count: 8, orientationWidth: 1, changes: ['none']},
  {name: 'CENTERS', kind: 'center', count: 2, orientationWidth: 4, changes: ['none', 'quarter-cw', 'half', 'quarter-ccw']},
];


const SLOTS: Record<DominoOrbit, readonly string[]> = {
  CORNERS: ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'],
  EDGES: ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL'],
  CENTERS: ['U', 'D'],
};
const KIND: Record<DominoOrbit, string> = {CORNERS: 'corner', EDGES: 'edge', CENTERS: 'center'};

/** On a 3×3×2 cuboid, Y layers sit at +0.5 (U) and -0.5 (D) while X and Z stay at -1, 0, +1. */
function pieceCoords(faces: string): Vec3 {
  let x = 0, y = 0, z = 0;
  for (const f of faces) {
    const n = FACE_NORMALS[f]!;
    x += n[0];
    y += n[1] * 0.5;
    z += n[2];
  }
  return [x, y, z];
}

export const PIECES_3X3X2: readonly GenericPieceInfo[] = Object.freeze(
  DOMINO_ORBITS.flatMap(orbit =>
    SLOTS[orbit].map((faces, index): GenericPieceInfo => ({
      id: `${orbit}:${index}`,
      orbit,
      kind: KIND[orbit],
      index,
      faces,
      coordinates: Object.freeze(pieceCoords(faces)) as Vec3,
    })),
  ),
);
export const PIECE_BY_ID_3X3X2: ReadonlyMap<string, GenericPieceInfo> = new Map(PIECES_3X3X2.map(p => [p.id, p]));

const identity = identityPermutation;
export const SOLVED_3X3X2: PuzzleState = Object.freeze({
  CORNERS: Object.freeze({pieces: identity(8), orientation: Array<number>(8).fill(0)}),
  EDGES: Object.freeze({pieces: identity(8), orientation: Array<number>(8).fill(0)}),
  CENTERS: Object.freeze({pieces: identity(2), orientation: Array<number>(2).fill(0)}),
});

export type DominoFamilySpec = {
  readonly name: string;
  readonly id: string;
  readonly description: string;
  /** Commutation axis: 0 = X, 1 = Y, 2 = Z */
  readonly axisIndex: 0 | 1 | 2;
  readonly axisVec: Vec3;
  /** Signed axis direction for view-relative conjugation */
  readonly orientVec: Vec3;
  readonly group: 'face-y' | 'face-side' | 'slice' | 'rot-y' | 'rot-side';
  readonly layers: readonly number[];
  /** +1 or -1 right-handed rotation direction */
  readonly sign: 1 | -1;
  /** 4 for 90° base turn, 2 for 180° base turn */
  readonly order: 2 | 4;
};

export const DOMINO_FAMILIES: readonly DominoFamilySpec[] = Object.freeze([
  {name: 'U', id: 'U', description: 'top face, 90°', axisIndex: 1, axisVec: [0, 1, 0], orientVec: [0, 1, 0], group: 'face-y', layers: [0.5], sign: -1, order: 4},
  {name: 'D', id: 'D', description: 'bottom face, 90°', axisIndex: 1, axisVec: [0, 1, 0], orientVec: [0, -1, 0], group: 'face-y', layers: [-0.5], sign: 1, order: 4},
  {name: 'R', id: 'R2', description: 'right face, 180°', axisIndex: 0, axisVec: [1, 0, 0], orientVec: [1, 0, 0], group: 'face-side', layers: [1], sign: -1, order: 2},
  {name: 'L', id: 'L2', description: 'left face, 180°', axisIndex: 0, axisVec: [1, 0, 0], orientVec: [-1, 0, 0], group: 'face-side', layers: [-1], sign: 1, order: 2},
  {name: 'F', id: 'F2', description: 'front face, 180°', axisIndex: 2, axisVec: [0, 0, 1], orientVec: [0, 0, 1], group: 'face-side', layers: [1], sign: -1, order: 2},
  {name: 'B', id: 'B2', description: 'back face, 180°', axisIndex: 2, axisVec: [0, 0, 1], orientVec: [0, 0, -1], group: 'face-side', layers: [-1], sign: 1, order: 2},
  {name: 'M', id: 'M2', description: 'middle slice, 180°', axisIndex: 0, axisVec: [1, 0, 0], orientVec: [-1, 0, 0], group: 'slice', layers: [0], sign: 1, order: 2},
  {name: 'S', id: 'S2', description: 'standing slice, 180°', axisIndex: 2, axisVec: [0, 0, 1], orientVec: [0, 0, 1], group: 'slice', layers: [0], sign: -1, order: 2},
  {name: 'x', id: 'x2', description: 'whole puzzle, X 180°', axisIndex: 0, axisVec: [1, 0, 0], orientVec: [1, 0, 0], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 2},
  {name: 'y', id: 'y', description: 'whole puzzle, Y 90°', axisIndex: 1, axisVec: [0, 1, 0], orientVec: [0, 1, 0], group: 'rot-y', layers: [-0.5, 0.5], sign: -1, order: 4},
  {name: 'z', id: 'z2', description: 'whole puzzle, Z 180°', axisIndex: 2, axisVec: [0, 0, 1], orientVec: [0, 0, 1], group: 'rot-side', layers: [-1, 0, 1], sign: -1, order: 2},
]);

// ---- Exact permutation tables derived from 3D rigid rotations ----

type FamilyStep = Readonly<Record<DominoOrbit, OrbitStep>>;

function buildFamilyStep(spec: DominoFamilySpec): FamilyStep {
  const angle = turnAngle(spec.sign, spec.order);
  const result = {} as Record<DominoOrbit, OrbitStep>;
  for (const desc of ORBIT_DESCRIPTORS) {
    const orbit = desc.name as DominoOrbit;
    const info = (slot: number) => PIECE_BY_ID_3X3X2.get(`${orbit}:${slot}`)!;
    result[orbit] = deriveOrbitStep({
      label: `3x3x2 rotation ${spec.name}`,
      count: desc.count,
      position: slot => info(slot).coordinates,
      carries: slot => inLayers(dot(info(slot).coordinates, spec.axisVec), spec.layers),
      // only the two centres carry an orientation (a quarter-turn count about their normal)
      orientation: orbit === 'CENTERS'
        ? (src, dst) => frameQuarterDelta(FACE_UPS[info(src).faces]!, FACE_NORMALS[info(dst).faces]!, FACE_UPS[info(dst).faces]!, spec.axisVec, angle, `3x3x2 rotation ${spec.name}`)
        : undefined,
    }, spec.axisVec, angle);
  }
  return result;
}

const FAMILY_STEPS: readonly FamilyStep[] = DOMINO_FAMILIES.map(buildFamilyStep);
const ORBIT_WIDTHS: Readonly<Record<string, number>> = Object.fromEntries(ORBIT_DESCRIPTORS.map(d => [d.name, d.orientationWidth]));

export function applyMove3x3x2(state: PuzzleState, move: Move): PuzzleState {
  const spec = DOMINO_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported 3×3×2 family ${move.family}`);
  const step = FAMILY_STEPS[move.family]!;
  return repeatStep(state, turnCount(move, spec.order), cur => applyOrbitSteps(cur, step, ORBIT_WIDTHS));
}

export function applyMoves3x3x2(state: PuzzleState, moves: readonly Move[]): PuzzleState {
  let cur = state;
  for (const move of moves) cur = applyMove3x3x2(cur, move);
  return cur;
}

export function analyzeEffect3x3x2(state: PuzzleState): PuzzleAnalysis {
  return analyzeOrbits(state, ORBIT_DESCRIPTORS);
}

export const simplifyMoves3x3x2 = createSimplifier(DOMINO_FAMILIES);

// ---- View-relative move conjugation (dihedral symmetries of the 3×3×2: Y rotations and the X 180° flip) ----

const VIEW_MAPPER = createViewMapper(DOMINO_FAMILIES, 'dihedral');
export const mapDominoMove = VIEW_MAPPER.map;
export const unmapDominoMove = VIEW_MAPPER.unmap;

// ---- PuzzleDefinition ----

const DOMINO_LEGAL_MOVES: readonly LegalMove[] = Object.freeze(
  DOMINO_FAMILIES.flatMap((spec, family): LegalMove[] => {
    if (spec.order === 4) {
      return [
        {id: spec.id, description: spec.description, family, amount: 1, order: 4},
        {id: `${spec.id}2`, description: spec.description.replace('90°', '180°'), family, amount: 2, order: 4},
      ];
    }
    return [{id: spec.id, description: spec.description, family, amount: 1, order: 2}];
  }),
);

const DOMINO_DEFAULT_PRIMITIVES: readonly Primitive[] = Object.freeze(
  DOMINO_FAMILIES.map(spec => ({symbol: spec.name, move: spec.id})),
);

let rendererFactory: ((options: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
export function registerDominoRenderer(factory: (options: PuzzleRendererOptions) => PuzzleRenderer): void {
  rendererFactory = factory;
}

export const CUBOID_3X3X2: PuzzleDefinition = Object.freeze({
  id: '3x3x2',
  name: '3×3×2',
  category: 'cuboids',
  defaultWorkspaceName: 'my 3×3×2',
  defaultBackground: '#eef6e7',
  defaultStickerColors: CUBOID_STICKER_COLORS,
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: DOMINO_LEGAL_MOVES,
  defaultPrimitives: DOMINO_DEFAULT_PRIMITIVES,
  thumbnailSequence: "R U R U' R",
  heroSequence: "R U R U' R",
  solvedState: () => SOLVED_3X3X2,
  applyMoves: applyMoves3x3x2,
  analyzeEffect: analyzeEffect3x3x2,
  simplifyMoves: simplifyMoves3x3x2,
  familyOrder: family => DOMINO_FAMILIES[family]?.order ?? 4,
  describeSticker: makeStickerDescriber(PIECE_BY_ID_3X3X2, CUBOID_STICKER_COLORS),
  mapMoveForView: mapDominoMove,
  unmapMoveForView: unmapDominoMove,
  mirrorPlanes: createMirrorPlanes(DOMINO_FAMILIES),
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for 3x3x2');
    return rendererFactory(options);
  },
  familyCount: DOMINO_FAMILIES.length,
});

registerPuzzle(CUBOID_3X3X2);
