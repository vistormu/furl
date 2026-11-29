// Simplification helpers over `simplify-generic.ts` for orbit-based puzzles.
import type {MoveCheck, PuzzleState} from './puzzles.ts';
import type {Move} from './sequence-types.ts';
import {simplifyWithSpec, type SimplifySpec} from './simplify-generic.ts';

/** The facts about a family that simplification needs. */
export type SimplifyFamily = {
  readonly order: number;
  /** commutation axis: families on the same axis commute */
  readonly axisIndex: number;
};

/** Spec for `simplifyWithSpec` from a family table. Families outside the table merge by order 4 and commute with nothing. */
export const familySimplifySpec = (families: readonly SimplifyFamily[]): SimplifySpec => ({
  order: family => families[family]?.order ?? 4,
  axis: family => families[family]?.axisIndex ?? -1,
});

/** Simplifier of a puzzle whose turns are always legal: same-family merging plus same-axis commutation. */
export const createSimplifier = (families: readonly SimplifyFamily[]) => {
  const spec = familySimplifySpec(families);
  return (moves: readonly Move[]): Move[] => simplifyWithSpec(moves, spec);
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
  readonly simplify: (moves: readonly Move[]) => Move[];
};

/**
 * Legality-preserving simplification for bandaged puzzles (turns legal only in some states). The result has the same final state
 * and, step by step, the same legality as the input played from solved. Turns about one axis commute exactly, so the commuting
 * reduction is tried first and only accepted when its result is playable from solved and lands on the same state; otherwise only
 * adjacent same-family turns are merged (merging them never changes what later turns see). A sequence that is not playable from
 * solved is returned unchanged.
 */
export function createLegalSimplifier(config: LegalSimplifierConfig): LegalSimplifier {
  const {families, solved, checkMove, applyUnchecked} = config;
  const equal = config.statesEqual ?? orbitStatesEqual;
  const commuting = familySimplifySpec(families);
  const mergeOnly: SimplifySpec = {order: commuting.order, axis: family => family};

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
  const simplify = (moves: readonly Move[]): Move[] => {
    if (firstBlocked(moves, solved)) return moves.slice();
    const target = applyAll(solved, moves);
    for (const spec of [commuting, mergeOnly]) {
      const candidate = simplifyWithSpec(moves, spec);
      if (!firstBlocked(candidate, solved) && equal(applyAll(solved, candidate), target)) return candidate;
    }
    return moves.slice();
  };
  return {firstBlocked, applyAll, simplify};
}
