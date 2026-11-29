// Exact 3×3×3 state (26 pieces) and final-effect analysis. State transitions run in the proven bend module.
import {items, puzzle3x3, type Data} from './bend.ts';
import type {Move} from './sequence-types.ts';

export type Orbit = 'CORNERS' | 'EDGES' | 'CENTERS';
export const ORBITS: readonly Orbit[] = ['CORNERS', 'EDGES', 'CENTERS'];
const COUNTS: Record<Orbit, number> = {CORNERS: 8, EDGES: 12, CENTERS: 6};
/** orientation modulus: corners mod 3, edges mod 2, centers mod 4 */
export const ORIENTATION_WIDTH: Record<Orbit, number> = {CORNERS: 3, EDGES: 2, CENTERS: 4};
const SLOTS: Record<Orbit, readonly string[]> = {
  CORNERS: ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'],
  EDGES: ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'],
  CENTERS: ['U', 'L', 'F', 'R', 'B', 'D'],
};
const KIND: Record<Orbit, PieceKind> = {CORNERS: 'corner', EDGES: 'edge', CENTERS: 'center'};

export type PieceKind = 'corner' | 'edge' | 'center';
export type PieceId = `${Orbit}:${number}`;
export type PieceInfo = {
  readonly id: PieceId;
  readonly orbit: Orbit;
  readonly kind: PieceKind;
  readonly index: number;
  /** solved coordinates, each in {-1, 0, 1}: x right, y up, z toward the front face */
  readonly coordinates: readonly [number, number, number];
  /** solved face letters, e.g. `UFR`, `UF`, `U` */
  readonly faces: string;
};

const NORMAL: Record<string, readonly [number, number, number]> = {U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1]};
/** metadata for all 26 pieces in the order corners, edges, centers; also indexable by `PIECE_INDEX` */
export const PIECES_3X3: readonly PieceInfo[] = Object.freeze(
  ORBITS.flatMap(orbit =>
    SLOTS[orbit].map((faces, index): PieceInfo => ({
      id: `${orbit}:${index}`,
      orbit,
      kind: KIND[orbit],
      index,
      faces,
      coordinates: Object.freeze([...faces].reduce<[number, number, number]>((sum, c) => [sum[0] + NORMAL[c]![0], sum[1] + NORMAL[c]![1], sum[2] + NORMAL[c]![2]], [0, 0, 0])) as [number, number, number],
    })),
  ),
);
export const PIECE_BY_ID: ReadonlyMap<PieceId, PieceInfo> = new Map(PIECES_3X3.map(piece => [piece.id, piece]));

/**
 * Per orbit: `pieces[position]` is the id of the piece currently at slot `position`, and `orientation[position]` is that
 * piece's orientation delta (corners 0..2, edges 0..1, centers 0..3) relative to the solved frame. Same convention as cubing.js.
 */
export type OrbitState = {readonly pieces: readonly number[]; readonly orientation: readonly number[]};
export type CubeState3x3 = Readonly<Record<Orbit, OrbitState>>;

const identity = (n: number) => Array.from({length: n}, (_, i) => i);
export const SOLVED_3X3: CubeState3x3 = Object.freeze({
  CORNERS: Object.freeze({pieces: identity(8), orientation: Array<number>(8).fill(0)}),
  EDGES: Object.freeze({pieces: identity(12), orientation: Array<number>(12).fill(0)}),
  CENTERS: Object.freeze({pieces: identity(6), orientation: Array<number>(6).fill(0)}),
});

const prefix = (orbit: Orbit) => (orbit === 'CENTERS' ? 'm' : orbit[0]!.toLowerCase());
const field = (orbit: Orbit, i: number, j: number) => `${prefix(orbit)}${i}s${j}`;

export function validateState(state: CubeState3x3): CubeState3x3 {
  for (const orbit of ORBITS) {
    const data = state?.[orbit];
    const n = COUNTS[orbit];
    if (!data || data.pieces.length !== n || data.orientation.length !== n) throw new RangeError(`invalid ${orbit} state`);
    if (new Set(data.pieces).size !== n || data.pieces.some(p => !Number.isInteger(p) || p < 0 || p >= n)) throw new RangeError(`invalid ${orbit} permutation`);
    if (data.orientation.some(t => !Number.isInteger(t) || t < 0 || t >= ORIENTATION_WIDTH[orbit])) throw new RangeError(`invalid ${orbit} orientation`);
  }
  return state;
}

function encode(state: CubeState3x3): Data {
  const raw: Data = {$: 'CubeState'};
  for (const orbit of ORBITS)
    for (let i = 0; i < COUNTS[orbit]; i++)
      for (let j = 0; j < ORIENTATION_WIDTH[orbit]; j++)
        raw[field(orbit, i, j)] = state[orbit].pieces[i]! * 4 + ((j - state[orbit].orientation[i]! + ORIENTATION_WIDTH[orbit]) % ORIENTATION_WIDTH[orbit]);
  return raw;
}

