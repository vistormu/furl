// Box-piece model of the shape-shifting cuboids (issue 0014; behavior in docs/shape-shifting.md, boundary in boxPieceContract.ts, laws in
// tests/unit/boxPieceLaws.test.ts). Every piece is a box with a position (its centre) and a rotation; a turn rotates the pieces whose
// centres lie in an open interval along its axis, and is legal only when no cut plane of the turn splits a body, a set of pieces the
// mechanism holds together. The factory generates only unit-cube pieces and its rules are verified for the 2×3×4 mechanism only. Pure domain code: no Three.js. The renderer attaches with `registerBoxPuzzleRenderer` in `src/renderer/box.ts`.
//
// State: one orbit `BOX` with, per piece in `pieces` order, `pieces[i]` = the packed cell of the piece's centre (twice each coordinate,
// offset to non-negative, three base-32 digits) and `orientation[i]` = the index of its rotation in `ROTATIONS` (0 is the identity).
// Read it only through `poses`.
import {CUBOID_VIEWS} from './cuboid.ts';
import {
  MECHANISM_2X3X4, MECHANISM_3X4X5, type BlockedCut, type BoxFamilySpec, type BoxMechanismSpec, type BoxMoveCheck, type BoxPieceSpec, type BoxPose, type BoxPuzzle,
  type BoxPuzzleOptions, type IllegalBoxMoveErrorShape, type Mat3,
} from './boxPieceContract.ts';
import type {OrbitState} from './puzzle3x3.ts';
import type {
  LegalMove, MoveCheck, Primitive, PuzzleAnalysis, PuzzleCycle, PuzzleDefinition, PuzzlePieceEffect, PuzzleRenderer, PuzzleRendererOptions, PuzzleState,
  StickerMeta,
} from './puzzles.ts';
import type {Vec3} from './rigid.ts';
import {turnCount} from './rigid.ts';
import type {Move} from './sequence-types.ts';
import {createLegalSimplifier} from './simplify-legal.ts';
import {createMirrorPlanes, createViewMapper} from './symmetry.ts';
import {hexColor} from './cuboid.ts';

export {MECHANISM_2X3X4, MECHANISM_3X4X5};

/** Physical box colors: red/orange big faces, blue/green medium faces. */
export const BOX_STICKER_COLORS: Readonly<Record<string, number>> = Object.freeze({
  U: 0xf2c200, D: 0xf4f4f4, F: 0xd8342c, B: 0xf08a00, R: 0x1e9e4a, L: 0x2457d6,
});

const EPS = 1e-9;
const clean = (v: number) => v + 0; // turns -0 into 0
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const AXIS_LETTER = ['x', 'y', 'z'] as const;
export const BOX_ORBIT = 'BOX';

// ---- the 24 proper rotations of a box, as integer matrices ----

const IDENTITY: Mat3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const mulMat = (a: Mat3, b: Mat3): Mat3 =>
  [0, 1, 2].map(i => [0, 1, 2].map(j => clean(a[i]![0] * b[0]![j]! + a[i]![1] * b[1]![j]! + a[i]![2] * b[2]![j]!))) as unknown as Mat3;
