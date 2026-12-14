// Generic factory for non-shape-shifting, always-legal cuboid puzzles (2×2×2, 4×4×4, 2×2×3, 3×3×4, ...).
//
// `createCuboidPuzzle(nx, ny, nz)` builds the whole domain side of a puzzle from its dimensions: every surface cubie is a piece
// (corners twist mod 3, edges flip mod 2, face cubies turn mod 4), orbits are the classes of slots the turns connect, and the permutation
// and orientation tables are derived from 3d rigid rotations. A turn about an axis is a quarter turn when the cuboid's cross-section there
// is square and a half turn otherwise. Pure domain code: no Three.js, so the sync server may import puzzles built with it. The renderer
// side attaches with `registerCuboidPuzzleRenderer` from `src/renderer/cuboid.ts`.
//
// Adding a puzzle takes a module like:
//   export const CUBOID_2X2X2 = createCuboidPuzzle(2, 2, 2, {background: '#e8f1fb'});
//   registerPuzzle(CUBOID_2X2X2.definition);
// plus `registerCuboidPuzzleRenderer(CUBOID_2X2X2)` in the renderer entry and an import in `builtin.ts`.
import {analyzeOrbits, CUBOID_STICKER_COLORS, CUBOID_VIEWS, makeStickerDescriber, type GenericPieceInfo, type OrbitDescriptor} from './cuboid.ts';
import {
  applyOrbitSteps, cross, deriveOrbitStep, dot, FACE_NORMALS, FACE_UPS, frameQuarterDelta, identityPermutation, inLayers, near, repeatStep, rotateVec as rotateAbout, stickerShift,
  turnAngle, turnCount, type OrbitStep, type Vec3,
} from './rigid.ts';
import type {LegalMove, Primitive, PuzzleCategory, PuzzleDefinition, PuzzleRenderer, PuzzleRendererOptions, PuzzleState} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {createSimplifier, type SimplifyFamily} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper, type SymmetryFamily} from './symmetry.ts';

export type CuboidFamilySpec = SymmetryFamily & SimplifyFamily & {
  readonly name: string;
  /** legal-move id: the name for quarter-turn families, the name plus `2` for half-turn families */
  readonly id: string;
  readonly description: string;
  readonly axisIndex: 0 | 1 | 2;
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one base turn */
  readonly sign: 1 | -1;
  readonly order: 2 | 4;
};

/** What a renderer needs to animate a family's turn (plain data, no Three.js types). */
export type CuboidTurnData = {
  readonly axis: Vec3;
  readonly layers: readonly number[];
  readonly sign: 1 | -1;
  /** radians per base turn */
  readonly stepAngle: number;
};

export type CuboidPuzzleOptions = {
  readonly id?: string;
  readonly name?: string;
  /** defaults to `nxnxn` for equal dimensions, else `cuboids` */
  readonly category?: PuzzleCategory;
  readonly background?: string;
  /** notation in the default primitives (default `R U R U' R`, legal on every cuboid) */
  readonly thumbnailSequence?: string;
  readonly heroSequence?: string;
};

export type CuboidPuzzle = {
  readonly dims: readonly [number, number, number];
  readonly definition: PuzzleDefinition;
  readonly families: readonly CuboidFamilySpec[];
  readonly pieces: readonly GenericPieceInfo[];
  readonly pieceById: ReadonlyMap<string, GenericPieceInfo>;
  readonly orbits: readonly OrbitDescriptor[];
  readonly colors: Readonly<Record<string, number>>;
  /** half the cuboid's size along each axis */
  readonly halfExtents: readonly [number, number, number];
  readonly viewHalf: number;
  readonly solved: PuzzleState;
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  readonly turnData: (family: number) => CuboidTurnData | undefined;
  /** called by the renderer module to supply the renderer factory */
  readonly setRenderer: (factory: (options: PuzzleRendererOptions) => PuzzleRenderer) => void;
};

const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const layerCoords = (n: number): number[] => Array.from({length: n}, (_, i) => i - (n - 1) / 2);
const clean = (x: number) => x + 0; // turns -0 into 0

// ---- families ----

