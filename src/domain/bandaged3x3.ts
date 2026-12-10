// Generic bandaged 3×3×3: a plain 3×3×3 whose outer cubies are glued into rigid blocks.
//
// A preset lists its multi-cubie blocks; every other cubie is a 1×1×1 singleton. State, turns and analysis are the exact 3×3×3 ones
// (`puzzle3x3.ts`, run in bend); bandaging only adds legality: a turn is legal when no block has cubies both inside and outside the
// turned layers, judged from where each block's cubies sit now. Whole-cube rotations are always legal. View-relative moves and mirror
// planes conjugate only through the cube symmetries that map the block partition onto itself. Pure domain code: no Three.js; the
// renderer attaches with `registerBandaged3x3Renderer` from `src/renderer/bandaged3x3.ts`.
import {CUBE_3X3X3, registerPuzzle, type LegalMove, type MoveCheck, type Primitive, type PuzzleCategory, type PuzzleDefinition, type PuzzleRenderer, type PuzzleRendererOptions, type PuzzleState, type PuzzleView} from './puzzles.ts';
import {CUBE_3X3_FAMILIES} from './catalog.ts';
import {CUBOID_STICKER_COLORS, CUBOID_VIEWS, makeStickerDescriber} from './cuboid.ts';
import {analyzeEffect, applyMove, applyMoves, ORBITS, PIECE_BY_ID, PIECES_3X3, SOLVED_3X3, type CubeState3x3, type PieceId, type PieceInfo} from './puzzle3x3.ts';
import {dot, FACE_NORMALS, inLayers, turnCount, type Vec3} from './rigid.ts';
import type {Move} from './sequence-types.ts';
import {createLegalSimplifier, orbitStatesEqual, type SimplifyFamily} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper, ORTHOGONAL_MIRROR_PLANES, type Frame, type MirrorPlaneCandidate, type SymmetryFamily} from './symmetry.ts';

// ---- families: the 18 3×3×3 families in `CUBE_3X3_FAMILIES` order, so a family index is the bend family index ----

export type Bandaged3x3Family = SymmetryFamily & SimplifyFamily & {
  readonly name: string;
  readonly description: string;
  readonly axisIndex: 0 | 1 | 2;
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one clockwise quarter turn */
  readonly sign: 1 | -1;
  readonly order: 4;
};

const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  U: 'top face', R: 'right face', F: 'front face', D: 'bottom face', L: 'left face', B: 'back face',
  Uw: 'top 2 layers', Rw: 'right 2 layers', Fw: 'front 2 layers', Dw: 'bottom 2 layers', Lw: 'left 2 layers', Bw: 'back 2 layers',
  M: 'middle slice', E: 'equator slice', S: 'standing slice', x: 'whole puzzle, X', y: 'whole puzzle, Y', z: 'whole puzzle, Z',
};
/** axis, turned layers along it, clockwise sign and the face it follows (`M` follows `L`, `E` follows `D`, `S` follows `F`) */
const GEOMETRY: Readonly<Record<string, readonly [0 | 1 | 2, readonly number[], 1 | -1, string, string]>> = {
  U: [1, [1], -1, 'U', 'face'], R: [0, [1], -1, 'R', 'face'], F: [2, [1], -1, 'F', 'face'],
  D: [1, [-1], 1, 'D', 'face'], L: [0, [-1], 1, 'L', 'face'], B: [2, [-1], 1, 'B', 'face'],
  Uw: [1, [0, 1], -1, 'U', 'wide'], Rw: [0, [0, 1], -1, 'R', 'wide'], Fw: [2, [0, 1], -1, 'F', 'wide'],
  Dw: [1, [-1, 0], 1, 'D', 'wide'], Lw: [0, [-1, 0], 1, 'L', 'wide'], Bw: [2, [-1, 0], 1, 'B', 'wide'],
  M: [0, [0], 1, 'L', 'slice'], E: [1, [0], 1, 'D', 'slice'], S: [2, [0], -1, 'F', 'slice'],
  x: [0, [-1, 0, 1], -1, 'R', 'rotation'], y: [1, [-1, 0, 1], -1, 'U', 'rotation'], z: [2, [-1, 0, 1], -1, 'F', 'rotation'],
};

