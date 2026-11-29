// Exact 3×3×2 (Domino Cube) puzzle definition: 18 pieces (8 corners, 8 edges, 2 centers),
// order-4 U/D/y turns and order-2 R/L/F/B/M/S/x/z half-turns.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, makeStickerDescriber, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import type {OrbitState} from './puzzle3x3.ts';
import {registerPuzzle, type LegalMove, type Primitive, type PuzzleAnalysis, type PuzzleDefinition, type PuzzleRenderer, type PuzzleRendererOptions, type PuzzleState} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {simplifyWithSpec} from './simplify-generic.ts';

export type DominoOrbit = 'CORNERS' | 'EDGES' | 'CENTERS';
export const DOMINO_ORBITS: readonly DominoOrbit[] = ['CORNERS', 'EDGES', 'CENTERS'];

const ORBIT_DESCRIPTORS: readonly OrbitDescriptor[] = [
  {name: 'CORNERS', kind: 'corner', count: 8, orientationWidth: 1, changes: ['none']},
  {name: 'EDGES', kind: 'edge', count: 8, orientationWidth: 1, changes: ['none']},
  {name: 'CENTERS', kind: 'center', count: 2, orientationWidth: 4, changes: ['none', 'quarter-cw', 'half', 'quarter-ccw']},
];

type Vec3 = readonly [number, number, number];
const NORMAL: Readonly<Record<string, Vec3>> = {
  U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1],
};
const CENTER_UP: Readonly<Record<string, Vec3>> = {U: [0, 0, -1], D: [0, 0, 1]};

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
    const n = NORMAL[f]!;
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

const identity = (n: number) => Array.from({length: n}, (_, i) => i);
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

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
/** Rodrigues rotation of vector `v` around unit `axis` by `angle` radians. */
function rotateVec(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = dot(axis, v) * (1 - c);
  const cr = cross(axis, v);
  return [
    v[0] * c + cr[0] * s + axis[0] * k,
    v[1] * c + cr[1] * s + axis[1] * k,
    v[2] * c + cr[2] * s + axis[2] * k,
  ];
}
const near = (a: Vec3, b: Vec3) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3;

type OrbitStep = {readonly fromSlot: readonly number[]; readonly deltaOri: readonly number[]};
type FamilyStep = Readonly<Record<DominoOrbit, OrbitStep>>;

function buildFamilyStep(spec: DominoFamilySpec): FamilyStep {
  const angle = spec.sign * ((2 * Math.PI) / spec.order);
  const result = {} as Record<DominoOrbit, OrbitStep>;

  for (const orbit of DOMINO_ORBITS) {
    const count = SLOTS[orbit].length;
    const fromSlot = identity(count);
    const deltaOri = new Array<number>(count).fill(0);

    for (let src = 0; src < count; src++) {
      const srcInfo = PIECE_BY_ID_3X3X2.get(`${orbit}:${src}`)!;
      const coord = dot(srcInfo.coordinates, spec.axisVec);
      if (!spec.layers.some(l => Math.abs(coord - l) < 1e-3)) continue;

      const rotatedPos = rotateVec(srcInfo.coordinates, spec.axisVec, angle);
      let dst = -1;
      for (let i = 0; i < count; i++) {
        if (near(rotatedPos, PIECE_BY_ID_3X3X2.get(`${orbit}:${i}`)!.coordinates)) {
          dst = i;
          break;
        }
      }
      if (dst < 0) throw new Error(`3x3x2 rotation ${spec.name} mapped ${srcInfo.id} off-grid`);
      fromSlot[dst] = src;

      if (orbit === 'CENTERS') {
        const srcFace = srcInfo.faces;
        const dstFace = PIECE_BY_ID_3X3X2.get(`${orbit}:${dst}`)!.faces;
        const rotatedUp = rotateVec(CENTER_UP[srcFace]!, spec.axisVec, angle);
        const dstNormal = NORMAL[dstFace]!;
        const dstUp = CENTER_UP[dstFace]!;
        // Find delta in {0, 1, 2, 3} such that rotating dstUp by -delta*90° around dstNormal equals rotatedUp
        let delta = 0;
        for (let k = 0; k < 4; k++) {
          if (near(rotateVec(dstUp, dstNormal, (-Math.PI / 2) * k), rotatedUp)) {
            delta = k;
            break;
          }
        }
        deltaOri[dst] = delta;
      }
    }
    result[orbit] = {fromSlot, deltaOri};
  }
  return result;
}