const applyMat = (m: Mat3, v: Vec3): Vec3 => [0, 1, 2].map(i => clean(m[i]![0] * v[0] + m[i]![1] * v[1] + m[i]![2] * v[2])) as unknown as Vec3;
/** Right-handed rotation by `quarters` × 90° about an axis. */
function quarterRotation(axis: 0 | 1 | 2, quarters: number): Mat3 {
  const q = ((quarters % 4) + 4) % 4;
  const c = [1, 0, -1, 0][q]!, s = [0, 1, 0, -1][q]!;
  if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
const matKey = (m: Mat3) => m.map(r => r.join(',')).join(';');

/** Every proper rotation of a box (index 0 is the identity), found by closing the three quarter turns under multiplication. */
export const ROTATIONS: readonly Mat3[] = (() => {
  const list: Mat3[] = [IDENTITY];
  const seen = new Set([matKey(IDENTITY)]);
  for (let i = 0; i < list.length; i++)
    for (const axis of [0, 1, 2] as const) {
      const next = mulMat(quarterRotation(axis, 1), list[i]!);
      if (!seen.has(matKey(next))) { seen.add(matKey(next)); list.push(next); }
    }
  return Object.freeze(list);
})();
const ROTATION_INDEX: ReadonlyMap<string, number> = new Map(ROTATIONS.map((m, i) => [matKey(m), i]));
const rotationIndex = (m: Mat3): number => ROTATION_INDEX.get(matKey(m))!;
const ROTATION_PRODUCT: readonly (readonly number[])[] = ROTATIONS.map(a => ROTATIONS.map(b => rotationIndex(mulMat(a, b))));

// ---- cells: a centre's coordinates, doubled, packed into one integer ----

const OFFSET = 16;
const BASE = 32;
const pack = (p: Vec3): number => ((Math.round(2 * p[0]) + OFFSET) * BASE + Math.round(2 * p[1]) + OFFSET) * BASE + Math.round(2 * p[2]) + OFFSET;
const unpack = (n: number): Vec3 => [
  clean((Math.floor(n / (BASE * BASE)) - OFFSET) / 2), clean(((Math.floor(n / BASE) % BASE) - OFFSET) / 2), clean(((n % BASE) - OFFSET) / 2),
];

// ---- piece and layer naming ----

/** Layer letters by ascending coordinate, per axis and number of layers (jaap's: x `L l r R`, y `D E U`, z `B F`). */
const LAYER_NAMES: readonly Readonly<Record<number, readonly string[]>>[] = [
  {2: ['L', 'R'], 3: ['L', 'M', 'R'], 4: ['L', 'l', 'r', 'R'], 5: ['L', 'l', 'M', 'r', 'R']},
  {2: ['D', 'U'], 3: ['D', 'E', 'U'], 4: ['D', 'd', 'u', 'U'], 5: ['D', 'd', 'E', 'u', 'U']},
  {2: ['B', 'F'], 3: ['B', 'S', 'F'], 4: ['B', 'b', 'f', 'F'], 5: ['B', 'b', 'S', 'f', 'F']},
];
const FACE_BY_AXIS: readonly (readonly [lo: string, hi: string])[] = [['L', 'R'], ['D', 'U'], ['B', 'F']];
const layerCoords = (n: number): number[] => Array.from({length: n}, (_, i) => clean(i - (n - 1) / 2));

type FaceDef = {readonly name: string; readonly label: string; readonly axis: 0 | 1 | 2; readonly dir: 1 | -1};
const FACES: readonly FaceDef[] = [
  {name: 'U', label: 'top', axis: 1, dir: 1}, {name: 'D', label: 'bottom', axis: 1, dir: -1},
  {name: 'R', label: 'right', axis: 0, dir: 1}, {name: 'L', label: 'left', axis: 0, dir: -1},
  {name: 'F', label: 'front', axis: 2, dir: 1}, {name: 'B', label: 'back', axis: 2, dir: -1},
];
const SLICES = [{name: 'M', label: 'middle', axis: 0 as const, dir: -1 as const}, {name: 'E', label: 'equator', axis: 1 as const, dir: -1 as const}, {name: 'S', label: 'standing', axis: 2 as const, dir: 1 as const}];
const ROTATION_FAMILIES = [{name: 'x', axis: 0 as const}, {name: 'y', axis: 1 as const}, {name: 'z', axis: 2 as const}];

/** The turn families of `createCuboidPuzzle(...dims)` with the same names and order; families in `quarterFaces` or `quarterFamilies` turn by quarter turns. */
function buildFamilies(mechanism: BoxMechanismSpec): BoxFamilySpec[] {
  const {dims, quarterFaces} = mechanism;
  const quarterExtra = mechanism.quarterFamilies ?? [];
  const orderOf = (name: string): 2 | 4 => (quarterFaces.includes(name) || quarterExtra.includes(name) ? 4 : 2);
  const make = (
    name: string, text: string, group: BoxFamilySpec['group'], axis: 0 | 1 | 2, dir: 1 | -1, range: readonly [number, number], sign: 1 | -1, order: 2 | 4,
  ): BoxFamilySpec => ({
    name, id: order === 4 ? name : `${name}2`, description: `${text}, ${order === 4 ? 90 : 180}°`, axisIndex: axis, axisVec: AXES[axis]!,
    orientVec: AXES[axis]!.map(v => clean(v * dir)) as unknown as Vec3, group, range, sign, order,
  });
  // a layer slab: layers from the face inward, as an open interval of centre coordinates
  const slab = (face: FaceDef, from: number, depth: number): readonly [number, number] => {
    const h = (dims[face.axis]! - 1) / 2;
    const outer = face.dir * (h - from + 0.5), inner = face.dir * (h - from - depth + 1 - 0.5);
    const [a, b] = [outer, inner].sort((p, q) => p - q) as [number, number];
    const open = (value: number, edge: 'lo' | 'hi') => (Math.abs(value) > h + 0.25 ? (edge === 'lo' ? -Infinity : Infinity) : clean(value));
    return [open(a, 'lo'), open(b, 'hi')];
  };
  const families: BoxFamilySpec[] = [];
  const sign = (dir: 1 | -1): 1 | -1 => (dir === 1 ? -1 : 1);
  for (const f of FACES)
    families.push(make(f.name, `${f.label} face`, 'face', f.axis, f.dir, slab(f, 0, 1), sign(f.dir), orderOf(f.name)));
  const maxDepth = (axis: number) => Math.max(2, Math.floor(dims[axis]! / 2));
  for (let depth = 2; depth <= Math.max(...dims.map((_, a) => (dims[a]! >= 3 ? maxDepth(a) : 0))); depth++)
    for (const f of FACES) {
      if (dims[f.axis]! < 3 || depth > maxDepth(f.axis)) continue;
      const name = `${depth === 2 ? '' : depth}${f.name}w`;
      families.push(make(name, `${f.label} ${depth} layers`, 'wide', f.axis, f.dir, slab(f, 0, depth), sign(f.dir), orderOf(name)));
    }
  for (let depth = 2; depth <= Math.max(...dims.map(n => Math.floor(n / 2))); depth++)
    for (const f of FACES) {
      if (depth > Math.floor(dims[f.axis]! / 2)) continue;
      const nth = depth === 2 ? '2nd' : depth === 3 ? '3rd' : `${depth}th`;
      const name = `${depth}${f.name}`;
      families.push(make(name, `${f.label} ${nth} layer only`, 'inner', f.axis, f.dir, slab(f, depth - 1, 1), sign(f.dir), orderOf(name)));
    }
  for (const s of SLICES)
    if (dims[s.axis] % 2 === 1 && dims[s.axis] >= 3)
      families.push(make(s.name, `${s.label} slice`, 'slice', s.axis, s.dir, [-0.5, 0.5], sign(s.dir), orderOf(s.name)));
  for (const r of ROTATION_FAMILIES)
    families.push(make(r.name, `whole puzzle, ${r.name.toUpperCase()}`, 'rotation', r.axis, 1, [-Infinity, Infinity], -1, 2));
  return families;
}

// ---- errors ----

export class IllegalBoxMoveError extends RangeError implements IllegalBoxMoveErrorShape {
  constructor(readonly index: number, readonly move: Move, readonly reason: string) {
    super(`move ${index + 1} is blocked: ${reason}`);
    this.name = 'IllegalBoxMoveError';
  }
}

/** What the renderer attaches to the puzzle, beyond the contract. */
export type BoxPuzzleImpl = BoxPuzzle & {
  /** every cell a piece can occupy: the solved cells in `pieces` order (slot i is piece i's home), then the cells only a changed shape uses */
  readonly cells: readonly Vec3[];
  /** rotation index (the `orientation` of an analysis effect) to matrix */
  readonly rotations: readonly Mat3[];
  /** slot of a cell centre, or -1 */
  readonly slotOf: (position: Vec3) => number;
  /** called by the renderer module to supply the renderer factory */
  readonly setRenderer: (factory: (options: PuzzleRendererOptions) => PuzzleRenderer) => void;
};

type Decoded = {readonly position: readonly Vec3[]; readonly rotation: readonly number[]};

/** Builds a shape-shifting cuboid from its mechanism. */
export function createBoxPuzzle(mechanism: BoxMechanismSpec, options: BoxPuzzleOptions = {}): BoxPuzzleImpl {
  const {dims, core} = mechanism;
  if (dims.some(n => !Number.isInteger(n) || n < 2 || n > 12)) throw new RangeError(`box puzzle dimensions must be integers from 2 to 12, got ${dims.join('×')}`);
  if (core.some((n, a) => !Number.isInteger(n) || n < 1 || n > dims[a]! || (dims[a]! - n) % 2 !== 0))
    throw new RangeError(`the core ${core.join('×')} must fit the cuboid ${dims.join('×')} with whole outer layers on both sides`);
  for (const a of [0, 1, 2]) if (!LAYER_NAMES[a]![dims[a]!]) throw new RangeError(`no layer names for ${dims[a]} layers along ${AXIS_LETTER[a]}`);
  const faceLetters = FACES.map(f => f.name);
  if (mechanism.quarterFaces.some(f => !faceLetters.includes(f))) throw new RangeError(`quarter faces must be among ${faceLetters.join(' ')}`);
  const label = dims.join('x');
  const id = options.id ?? label;
  const name = options.name ?? dims.join('×');

  // ---- pieces: one box per outer surface cell or core surface cell (so hidden core bases under outer centres participate in shape-shifting) ----
  const isCoreCell = (p: Vec3) => p.every((v, a) => Math.abs(v) < core[a]! / 2 - EPS);
  const isCoreSurface = (p: Vec3) => isCoreCell(p) && p.some((v, a) => Math.abs(Math.abs(v) - (core[a]! - 1) / 2) < EPS);
  const [xs, ys, zs] = dims.map(layerCoords) as [number[], number[], number[]];
  const facesAt = ([x, y, z]: Vec3): string => {
    const at = (axis: number, v: number) => (Math.abs(v + (dims[axis]! - 1) / 2) < EPS ? FACE_BY_AXIS[axis]![0] : Math.abs(v - (dims[axis]! - 1) / 2) < EPS ? FACE_BY_AXIS[axis]![1] : '');
    return `${at(1, y)}${at(2, z)}${at(0, x)}`;
  };
  const nameAt = (axis: number, v: number) => LAYER_NAMES[axis]![dims[axis]!]![Math.round(v + (dims[axis]! - 1) / 2)]!;
  const pieces: BoxPieceSpec[] = [];
  for (const y of [...ys].reverse()) for (const z of [...zs].reverse()) for (const x of xs) {
    const home: Vec3 = [x, y, z];
    const faces = facesAt(home);
    if (faces.length > 0 || isCoreSurface(home))
      pieces.push(Object.freeze({id: `${nameAt(1, y)}${nameAt(2, z)}${nameAt(0, x)}`, home: Object.freeze(home) as Vec3, size: Object.freeze([1, 1, 1]) as unknown as Vec3, faces}));
  }
  const pieceById: ReadonlyMap<string, BoxPieceSpec> = new Map(pieces.map(p => [p.id, p]));
  const pieceIndex: ReadonlyMap<string, number> = new Map(pieces.map((p, i) => [p.id, i]));
  const families = buildFamilies(mechanism);
  const familyIndex: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(families.map((f, i) => [f.name, i])));
  const n = pieces.length;

  // ---- cells: the solved cells, then every other cell the turns can carry a piece into ----
  const turnMatrix = (f: BoxFamilySpec, turns: number): Mat3 => quarterRotation(f.axisIndex, (turns * f.sign * 4) / f.order);
  const inRange = (f: BoxFamilySpec, p: Vec3) => p[f.axisIndex] > f.range[0] + EPS && p[f.axisIndex] < f.range[1] - EPS;
  const cellsByKey = new Map<number, Vec3>(pieces.map(p => [pack(p.home), p.home]));
  for (const cell of cellsByKey.values())
    for (const f of families) {
      const next = inRange(f, cell) ? applyMat(turnMatrix(f, 1), cell) : cell;
      if (!cellsByKey.has(pack(next))) cellsByKey.set(pack(next), next);
    }
  // newly found cells carry on until none is new (the loop above grows the map it iterates)
  const extra = [...cellsByKey.values()].slice(n).sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0] - b[0]);
  const cells: readonly Vec3[] = Object.freeze([...pieces.map(p => p.home), ...extra]);
  const slotByCell: ReadonlyMap<number, number> = new Map(cells.map((c, i) => [pack(c), i]));
  const slotOf = (p: Vec3) => slotByCell.get(pack(p)) ?? -1;
  const solvedCells = new Set(pieces.map(p => pack(p.home)));

  // ---- state ----
  const solved: PuzzleState = Object.freeze({
    [BOX_ORBIT]: Object.freeze({pieces: Object.freeze(pieces.map(p => pack(p.home))) as number[], orientation: Object.freeze(pieces.map(() => 0)) as number[]}),
  });
  const decode = (state: PuzzleState): Decoded => {
    const data = state[BOX_ORBIT]!;
    return {position: data.pieces.map(unpack), rotation: data.orientation};
  };
  const encode = (position: readonly Vec3[], rotation: readonly number[]): PuzzleState =>
    ({[BOX_ORBIT]: {pieces: position.map(pack), orientation: [...rotation]}});
  const poses = (state: PuzzleState): readonly BoxPose[] => {
    const {position, rotation} = decode(state);
    return position.map((p, i) => ({position: p, rotation: ROTATIONS[rotation[i]!]!}));
  };
  const pose = (state: PuzzleState, pieceId: string): BoxPose => {
    const i = pieceIndex.get(pieceId);
    if (i === undefined) throw new RangeError(`no piece ${pieceId}`);
    return poses(state)[i]!;
  };
  const isCuboid = (state: PuzzleState): boolean => (state[BOX_ORBIT] as OrbitState).pieces.every(c => solvedCells.has(c));
  const statesEqual = (a: PuzzleState, b: PuzzleState): boolean => {
    const x = a[BOX_ORBIT]!, y = b[BOX_ORBIT]!;
    return x.pieces.every((p, i) => p === y.pieces[i]) && x.orientation.every((o, i) => o === y.orientation[i]);
  };

  // ---- bodies and legality ----
  /** The core cell an outer piece leans on: one step toward the core along the axis it sticks out on furthest (x before y before z on a tie). */
  const inward = (p: Vec3): Vec3 => {
    let axis = 0, over = -Infinity;
    for (let a = 0; a < 3; a++) {
      const o = Math.abs(p[a]!) - core[a]! / 2;
      if (o > over + EPS) { over = o; axis = a; }
    }
    const next = [...p] as unknown as [number, number, number];
    next[axis] = clean(Math.sign(p[axis]!) * (core[axis]! / 2 - 0.5));
    return next;
  };
  /** The outer layers of the solved shape (the end slabs of every axis with outer pieces); one stands alone only once all its cells are filled. */
  const slabs = ([0, 1, 2] as const).flatMap(axis =>
    dims[axis]! > core[axis]! ? ([-1, 1] as const).map(side => ({axis, coord: clean(side * (dims[axis]! - 1) / 2), count: pieces.filter(p => Math.abs(p.home[axis]! - side * (dims[axis]! - 1) / 2) < EPS).length})) : []);
  const worldHalf = (rotation: number, size: Vec3): Vec3 => {
    const m = ROTATIONS[rotation]!;
    return [0, 1, 2].map(a => Math.abs(m[a]![0]!) * size[0] / 2 + Math.abs(m[a]![1]!) * size[1] / 2 + Math.abs(m[a]![2]!) * size[2] / 2) as unknown as Vec3;
  };

  /** Piece-index groups that turn as one: a piece of a complete outer layer alone; every other outer piece with the core piece it leans on. */
  function bodiesOf(position: readonly Vec3[]): number[][] {
    const complete = slabs.map(s => position.filter(p => Math.abs(p[s.axis]! - s.coord) < EPS).length === s.count);
    const at = new Map(position.map((p, i) => [pack(p), i]));
    const owner = position.map((_, i) => i);
    position.forEach((p, i) => {
      if (isCoreCell(p)) return;
      if (slabs.some((s, k) => complete[k] && Math.abs(p[s.axis]! - s.coord) < EPS)) return;
      const lean = at.get(pack(inward(p)));
      if (lean !== undefined) owner[i] = lean;
    });
    const root = (i: number): number => { let o = i; for (let k = 0; k < n && owner[o] !== o; k++) o = owner[o]!; return o; };
    const groups = new Map<number, number[]>();
    position.forEach((_, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), i]));
    return [...groups.values()];
  }

  const checkMove = (state: PuzzleState, move: Move): BoxMoveCheck => {
    const spec = families[move.family];
    if (!spec) throw new RangeError(`unknown family ${move.family}`);
    if (move.amount === 0) return {ok: true};
    const {position, rotation} = decode(state);
    const groups = bodiesOf(position);
    const blocked: BlockedCut[] = [];
    for (const offset of spec.range.filter(Number.isFinite)) {
      const split = groups.filter(body => {
        const lo = Math.min(...body.map(i => position[i]![spec.axisIndex]! - worldHalf(rotation[i]!, pieces[i]!.size)[spec.axisIndex]!));
        const hi = Math.max(...body.map(i => position[i]![spec.axisIndex]! + worldHalf(rotation[i]!, pieces[i]!.size)[spec.axisIndex]!));
        return lo < offset - EPS && hi > offset + EPS;
      });
      if (split.length > 0) blocked.push({plane: {axisIndex: spec.axisIndex, offset}, split: split.flat().map(i => pieces[i]!.id).sort()});
    }
    if (blocked.length === 0) return {ok: true};
    const first = blocked[0]!;
    return {
      ok: false,
      reason: `${spec.id} cannot turn: its cut at ${AXIS_LETTER[first.plane.axisIndex]} = ${first.plane.offset} would split ${first.split.join(' ')}`,
      blocked,
    };
  };

  const applyOne = (state: PuzzleState, move: Move): PuzzleState => {
    const spec = families[move.family];
    if (!spec) throw new RangeError(`unknown family ${move.family}`);
    const turns = turnCount(move, spec.order);
    if (turns === 0) return state;
    const matrix = turnMatrix(spec, turns);
    const r = rotationIndex(matrix);
    const {position, rotation} = decode(state);
    const inside = position.map(p => inRange(spec, p));
    return encode(position.map((p, i) => (inside[i] ? applyMat(matrix, p) : p)), rotation.map((o, i) => (inside[i] ? ROTATION_PRODUCT[r]![o]! : o)));
  };
  const applyMove = (state: PuzzleState, move: Move): PuzzleState => {
    const c = checkMove(state, move);
    if (!c.ok) throw new IllegalBoxMoveError(0, move, c.reason);
    return applyOne(state, move);
  };
  const applyMoves = (state: PuzzleState, moves: readonly Move[]): PuzzleState => {
    let cur = state;
    moves.forEach((move, index) => {
      const c = checkMove(cur, move);
      if (!c.ok) throw new IllegalBoxMoveError(index, move, c.reason);
      cur = applyOne(cur, move);
    });
    return cur;
  };

  // ---- analysis ----
  /**
   * What a piece is called in the state's shape: in cuboid shape a left or right piece of the core is a wing edge, a middle one of the core a
   * face centre, and an outer piece a corner (3 faces) or edge (2 faces); out of shape the core acts like a smaller cuboid whose left and
   * right pieces are corners and whose middle pieces are edges, and outer pieces keep their name.
   */
  const homeKind = (piece: BoxPieceSpec, cuboid: boolean): string => {
    const outer = !isCoreCell(piece.home);
    if (outer) return piece.faces.length >= 3 ? 'corner' : piece.faces.length === 2 ? 'edge' : 'face center';
    const onSide = piece.faces.length >= 2;
    return cuboid ? (onSide ? 'wing edge' : 'face center') : onSide ? 'corner' : 'edge';
  };
  const analyzeEffect = (state: PuzzleState): PuzzleAnalysis => {
    const {position, rotation} = decode(state);
    const cuboid = isCuboid(state);
    const affected: PuzzlePieceEffect[] = [];
    const next = new Map<number, number>(); // home slot -> current slot of the piece that left it
    position.forEach((p, i) => {
      const slot = slotOf(p);
      const moved = slot !== i;
      if (!moved && rotation[i] === 0) return;
      if (moved) next.set(i, slot);
      affected.push({
        id: pieces[i]!.id, orbit: BOX_ORBIT, kind: homeKind(pieces[i]!, cuboid), index: i, slot, moved, orientation: rotation[i]!,
        change: moved ? 'moved' : 'turned',
      });
    });
    // Paths of moved pieces, as in a permutation: `a → b` when the piece from cell `a` now sits in `b`. A path that ends in a cell the solved
    // shape does not have starts at an emptied solved cell (its last step does not close), a closed path is an ordinary cycle.
    const cycles: PuzzleCycle[] = [];
    const seen = new Set<number>();
    const landed = new Set(next.values());
    const follow = (start: number) => {
      const path: number[] = [];
      for (let at: number | undefined = start; at !== undefined && !seen.has(at); at = next.get(at)) { seen.add(at); path.push(at); }
      if (path.length < 2) return;
      cycles.push(path[path.length - 1]! >= n ? {orbit: BOX_ORBIT, cycle: path, open: true} : {orbit: BOX_ORBIT, cycle: path});
    };
    for (const start of [...next.keys()].sort((a, b) => a - b)) if (!landed.has(start)) follow(start);
    for (const start of [...next.keys()].sort((a, b) => a - b)) follow(start);
    return {identity: affected.length === 0, cycles, affected, orientationChanges: []};
  };

  // ---- simplification ----
  const simplifier = createLegalSimplifier({
    families, solved, checkMove: (state, move): MoveCheck => checkMove(state, move), applyUnchecked: applyOne, statesEqual,
  });

  // ---- view-relative moves: conjugation through the symmetries of the shape (turn the puzzle half way round y, or flip it over) ----
  const homeCoords = (axis: number) => layerCoords(dims[axis]!);
  const layersOf = (f: BoxFamilySpec) => homeCoords(f.axisIndex).filter(v => v > f.range[0] + EPS && v < f.range[1] - EPS);
  const symFamilies = families.map(f => ({...f, layers: layersOf(f)}));
  const mapper = createViewMapper(symFamilies, 'auto');
  const mirrorPlanes = createMirrorPlanes(symFamilies);

  // ---- stickers ----
  const describeSticker = (stickerId: string): StickerMeta | null => {
    const at = stickerId.lastIndexOf('/');
    if (at < 0) return null;
    const pieceId = stickerId.slice(0, at), face = stickerId.slice(at + 1);
    const piece = pieceById.get(pieceId);
    if (!piece || face.length !== 1 || !piece.faces.includes(face)) return null;
    return {id: stickerId, pieceId, face, colorHex: hexColor(BOX_STICKER_COLORS[face] ?? 0xcccccc), ariaLabel: `${face} sticker of the ${pieceId} piece`};
  };

  // ---- definition ----
  const legalMoves: readonly LegalMove[] = Object.freeze(families.flatMap((spec, family): LegalMove[] =>
    spec.order === 4
      ? [
          {id: spec.id, description: spec.description, family, amount: 1, order: 4},
          {id: `${spec.id}2`, description: spec.description.replace('90°', '180°'), family, amount: 2, order: 4},
        ]
      : [{id: spec.id, description: spec.description, family, amount: 1, order: 2}]));
  const defaultPrimitives: readonly Primitive[] = Object.freeze(families.map(spec => ({symbol: spec.name, move: spec.id})));
  let rendererFactory: ((o: PuzzleRendererOptions) => PuzzleRenderer) | undefined;
  const sequence = options.thumbnailSequence ?? "L Uw L' Uw";

  const definition: PuzzleDefinition & {readonly checkMove: (state: PuzzleState, move: Move) => MoveCheck} = Object.freeze({
    id,
    name,
    category: 'cuboids' as const,
    defaultWorkspaceName: `my ${name}`,
    defaultBackground: options.background ?? '#eaf6ee',
    defaultStickerColors: BOX_STICKER_COLORS,
    defaultView: 'iso-ufr',
    views: CUBOID_VIEWS,
    legalMoves,
    defaultPrimitives,
    thumbnailSequence: sequence,
    heroSequence: options.heroSequence ?? sequence,
    solvedState: () => solved,
    applyMoves,
    applyMovesUnchecked: (state: PuzzleState, moves: readonly Move[]) => moves.reduce(applyOne, state),
    checkMove: (state: PuzzleState, move: Move): MoveCheck => {
      const c = checkMove(state, move);
      return c.ok ? c : {ok: false, reason: c.reason};
    },
    analyzeEffect,
    simplifyMoves: simplifier.simplify,
    familyOrder: (family: number) => families[family]?.order ?? 4,
    describeSticker,
    mapMoveForView: mapper.map,
    unmapMoveForView: mapper.unmap,
    mirrorPlanes,
    createRenderer: (o: PuzzleRendererOptions) => {
      if (!rendererFactory) throw new Error(`no renderer registered for ${id}`);
      return rendererFactory(o);
    },
    familyCount: families.length,
  });

  return {
    mechanism,
    definition,
    pieces: Object.freeze(pieces),
    pieceById,
    families: Object.freeze(families),
    familyIndex,
    solved,
    poses,
    pose,
    isCuboid,
    checkMove,
    applyMove,
    applyMoves,
    statesEqual,
    analyzeEffect,
    simplify: simplifier.simplify,
    cells,
    rotations: ROTATIONS,
    slotOf,
    setRenderer: factory => { rendererFactory = factory; },
  };
}

/** The fisher/mf8 2×3×4, held upright: the 4 along y, 2×3 faces up and down, 3×4 faces front and back. */
export const BOX_2X3X4: BoxPuzzleImpl = createBoxPuzzle(MECHANISM_2X3X4, {id: '2x3x4', name: '2×3×4', background: '#eaf6ee', thumbnailSequence: "L Uw L' Uw", heroSequence: 'L F'});

/** The TomZ/mf8 3×4×5, held upright: the 5 along y, 3×4 faces up and down, 3×5 faces left and right, 4×5 faces front and back. */
export const BOX_3X4X5: BoxPuzzleImpl = createBoxPuzzle(MECHANISM_3X4X5, {id: '3x4x5', name: '3×4×5', background: '#eaf6ee', thumbnailSequence: "L Uw L' Uw", heroSequence: "L 2R' F"});