export const BANDAGED_3X3_FAMILIES: readonly Bandaged3x3Family[] = Object.freeze(
  CUBE_3X3_FAMILIES.map(name => {
    const [axisIndex, layers, sign, follows, group] = GEOMETRY[name]!;
    return Object.freeze({name, description: DESCRIPTIONS[name]!, axisIndex, axisVec: AXES[axisIndex]!, orientVec: FACE_NORMALS[follows]!, group, layers, sign, order: 4 as const});
  }),
);
const FAMILY_COUNT = BANDAGED_3X3_FAMILIES.length;
const isRotation = (family: Bandaged3x3Family) => family.group === 'rotation';

// ---- blocks ----

export type Bandaged3x3Spec = {
  readonly id: string;
  readonly name: string;
  readonly category?: PuzzleCategory;
  readonly defaultWorkspaceName?: string;
  readonly background?: string;
  readonly defaultView?: string;
  readonly views?: readonly PuzzleView[];
  /** notation (in the default primitives) drawn in thumbnails; must be legal from solved */
  readonly thumbnailSequence: string;
  /** notation whose analytics are drawn on the home page; must be legal from solved */
  readonly heroSequence: string;
  /**
   * Multi-cubie rigid blocks, each a face-connected set of outer cubies named by their solved faces in any letter order (`DFR`, `DF`, `D`)
   * or by piece id (`CORNERS:4`). A cubie appears in at most one block; unlisted cubies are 1×1×1 singletons.
   */
  readonly blocks: readonly (readonly string[])[];
};

const FACE_SET = (faces: string) => [...faces].sort().join('');
const PIECE_BY_FACES: ReadonlyMap<string, PieceInfo> = new Map(PIECES_3X3.map(p => [FACE_SET(p.faces), p]));

/** The 3×3×3 piece a block entry names, by id (`CORNERS:4`) or by its faces in any order (`DFR`). */
export function resolveCubie(name: string): PieceInfo {
  const piece = PIECE_BY_ID.get(name as PieceId) ?? (/^[UDRLFB]{1,3}$/.test(name) ? PIECE_BY_FACES.get(FACE_SET(name)) : undefined);
  if (!piece) throw new RangeError(`unknown 3×3×3 cubie ${name}`);
  return piece;
}

const adjacent = (a: PieceInfo, b: PieceInfo) =>
  Math.abs(a.coordinates[0] - b.coordinates[0]) + Math.abs(a.coordinates[1] - b.coordinates[1]) + Math.abs(a.coordinates[2] - b.coordinates[2]) === 1;

/** Resolves and checks a block list: known cubies, at least two per block, no cubie twice, each block face-connected. */
export function validateBlocks(blocks: readonly (readonly string[])[]): readonly (readonly PieceInfo[])[] {
  const seen = new Set<PieceId>();
  return Object.freeze(blocks.map((names, index) => {
    const members = names.map(resolveCubie);
    const label = `block ${index + 1} {${names.join(' ')}}`;
    if (members.length < 2) throw new RangeError(`${label} needs at least two cubies`);
    for (const piece of members) {
      if (seen.has(piece.id)) throw new RangeError(`${label}: cubie ${piece.faces} is in more than one block`);
      seen.add(piece.id);
    }
    const reached = new Set([members[0]!]);
    const queue = [members[0]!];
    while (queue.length > 0) {
      const at = queue.pop()!;
      for (const other of members) if (!reached.has(other) && adjacent(at, other)) { reached.add(other); queue.push(other); }
    }
    if (reached.size !== members.length) throw new RangeError(`${label} is not face-connected`);
    return Object.freeze(members);
  }));
}

// ---- symmetry: the signed axis permutations that map the block partition onto itself ----