type FaceDef = {readonly name: string; readonly label: string; readonly axis: 0 | 1 | 2; readonly dir: 1 | -1};
const FACES: readonly FaceDef[] = [
  {name: 'U', label: 'top', axis: 1, dir: 1}, {name: 'D', label: 'bottom', axis: 1, dir: -1},
  {name: 'R', label: 'right', axis: 0, dir: 1}, {name: 'L', label: 'left', axis: 0, dir: -1},
  {name: 'F', label: 'front', axis: 2, dir: 1}, {name: 'B', label: 'back', axis: 2, dir: -1},
];
/** Middle slices follow L, D and F (as on the 3×3×3); whole-puzzle rotations follow R, U and F. */
const SLICES = [{name: 'M', label: 'middle', axis: 0 as const, dir: -1 as const}, {name: 'E', label: 'equator', axis: 1 as const, dir: -1 as const}, {name: 'S', label: 'standing', axis: 2 as const, dir: 1 as const}];
const ROTATIONS = [{name: 'x', axis: 0 as const, dir: 1 as const}, {name: 'y', axis: 1 as const, dir: 1 as const}, {name: 'z', axis: 2 as const, dir: 1 as const}];

function buildFamilies(dims: readonly [number, number, number]): CuboidFamilySpec[] {
  const orderOf = (axis: number): 2 | 4 => (dims[(axis + 1) % 3] === dims[(axis + 2) % 3] ? 4 : 2);
  const make = (
    name: string, text: string, group: string, axis: 0 | 1 | 2, dir: 1 | -1, layers: number[], sign: 1 | -1,
  ): CuboidFamilySpec => {
    const order = orderOf(axis);
    const orientVec = AXES[axis]!.map(v => clean(v * dir)) as unknown as Vec3;
    return {
      name, id: order === 4 ? name : `${name}2`, description: `${text}, ${order === 4 ? 90 : 180}°`, axisIndex: axis, axisVec: AXES[axis]!, orientVec,
      group, layers, sign, order,
    };
  };
  const families: CuboidFamilySpec[] = [];
  // a face turn follows its outward normal: clockwise from outside is -1 about a positive normal, +1 about a negative one
  for (const f of FACES) {
    const h = (dims[f.axis] - 1) / 2;
    families.push(make(f.name, `${f.label} face`, 'face', f.axis, f.dir, [f.dir * h], f.dir === 1 ? -1 : 1));
  }
  // modern big-cube (WCA/SiGN) notation: `Uw` turns the outer 2 layers, `3Uw` the outer 3, ...; `2U` turns only the second layer from
  // U, `3U` only the third, ... A layer prefix needs no space before the face letter; the lexer reads `3Uw2` as one primitive with
  // amount 2. Depths stop at half the dimension: beyond it the same layers are reached from the opposite face; an odd middle is M, E, S.
  const maxDepth = (axis: number) => Math.max(2, Math.floor(dims[axis]! / 2));
  for (let depth = 2; depth <= Math.max(...dims.map((_, a) => (dims[a]! >= 3 ? maxDepth(a) : 0))); depth++) {
    for (const f of FACES) {
      if (dims[f.axis]! < 3 || depth > maxDepth(f.axis)) continue;
      const h = (dims[f.axis]! - 1) / 2;
      const layers = Array.from({length: depth}, (_, i) => f.dir * (h - i));
      families.push(make(`${depth === 2 ? '' : depth}${f.name}w`, `${f.label} ${depth} layers`, depth === 2 ? 'wide' : `wide${depth}`, f.axis, f.dir, layers, f.dir === 1 ? -1 : 1));
    }
  }
  for (let depth = 2; depth <= Math.max(...dims.map(n => Math.floor(n / 2))); depth++) {
    for (const f of FACES) {
      if (depth > Math.floor(dims[f.axis]! / 2)) continue;
      const h = (dims[f.axis]! - 1) / 2;
      const nth = depth === 2 ? '2nd' : depth === 3 ? '3rd' : `${depth}th`;
      families.push(make(`${depth}${f.name}`, `${f.label} ${nth} layer only`, `inner${depth}`, f.axis, f.dir, [f.dir * (h - depth + 1)], f.dir === 1 ? -1 : 1));
    }
  }
  for (const s of SLICES) if (dims[s.axis] % 2 === 1 && dims[s.axis] >= 3) families.push(make(s.name, `${s.label} slice`, 'slice', s.axis, s.dir, [0], s.dir === 1 ? -1 : 1));
  for (const r of ROTATIONS) families.push(make(r.name, `whole puzzle, ${r.name.toUpperCase()}`, 'rotation', r.axis, r.dir, layerCoords(dims[r.axis]), -1));
  return families;
}

// ---- pieces ----

type Slot = {readonly faces: string; readonly coordinates: Vec3};

/** Faces of the cubie at a grid position, ordered so a corner's three faces always turn the same way round it. */
function facesAt(point: Vec3, dims: readonly [number, number, number]): string {
  const at = (axis: number, lo: string, hi: string) =>
    Math.abs(point[axis]! + (dims[axis]! - 1) / 2) < 1e-3 ? lo : Math.abs(point[axis]! - (dims[axis]! - 1) / 2) < 1e-3 ? hi : '';
  const x = at(0, 'L', 'R'), y = at(1, 'D', 'U'), z = at(2, 'B', 'F');
  if (x && y && z) return dot(cross(FACE_NORMALS[y]!, FACE_NORMALS[z]!), FACE_NORMALS[x]!) > 0 ? y + z + x : y + x + z;
  return y + z + x;
}