const FAMILY_STEPS: readonly FamilyStep[] = DOMINO_FAMILIES.map(buildFamilyStep);

function applyStep(state: PuzzleState, step: FamilyStep): PuzzleState {
  const next: Record<string, OrbitState> = {};
  for (const desc of ORBIT_DESCRIPTORS) {
    const orbit = desc.name as DominoOrbit;
    const prev = state[orbit]!;
    const s = step[orbit];
    const pieces = new Array<number>(desc.count);
    const orientation = new Array<number>(desc.count);
    for (let dst = 0; dst < desc.count; dst++) {
      const src = s.fromSlot[dst]!;
      pieces[dst] = prev.pieces[src]!;
      orientation[dst] = (prev.orientation[src]! + s.deltaOri[dst]!) % desc.orientationWidth;
    }
    next[orbit] = {pieces, orientation};
  }
  return next;
}

export function applyMove3x3x2(state: PuzzleState, move: Move): PuzzleState {
  const spec = DOMINO_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported 3×3×2 family ${move.family}`);
  const step = FAMILY_STEPS[move.family]!;
  const raw = move.reversed ? -move.amount : move.amount;
  const turns = ((raw % spec.order) + spec.order) % spec.order;
  let cur = state;
  for (let i = 0; i < turns; i++) cur = applyStep(cur, step);
  return cur;
}

export function applyMoves3x3x2(state: PuzzleState, moves: readonly Move[]): PuzzleState {
  let cur = state;
  for (const move of moves) cur = applyMove3x3x2(cur, move);
  return cur;
}

export function analyzeEffect3x3x2(state: PuzzleState): PuzzleAnalysis {
  return analyzeOrbits(state, ORBIT_DESCRIPTORS);
}

export function simplifyMoves3x3x2(moves: readonly Move[]): Move[] {
  return simplifyWithSpec(moves, {
    order: family => DOMINO_FAMILIES[family]?.order ?? 4,
    axis: family => DOMINO_FAMILIES[family]?.axisIndex ?? -1,
  });
}

// ---- View-relative move conjugation (D_4h symmetries of the 3×3×2) ----

type Frame = {readonly right: Vec3; readonly up: Vec3; readonly front: Vec3};
const IDENTITY: Frame = {right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1]};
const Y_90: Frame = {right: [0, 0, -1], up: [0, 1, 0], front: [1, 0, 0]};
const Y_180: Frame = {right: [-1, 0, 0], up: [0, 1, 0], front: [0, 0, -1]};
const Y_270: Frame = {right: [0, 0, 1], up: [0, 1, 0], front: [-1, 0, 0]};
const X_180: Frame = {right: [1, 0, 0], up: [0, -1, 0], front: [0, 0, -1]};

const DOMINO_FRAMES: Readonly<Record<string, Frame>> = {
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

function conjugateDomino(move: Move, carry: (v: Vec3) => Vec3): Move {
  const spec = DOMINO_FAMILIES[move.family];
  if (!spec) throw new RangeError(`unsupported 3×3×2 family ${move.family}`);
  const axis = carry(spec.orientVec);
  for (const sign of [1, -1]) {
    for (let family = 0; family < DOMINO_FAMILIES.length; family++) {
      const candidate = DOMINO_FAMILIES[family]!;
      if (candidate.group !== spec.group) continue;
      if (dot(axis, candidate.orientVec) === sign) {
        // Order-2 moves are self-inverse so sign flip does not change direction
        const reversed = candidate.order === 2 ? move.reversed : sign > 0 ? move.reversed : !move.reversed;
        return {family, amount: move.amount, reversed};
      }
    }
  }
  return move;
}

const frameOf = (viewId: string) => DOMINO_FRAMES[viewId] ?? IDENTITY;
export const mapDominoMove = (viewId: string, move: Move): Move => conjugateDomino(move, v => toWorld(frameOf(viewId), v));
export const unmapDominoMove = (viewId: string, move: Move): Move => conjugateDomino(move, v => toView(frameOf(viewId), v));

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
  defaultWorkspaceName: 'my 3×3×2',
  defaultBackground: '#eef6e7',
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
  createRenderer: options => {
    if (!rendererFactory) throw new Error('no renderer registered for 3x3x2');
    return rendererFactory(options);
  },
  familyCount: DOMINO_FAMILIES.length,
});

registerPuzzle(CUBOID_3X3X2);