/** A signed axis permutation: `columns[i]` is the image of world axis i. */
export type CubeSymmetry = {readonly columns: readonly [Vec3, Vec3, Vec3]; readonly det: 1 | -1};
const PERMUTATIONS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
const PERMUTATION_SIGN = [1, -1, -1, 1, 1, -1] as const;
const CUBE_SYMMETRIES: readonly CubeSymmetry[] = PERMUTATIONS.flatMap((perm, p) =>
  Array.from({length: 8}, (_, s): CubeSymmetry => {
    const signs = [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1];
    const columns = AXES.map((_, i) => AXES[perm[i]!]!.map(v => v * signs[i]! + 0) as unknown as Vec3) as unknown as [Vec3, Vec3, Vec3];
    return {columns, det: (PERMUTATION_SIGN[p]! * signs[0]! * signs[1]! * signs[2]!) as 1 | -1};
  }),
);
const applySymmetry = (m: CubeSymmetry, v: Vec3): Vec3 =>
  [0, 1, 2].map(i => m.columns[0][i]! * v[0] + m.columns[1][i]! * v[1] + m.columns[2][i]! * v[2] + 0) as unknown as Vec3;
const key = (v: Vec3) => v.join(',');
const sameVec = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** The cube symmetries (rotations and reflections, 48 in all) that map every block onto a block. */
export function blockSymmetries(blocks: readonly (readonly PieceInfo[])[]): readonly CubeSymmetry[] {
  const blockKey = (cells: readonly Vec3[]) => cells.map(key).sort().join('|');
  const partition = new Set(blocks.map(b => blockKey(b.map(p => p.coordinates))));
  return CUBE_SYMMETRIES.filter(m => blocks.every(b => partition.has(blockKey(b.map(p => applySymmetry(m, p.coordinates))))));
}

const FACE_WORDS: Readonly<Record<string, string>> = {U: 'top', D: 'bottom', R: 'right', L: 'left', F: 'front', B: 'back'};
const FACE_ORDER = ['U', 'D', 'R', 'L', 'F', 'B'];

/** Mirror-plane candidates for the plane reflections among `symmetries`: the orthogonal planes keep their ids, diagonal planes are named by the faces they swap. */
function mirrorCandidates(symmetries: readonly CubeSymmetry[]): MirrorPlaneCandidate[] {
  const result: MirrorPlaneCandidate[] = [];
  for (const m of symmetries) {
    if (m.det !== -1) continue;
    // a plane reflection either negates one axis (an orthogonal plane) or swaps two axes, possibly negated (a diagonal plane)
    const moved = AXES.map((axis, i) => [axis, m.columns[i]!] as const).filter(([axis, image]) => !sameVec(axis, image));
    const involution = AXES.every((axis, i) => sameVec(applySymmetry(m, m.columns[i]!), axis));
    if (!involution) continue;
    let normal: Vec3;
    if (moved.length === 1 && sameVec(moved[0]![1], moved[0]![0].map(v => -v + 0) as unknown as Vec3)) normal = moved[0]![0];
    else if (moved.length === 2) {
      const [a, image] = moved[0]!;
      const diff = a.map((v, i) => v - image[i]!) as unknown as Vec3;
      normal = diff.map(v => v / Math.SQRT2) as unknown as Vec3;
      if (moved.some(([axis, img]) => dot(axis, img) !== 0)) continue;
    } else continue;
    const orthogonal = ORTHOGONAL_MIRROR_PLANES.find(c => Math.abs(dot(c.normal, normal)) > 0.999);
    if (orthogonal) { result.push(orthogonal); continue; }
    const face = FACE_ORDER.find(f => !sameVec(applySymmetry(m, FACE_NORMALS[f]!), FACE_NORMALS[f]!))!;
    const image = FACE_ORDER.find(f => sameVec(FACE_NORMALS[f]!, applySymmetry(m, FACE_NORMALS[face]!)))!;
    result.push({id: `${face}${image}`.toLowerCase(), label: `${FACE_WORDS[face]}–${FACE_WORDS[image]}`, normal});
  }
  const rank = (c: MirrorPlaneCandidate) => {
    const o = ORTHOGONAL_MIRROR_PLANES.indexOf(c);
    return o >= 0 ? String(o) : `9${c.id}`;
  };
  return result.sort((a, b) => rank(a).localeCompare(rank(b)));
}

