// Public boundary of the box-piece model for shape-shifting cuboids (issue 0014). Types and signatures only: the behavior is described in
// docs/shape-shifting.md and frozen by tests/unit/boxPieceLaws.test.ts. `src/domain/boxPuzzle.ts` implements it.
//
// It plugs into the same conventions as `puzzleMixup3x3.ts` and `cuboidPuzzle.ts`: a `PuzzleDefinition` with `checkMove`, plus
// `applyMove`/`applyMoves` that throw on a blocked turn, `statesEqual`, `analyzeEffect` and a legality-preserving `simplify`.
import type {MoveCheck, PuzzleAnalysis, PuzzleDefinition, PuzzleState} from './puzzles.ts';
import type {Vec3} from './rigid.ts';
import type {Move} from './sequence-types.ts';

/** A proper rotation as three integer rows: `rotation · v` turns a vector `v` given in the piece's home frame into world axes. */
export type Mat3 = readonly [Vec3, Vec3, Vec3];

/**
 * One physical piece. Coordinates are in cubie units, centred on the puzzle: x left to right, y bottom to top, z back to front.
 * `id` names the home cell as layer letters `y z x`: y in `U u d D` (top to bottom), z in `F B`, x in `L M R` (so `UFL` is the top front left
 * corner and `dBM` the back middle piece of the second layer from the bottom).
 */
export type BoxPieceSpec = {
  readonly id: string;
  /** centre of the piece in the solved state */
  readonly home: Vec3;
  /** edge lengths of the piece's box in its home frame (every 2×3×4 piece is 1×1×1) */
  readonly size: Vec3;
  /** outer faces carrying stickers in the solved state, as letters from `U D L R F B` */
  readonly faces: string;
};

/** Where a piece is: its centre and its rotation relative to its home frame. */
export type BoxPose = {readonly position: Vec3; readonly rotation: Mat3};

/** A turn family. A base turn rotates every piece whose centre lies strictly inside `range` along `axisVec`. */
export type BoxFamilySpec = {
  /** primitive symbol: `U`, `R`, `Rw`, `2R`, `E`, `x`, ... (layer notation of docs/language.md) */
  readonly name: string;
  /** legal-move id of one base turn: the name for quarter-turn families, the name plus `2` for half-turn families */
  readonly id: string;
  readonly description: string;
  readonly axisIndex: 0 | 1 | 2;
  readonly axisVec: Vec3;
  /** signed axis direction used for view-relative conjugation (as in `CuboidFamilySpec`) */
  readonly orientVec: Vec3;
  readonly group: 'face' | 'wide' | 'inner' | 'slice' | 'rotation';
  /** open interval of centre coordinates along `axisVec` that the turn carries; its finite ends are the cut planes */
  readonly range: readonly [number, number];
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one base turn */
  readonly sign: 1 | -1;
  /** 4 for 90° base turns, 2 for 180° base turns */
  readonly order: 2 | 4;
};

/** A cut plane: the points whose coordinate on `axisIndex` equals `offset`. */
export type CutPlane = {readonly axisIndex: 0 | 1 | 2; readonly offset: number};

/** A cut plane that would split at least one body, with every piece of every body it crosses (ids sorted). */
export type BlockedCut = {readonly plane: CutPlane; readonly split: readonly string[]};

/** `MoveCheck` with the cuts that block the turn. */
export type BoxMoveCheck = {readonly ok: true} | {readonly ok: false; readonly reason: string; readonly blocked: readonly BlockedCut[]};

/**
 * Mechanism of a shape-shifting cuboid.
 * - `dims`: cubies along x, y, z in the solved shape.
 * - `core`: cubies along x, y, z of the centred core block that keeps its shape; every other piece is an outer piece.
 * - `quarterFaces`: outer faces that turn by quarter turns (they change the shape).
 * - `quarterFamilies`: optional extra families (such as inner/wide layers parallel to `quarterFaces`, e.g. `2L`, `2R`, `Lw`, `Rw` on 3×4×5) that also turn by quarter turns; every other family turns by half turns.
 */
