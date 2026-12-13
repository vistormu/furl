import type {MoveCheck, PuzzleState} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {createAlgebraicSimplifier, type RewriteGuard, type SimplifyMode, type SimplifySpec} from './simplify-generic.ts';
import type {SimplifyFamily} from './simplify-geometry.ts';
export type {SimplifyFamily};

/** Spec for `simplifyWithSpec` from a family table. Families outside the table merge by order 4 and commute with nothing. */
export const familySimplifySpec = (families: readonly SimplifyFamily[]): SimplifySpec => ({
  order: family => families[family]?.order ?? 4,
  axis: family => families[family]?.axisIndex ?? -1,
});

export const createSimplifier = (families: readonly SimplifyFamily[]) => {
  const simplify = createAlgebraicSimplifier(families);
  return (moves: readonly Move[], mode?: SimplifyMode): Move[] => simplify(moves, mode);
};

/** Whether two states of the same orbits are identical. */
export const orbitStatesEqual = (a: PuzzleState, b: PuzzleState): boolean =>
  Object.keys(a).every(o => a[o]!.pieces.every((p, i) => p === b[o]!.pieces[i]) && a[o]!.orientation.every((t, i) => t === b[o]!.orientation[i]));

export type LegalSimplifierConfig = {
  readonly families: readonly SimplifyFamily[];
  readonly solved: PuzzleState;
  /** state-dependent legality of one turn */
  readonly checkMove: (state: PuzzleState, move: Move) => MoveCheck;
  /** applies one turn without checking its legality */
  readonly applyUnchecked: (state: PuzzleState, move: Move) => PuzzleState;
  readonly statesEqual?: (a: PuzzleState, b: PuzzleState) => boolean;
};

export type LegalSimplifier = {
  /** First blocked turn of a sequence from `start`, or null when all of it can be turned. */
  readonly firstBlocked: (moves: readonly Move[], start: PuzzleState) => {index: number; reason: string} | null;
  /** Applies every turn without legality checks. */
  readonly applyAll: (state: PuzzleState, moves: readonly Move[]) => PuzzleState;
  readonly simplify: (moves: readonly Move[], mode?: SimplifyMode, start?: PuzzleState) => Move[];
};

/** Accept a rewrite only when every turn is legal and its exact endpoint matches. */
export function createLegalSimplifier(config: LegalSimplifierConfig): LegalSimplifier {
  const {families, solved, checkMove, applyUnchecked} = config;
  const equal = config.statesEqual ?? orbitStatesEqual;
  const algebra = createAlgebraicSimplifier(families);

  const applyAll = (state: PuzzleState, moves: readonly Move[]) => moves.reduce(applyUnchecked, state);
  const firstBlocked = (moves: readonly Move[], start: PuzzleState) => {
    let cur = start;
    for (let index = 0; index < moves.length; index++) {
      const check = checkMove(cur, moves[index]!);
      if (!check.ok) return {index, reason: check.reason};
      cur = applyUnchecked(cur, moves[index]!);
    }
    return null;
  };
  const simplify: LegalSimplifier["simplify"] = (moves, mode, start = solved) => {
    if (firstBlocked(moves, start)) return moves.slice();
    const guard: RewriteGuard = input => {
      const prefix = [start];
      const stateAt = (index: number) => {
        while (prefix.length <= index) prefix.push(applyUnchecked(prefix.at(-1)!, input[prefix.length - 1]!));
        return prefix[index]!;
      };
      return (from, to, replacement) => {
        let state = stateAt(from);
        for (const move of replacement) {
          if (!checkMove(state, move).ok) return false;
          state = applyUnchecked(state, move);
        }
        return equal(state, stateAt(to));
      };
    };
    return algebra(moves, mode, guard);
  };
  return {firstBlocked, applyAll, simplify};
}