function decode(raw: Data): CubeState3x3 {
  if (raw.$ !== 'CubeState') throw new Error('invalid bend constructor');
  const result = {} as Record<Orbit, OrbitState>;
  for (const orbit of ORBITS) {
    const n = ORIENTATION_WIDTH[orbit];
    const pieces: number[] = [];
    const orientation: number[] = [];
    for (let i = 0; i < COUNTS[orbit]; i++) {
      const tokens = Array.from({length: n}, (_, j) => raw[field(orbit, i, j)] as number);
      const id = Math.floor(tokens[0]! / 4);
      const twist = tokens.findIndex(v => v % 4 === 0);
      if (tokens.some(v => !Number.isInteger(v) || v < 0 || Math.floor(v / 4) !== id)) throw new Error('inconsistent piece identity');
      if (twist < 0 || tokens.some((v, j) => v % 4 !== (j - twist + n) % n)) throw new Error('inconsistent piece orientation');
      pieces.push(id);
      orientation.push(twist);
    }
    result[orbit] = {pieces, orientation};
  }
  return validateState(result);
}

function step(raw: Data, move: Move): Data {
  if (!Number.isSafeInteger(move.family) || move.family < 0 || !Number.isSafeInteger(move.amount) || move.amount < 0 || move.amount > 1_000_000 || typeof move.reversed !== 'boolean')
    throw new RangeError('invalid primitive move');
  const result = puzzle3x3.apply!({$: 'Primitive', family: move.family, amount: move.amount, reversed: move.reversed}, raw);
  if (result.$ !== 'AppliedMove') throw new RangeError(`unsupported 3×3×3 family ${move.family}`);
  return result.state as Data;
}

/** Applies turns in order. Amounts are interpreted modulo four by the puzzle; `reversed` inverts the turn. */
export function applyMoves(state: CubeState3x3, moves: readonly Move[]): CubeState3x3 {
  if (moves.length === 0) return validateState(state);
  let raw = encode(validateState(state));
  for (const move of moves) raw = step(raw, move);
  return decode(raw);
}
export const applyMove = (state: CubeState3x3, move: Move): CubeState3x3 => applyMoves(state, [move]);

export function statesEqual(a: CubeState3x3, b: CubeState3x3): boolean {
  return ORBITS.every(o => a[o].pieces.every((p, i) => p === b[o].pieces[i]) && a[o].orientation.every((t, i) => t === b[o].orientation[i]));
}

export type OrientationChange = 'none' | 'twist-cw' | 'twist-ccw' | 'flip' | 'quarter-cw' | 'half' | 'quarter-ccw';
export type PieceEffect = {
  readonly id: PieceId;
  readonly orbit: Orbit;
  readonly kind: PieceKind;
  /** the piece's solved slot index (its identity within the orbit) */
  readonly index: number;
  /** slot index where the piece ends */
  readonly slot: number;
  readonly moved: boolean;
  /** orientation delta modulo the orbit's width; 0 means unchanged */
  readonly orientation: number;
  readonly change: OrientationChange;
};
/** Directed cycle of piece indices within one orbit: the piece in slot a_i ends in slot a_(i+1), the last in slot a_0. */
export type PieceCycle = readonly number[];
export type CycleAnalysis = {
  /** true when the state equals solved */
  readonly identity: boolean;
  /** all non-trivial cycles across all orbits (used by puzzle-agnostic analytics) */
  readonly cycles: ReadonlyArray<{readonly orbit: Orbit; readonly cycle: PieceCycle}>;
  readonly corners: readonly PieceCycle[];
  readonly edges: readonly PieceCycle[];
  readonly centers: readonly PieceCycle[];
  /** every piece that moved or changed orientation; restored pieces are excluded */
  readonly affected: readonly PieceEffect[];
  /** affected pieces with a nonzero orientation change, including pieces that stay in place */
  readonly orientationChanges: readonly PieceEffect[];
};

const CHANGE: Record<Orbit, readonly OrientationChange[]> = {
  CORNERS: ['none', 'twist-cw', 'twist-ccw'],
  EDGES: ['none', 'flip'],
  CENTERS: ['none', 'quarter-cw', 'half', 'quarter-ccw'],
};

const toEffect = (orbit: Orbit) => (raw: unknown): PieceEffect => {
  const e = raw as Data;
  const index = e.piece as number;
  const orientation = e.twist as number;
  return {id: `${orbit}:${index}`, orbit, kind: KIND[orbit], index, slot: e.slot as number, moved: e.moved as boolean, orientation, change: CHANGE[orbit][orientation]!};
};

/** Final effect relative to solved, computed by bend (`analyze` in puzzle.bend / slots.bend); restored pieces are excluded. */
export function analyzeEffect(state: CubeState3x3): CycleAnalysis {
  const analysis = puzzle3x3.analyze!(encode(validateState(state)));
  const orbit = (name: Orbit, key: string) => {
    const o = analysis[key] as Data;
    return {
      cycles: items(o.cycles as Data, 'Cycles').map(c => items(c as Data, 'Nats') as number[]),
      affected: items(o.effects as Data, 'Effects').map(toEffect(name)),
      changes: items(o.changes as Data, 'Effects').map(toEffect(name)),
    };
  };
  const corners = orbit('CORNERS', 'corners'), edges = orbit('EDGES', 'edges'), centers = orbit('CENTERS', 'centers');
  const affected = [...corners.affected, ...edges.affected, ...centers.affected];
  return {
    identity: affected.length === 0,
    cycles: [
      ...corners.cycles.map(cycle => ({orbit: 'CORNERS' as const, cycle})),
      ...edges.cycles.map(cycle => ({orbit: 'EDGES' as const, cycle})),
      ...centers.cycles.map(cycle => ({orbit: 'CENTERS' as const, cycle})),
    ],
    corners: corners.cycles,
    edges: edges.cycles,
    centers: centers.cycles,
    affected,
    orientationChanges: [...corners.changes, ...edges.changes, ...centers.changes],
  };
}