export type BoxMechanismSpec = {
  readonly dims: readonly [number, number, number];
  readonly core: readonly [number, number, number];
  readonly quarterFaces: readonly string[];
  readonly quarterFamilies?: readonly string[];
};

export type BoxPuzzleOptions = {
  readonly id?: string;
  readonly name?: string;
  readonly background?: string;
  readonly thumbnailSequence?: string;
  readonly heroSequence?: string;
};

/** Thrown by `applyMove`/`applyMoves` on a blocked turn; `index` is the step in the list (0 for `applyMove`). */
export type IllegalBoxMoveErrorShape = RangeError & {readonly index: number; readonly move: Move; readonly reason: string};

export type BoxPuzzle = {
  readonly mechanism: BoxMechanismSpec;
  /** `checkMove` is `checkMove` below, narrowed to `MoveCheck` */
  readonly definition: PuzzleDefinition & {readonly checkMove: (state: PuzzleState, move: Move) => MoveCheck};
  readonly pieces: readonly BoxPieceSpec[];
  readonly pieceById: ReadonlyMap<string, BoxPieceSpec>;
  readonly families: readonly BoxFamilySpec[];
  /** family index by `name` */
  readonly familyIndex: Readonly<Record<string, number>>;
  /** the state is opaque finite integer data inside `PuzzleState`; read it only through `poses` */
  readonly solved: PuzzleState;
  /** every piece's pose, in `pieces` order */
  readonly poses: (state: PuzzleState) => readonly BoxPose[];
  readonly pose: (state: PuzzleState, pieceId: string) => BoxPose;
  /** true when the occupied cells are exactly the solved shape's cells */
  readonly isCuboid: (state: PuzzleState) => boolean;
  readonly checkMove: (state: PuzzleState, move: Move) => BoxMoveCheck;
  /** throws an `IllegalBoxMoveErrorShape` when the turn is blocked */
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  /** throws an `IllegalBoxMoveErrorShape` at the first blocked turn */
  readonly applyMoves: (state: PuzzleState, moves: readonly Move[]) => PuzzleState;
  /** same pose for every piece (pieces are compared by identity, not by colour) */
  readonly statesEqual: (a: PuzzleState, b: PuzzleState) => boolean;
  /** `identity` and `affected` (by piece id) are frozen; cycles over cells of different shapes are not yet specified */
  readonly analyzeEffect: (state: PuzzleState) => PuzzleAnalysis;
  /** every intermediate turn of the result stays legal from the solved state when the input does */
  readonly simplify: (moves: readonly Move[]) => Move[];
};

export type CreateBoxPuzzle = (mechanism: BoxMechanismSpec, options?: BoxPuzzleOptions) => BoxPuzzle;

/**
 * Mechanism of the fisher/mf8 2×3×4, held with the 4-long axis vertical: 2×3 faces up and down (half turns only), 2×4 faces left and right
 * (the quarter turns that change the shape), 3×4 faces front and back. This is jaap's hold turned a quarter about z (his +x is our +y).
 */
export const MECHANISM_2X3X4: BoxMechanismSpec = Object.freeze({dims: [3, 4, 2] as const, core: [3, 2, 2] as const, quarterFaces: Object.freeze(['L', 'R'])});

/**
 * Mechanism of the TomZ/mf8 3×4×5, held upright: the 5 along y, 3×4 faces up and down (half turns only), 3×5 faces left and right
 * (with all four layers along x — L, R, 2L, 2R, plus wide Lw, Rw — turning by quarter turns around the 3×3×4 core), 4×5 faces front and back.
 * This is jaap's hold turned a quarter about z (his +x is our +y).
 */
export const MECHANISM_3X4X5: BoxMechanismSpec = Object.freeze({
  dims: [4, 5, 3] as const,
  core: [4, 3, 3] as const,
  quarterFaces: Object.freeze(['L', 'R']),
  quarterFamilies: Object.freeze(['2L', '2R', 'Lw', 'Rw']),
});