function orbitName(kind: string, index: number, count: number): string {
  const base = kind === 'corner' ? 'CORNERS' : kind === 'edge' ? 'EDGES' : 'CENTERS';
  return count > 1 ? `${base}_${index + 1}` : base;
}

const WIDTH: Readonly<Record<string, number>> = {corner: 3, edge: 2, center: 4};
const CHANGES: Readonly<Record<string, readonly string[]>> = {
  corner: ['none', 'twist-cw', 'twist-ccw'],
  edge: ['none', 'flip'],
  center: ['none', 'quarter-cw', 'half', 'quarter-ccw'],
};
const KIND_OF_FACE_COUNT: Readonly<Record<number, string>> = {1: 'center', 2: 'edge', 3: 'corner'};

/**
 * Builds a cuboid puzzle of `nx × ny × nz` cubies: x is left to right, y bottom to top, z back to front. Each dimension must be at
 * least 2. Turn families are the six outer faces, two-layer wide turns (a dimension of at least 3), the middle slice (an odd dimension of
 * at least 3), single inner layers (`2U`, `3U`, ... up to half the dimension) and the three whole-puzzle rotations.
 */
export function createCuboidPuzzle(nx: number, ny: number, nz: number, options: CuboidPuzzleOptions = {}): CuboidPuzzle {
  const dims = [nx, ny, nz] as const;
  if (dims.some(n => !Number.isInteger(n) || n < 2)) throw new RangeError(`cuboid dimensions must be integers of at least 2, got ${nx}×${ny}×${nz}`);
  const label = `${nx}x${ny}x${nz}`;
  const id = options.id ?? label;
  const families = buildFamilies(dims);

  // surface cubies, then their orbits: classes of slots joined by the turns (union-find over every family's permutation)
  const slots: Slot[] = [];
  const [xs, ys, zs] = dims.map(layerCoords) as [number[], number[], number[]];
  for (const x of xs) for (const y of ys) for (const z of zs) {
    const point: Vec3 = [clean(x), clean(y), clean(z)];
    const faces = facesAt(point, dims);
    if (faces.length > 0) slots.push({faces, coordinates: Object.freeze(point) as Vec3});
  }
  const slotAt = (point: Vec3) => slots.findIndex(s => near(s.coordinates, point));
  const parent = identityPermutation(slots.length);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (const f of families) {
    const angle = turnAngle(f.sign, f.order);
    slots.forEach((s, i) => {
      if (!inLayers(dot(s.coordinates, f.axisVec), f.layers)) return;
      const rotated = rotateAbout(s.coordinates, f.axisVec, angle);
      const j = slotAt(rotated);
      if (j < 0) throw new Error(`${label} rotation ${f.name} mapped ${s.faces} off the surface`);
      parent[find(i)] = find(j);
    });
  }
  const members = new Map<number, number[]>();
  slots.forEach((_, i) => members.set(find(i), [...(members.get(find(i)) ?? []), i]));
  const kindOf = (slot: number) => KIND_OF_FACE_COUNT[slots[slot]!.faces.length]!;
  const classes = [...members.values()].sort((a, b) => a[0]! - b[0]!);
  const perKind = new Map<string, number>();
  for (const c of classes) perKind.set(kindOf(c[0]!), (perKind.get(kindOf(c[0]!)) ?? 0) + 1);
  const seenKind = new Map<string, number>();
  const orbits: OrbitDescriptor[] = [];
  const orbitSlots: GenericPieceInfo[][] = [];
  for (const c of classes) {
    const kind = kindOf(c[0]!);
    const index = seenKind.get(kind) ?? 0;
    seenKind.set(kind, index + 1);
    const name = orbitName(kind, index, perKind.get(kind)!);
    orbits.push({name, kind, count: c.length, orientationWidth: WIDTH[kind]!, changes: CHANGES[kind]!});
    orbitSlots.push(c.map((s, i): GenericPieceInfo => ({id: `${name}:${i}`, orbit: name, kind, index: i, faces: slots[s]!.faces, coordinates: slots[s]!.coordinates})));
  }
  const pieces: readonly GenericPieceInfo[] = Object.freeze(orbitSlots.flat());
  const pieceById: ReadonlyMap<string, GenericPieceInfo> = new Map(pieces.map(p => [p.id, p]));

  const widths: Record<string, number> = Object.fromEntries(orbits.map(o => [o.name, o.orientationWidth]));
  const solved: PuzzleState = Object.freeze(Object.fromEntries(orbits.map(o => [o.name, Object.freeze({
    pieces: Object.freeze(identityPermutation(o.count)) as number[], orientation: Object.freeze(Array<number>(o.count).fill(0)) as number[],
  })])));

  // permutation and orientation tables of one base turn of each family, derived from rigid rotation
  const steps: Readonly<Record<string, OrbitStep>>[] = families.map(f => {
    const angle = turnAngle(f.sign, f.order);
    const where = `${label} rotation ${f.name}`;
    return Object.fromEntries(orbits.map((o, k) => {
      const infos = orbitSlots[k]!;
      return [o.name, deriveOrbitStep({
        label: where,
        count: o.count,
        position: slot => infos[slot]!.coordinates,
        carries: slot => inLayers(dot(infos[slot]!.coordinates, f.axisVec), f.layers),
        orientation: (src, dst) => o.kind === 'center'
          ? frameQuarterDelta(FACE_UPS[infos[src]!.faces]!, FACE_NORMALS[infos[dst]!.faces]!, FACE_UPS[infos[dst]!.faces]!, f.axisVec, angle, where)
          : stickerShift(infos[src]!.faces, infos[dst]!.faces, o.orientationWidth, f.axisVec, angle, where),
      }, f.axisVec, angle)];
    }));
  });

  const applyMove = (state: PuzzleState, move: Move): PuzzleState => {
    const spec = families[move.family];
    if (!spec) throw new RangeError(`unsupported ${label} family ${move.family}`);
    const step = steps[move.family]!;
    return repeatStep(state, turnCount(move, spec.order), cur => applyOrbitSteps(cur, step, widths));
  };
  const applyMoves = (state: PuzzleState, moves: readonly Move[]): PuzzleState => moves.reduce((cur, move) => applyMove(cur, move), state);

  const legalMoves: readonly LegalMove[] = Object.freeze(families.flatMap((spec, family): LegalMove[] =>
    spec.order === 4
      ? [
          {id: spec.id, description: spec.description, family, amount: 1, order: 4},
          {id: `${spec.id}2`, description: spec.description.replace('90°', '180°'), family, amount: 2, order: 4},
        ]
      : [{id: spec.id, description: spec.description, family, amount: 1, order: 2}]));
  const defaultPrimitives: readonly Primitive[] = Object.freeze(families.map(spec => ({symbol: spec.name, move: spec.id})));

  const half = dims.map(n => n / 2) as unknown as [number, number, number];
  const mapper = createViewMapper(families, 'auto');
  let rendererFactory: ((o: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
  const sequence = options.thumbnailSequence ?? "R U R U' R";
  const name = options.name ?? `${nx}×${ny}×${nz}`;

  const definition: PuzzleDefinition = Object.freeze({
    id,
    name,
    category: options.category ?? (nx === ny && ny === nz ? 'nxnxn' : 'cuboids'),
    defaultWorkspaceName: `my ${name}`,
    defaultBackground: options.background ?? '#eef2f7',
    defaultStickerColors: CUBOID_STICKER_COLORS,
    defaultView: 'iso-ufr',
    views: CUBOID_VIEWS,
    legalMoves,
    defaultPrimitives,
    thumbnailSequence: sequence,
    heroSequence: options.heroSequence ?? sequence,
    solvedState: () => solved,
    applyMoves,
    analyzeEffect: state => analyzeOrbits(state, orbits),
    simplifyMoves: createSimplifier(families),
    familyOrder: family => families[family]?.order ?? 4,
    describeSticker: makeStickerDescriber(pieceById, CUBOID_STICKER_COLORS),
    mapMoveForView: mapper.map,
    unmapMoveForView: mapper.unmap,
    mirrorPlanes: createMirrorPlanes(families),
    createRenderer: o => {
      if (!rendererFactory) throw new Error(`no renderer registered for ${id}`);
      return rendererFactory(o);
    },
    familyCount: families.length,
  });

  return {
    dims,
    definition,
    families,
    pieces,
    pieceById,
    orbits,
    colors: CUBOID_STICKER_COLORS,
    halfExtents: half,
    viewHalf: Math.max(...half) * 1.7,
    solved,
    applyMove,
    turnData: family => {
      const spec = families[family];
      return spec && {axis: spec.axisVec, layers: spec.layers, sign: spec.sign, stepAngle: (2 * Math.PI) / spec.order};
    },
    setRenderer: factory => { rendererFactory = factory; },
  };
}