// ---- the puzzle ----

export type Bandaged3x3TurnData = {readonly axis: Vec3; readonly layers: readonly number[]; readonly sign: 1 | -1; readonly stepAngle: number};

export type Bandaged3x3Puzzle = {
  readonly definition: PuzzleDefinition;
  /** resolved multi-cubie blocks, in spec order */
  readonly blocks: readonly (readonly PieceInfo[])[];
  /** block index of every cubie in a multi-cubie block */
  readonly blockOf: ReadonlyMap<PieceId, number>;
  readonly symmetries: readonly CubeSymmetry[];
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  readonly turnData: (family: number) => Bandaged3x3TurnData | undefined;
  readonly setRenderer: (factory: (options: PuzzleRendererOptions) => PuzzleRenderer) => void;
};

export class IllegalBandagedMoveError extends RangeError {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
    this.name = 'IllegalBandagedMoveError';
  }
}

const SLOT_COORDINATES: Readonly<Record<string, readonly Vec3[]>> = Object.fromEntries(
  ORBITS.map(orbit => [orbit, PIECES_3X3.filter(p => p.orbit === orbit).map(p => p.coordinates)]),
);

const LEGAL_MOVES: readonly LegalMove[] = Object.freeze(
  BANDAGED_3X3_FAMILIES.flatMap((f, family): LegalMove[] => {
    const describe = (angle: string) => (isRotation(f) ? `${f.description} ${angle}` : `${f.description}, ${angle}`);
    return [
      {id: f.name, description: describe('90°'), family, amount: 1, order: 4},
      {id: `${f.name}2`, description: describe('180°'), family, amount: 2, order: 4},
    ];
  }),
);
const DEFAULT_PRIMITIVES: readonly Primitive[] = Object.freeze(BANDAGED_3X3_FAMILIES.map(f => ({symbol: f.name, move: f.name})));

/** Views of a bandaged preset whose `front` looks at a corner: the face-on front view is kept as `front-face`. */
export const cornerFrontViews = (corner: string, direction: Vec3): readonly PuzzleView[] => Object.freeze([
  {id: 'front', label: `front (${corner} corner)`, direction},
  {id: 'front-face', label: 'front face', direction: [0, 0, 1]},
  ...CUBOID_VIEWS.filter(v => v.id !== 'front' && !sameVec(v.direction as Vec3, direction)),
]);

export function createBandaged3x3(spec: Bandaged3x3Spec): Bandaged3x3Puzzle {
  const blocks = validateBlocks(spec.blocks);
  const views = spec.views ?? CUBOID_VIEWS;
  if (views.length === 0) throw new RangeError(`${spec.id} needs at least one view`);
  if (spec.defaultView !== undefined && !views.some(v => v.id === spec.defaultView)) throw new RangeError(`${spec.id} default view ${spec.defaultView} is not one of its views`);
  const defaultView = spec.defaultView ?? (views.some(v => v.id === 'iso-ufr') ? 'iso-ufr' : views[0]!.id);
  const blockOf = new Map<PieceId, number>();
  blocks.forEach((members, index) => members.forEach(p => blockOf.set(p.id, index)));
  const labels = blocks.map(members => `{${members.map(p => p.faces).join(' ')}}`);

  const checkMove = (state: PuzzleState, move: Move): MoveCheck => {
    const family = BANDAGED_3X3_FAMILIES[move.family];
    if (!family) throw new RangeError(`unsupported bandaged 3×3×3 family ${move.family}`);
    if (isRotation(family) || turnCount(move, family.order) === 0) return {ok: true};
    const slotOf: Record<string, number[]> = {};
    for (const orbit of ORBITS) {
      const pieces = state[orbit]!.pieces;
      const inverse = new Array<number>(pieces.length);
      pieces.forEach((piece, slot) => (inverse[piece] = slot));
      slotOf[orbit] = inverse;
    }
    for (const [index, members] of blocks.entries()) {
      const inside = members.map(p => inLayers(dot(SLOT_COORDINATES[p.orbit]![slotOf[p.orbit]![p.index]!]!, family.axisVec), family.layers));
      if (inside.some(Boolean) && !inside.every(Boolean)) return {ok: false, reason: `the cut would split the bandaged block ${labels[index]}`};
    }
    return {ok: true};
  };

  const applyOne = (state: PuzzleState, move: Move): PuzzleState => applyMove(state as CubeState3x3, move);
  const applyChecked = (state: PuzzleState, moves: readonly Move[]): PuzzleState => {
    let cur = state;
    moves.forEach((move, index) => {
      const check = checkMove(cur, move);
      if (!check.ok) throw new IllegalBandagedMoveError(index, move, check.reason);
      cur = applyOne(cur, move);
    });
    return cur;
  };

  const simplifier = createLegalSimplifier({
    families: BANDAGED_3X3_FAMILIES, solved: SOLVED_3X3, checkMove, applyUnchecked: applyOne, statesEqual: orbitStatesEqual,
  });

  const symmetries = blockSymmetries(blocks);
  const rotations = symmetries.filter(m => m.det === 1);
  const isBlockSymmetry = (frame: Frame) => rotations.some(m => sameVec(m.columns[0], frame.right) && sameVec(m.columns[1], frame.up) && sameVec(m.columns[2], frame.front));
  const viewMapper = createViewMapper(BANDAGED_3X3_FAMILIES, 'auto', isBlockSymmetry);

  let rendererFactory: ((options: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
  const definition: PuzzleDefinition = Object.freeze({
    id: spec.id,
    name: spec.name,
    category: spec.category ?? '3x3x3 modifications',
    defaultWorkspaceName: spec.defaultWorkspaceName ?? `my ${spec.name}`,
    defaultBackground: spec.background ?? '#fff3e3',
    defaultView,
    views,
    legalMoves: LEGAL_MOVES,
    defaultPrimitives: DEFAULT_PRIMITIVES,
    thumbnailSequence: spec.thumbnailSequence,
    heroSequence: spec.heroSequence,
    solvedState: () => SOLVED_3X3,
    applyMoves: applyChecked,
    applyMovesUnchecked: (state, moves) => (moves.length === 0 ? state : applyMoves(state as CubeState3x3, moves)),
    checkMove,
    analyzeEffect: state => analyzeEffect(state as CubeState3x3),
    simplifyMoves: moves => simplifier.simplify(moves),
    familyOrder: () => 4,
    describeSticker: makeStickerDescriber(PIECE_BY_ID, CUBOID_STICKER_COLORS),
    extraAliases: CUBE_3X3X3.extraAliases,
    mapMoveForView: viewMapper.map,
    unmapMoveForView: viewMapper.unmap,
    mirrorPlanes: createMirrorPlanes(BANDAGED_3X3_FAMILIES, mirrorCandidates(symmetries)),
    createRenderer: options => {
      if (!rendererFactory) throw new Error(`no renderer registered for ${spec.id}`);
      return rendererFactory(options);
    },
    familyCount: FAMILY_COUNT,
  });

  return Object.freeze({
    definition,
    blocks,
    blockOf,
    symmetries,
    applyMove: applyOne,
    turnData: (family: number) => {
      const f = BANDAGED_3X3_FAMILIES[family];
      return f && {axis: f.axisVec, layers: f.layers, sign: f.sign, stepAngle: Math.PI / 2};
    },
    setRenderer: factory => void (rendererFactory = factory),
  });
}

export const registerBandaged3x3 = (puzzle: Bandaged3x3Puzzle): void => registerPuzzle(puzzle.definition);
