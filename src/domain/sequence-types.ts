import {core, fromBendMoves, toBendMoves} from './bend.ts';
import {CUBE_3X3_FAMILIES} from './catalog.ts';

/** One primitive turn: a puzzle family index, an unreduced amount, and a direction flag. */
export type Move = {readonly family: number; readonly amount: number; readonly reversed: boolean};

/** Agreed resource budgets (docs/acceptance.md item 19). Exceeding any returns a typed error. */
export const BUDGETS = Object.freeze({
  /** UTF-16 code units per sequence expression. */
  expressionUnits: 32_768,
  /** nesting depth of groups/brackets, and resolution/expansion depth. */
  nestingLevels: 128,
  /** largest repetition count accepted by one operator. */
  repetitionCount: 10_000,
  /** largest number of expanded primitive turns. */
  expandedTurns: 10_000,
  /** local definitions per sequence. */
  localDefinitions: 100,
  /** local definitions plus library bindings per sequence. */
  bindings: 200,
});

export type PrimitiveCatalog = Readonly<Record<string, number>>;

export function formatMove(move: Move, families: readonly string[] = CUBE_3X3_FAMILIES): string {
  const name = families[move.family];
  if (name === undefined) throw new RangeError(`unknown family index ${move.family}`);
  return `${name}${move.amount === 1 ? '' : move.amount}${move.reversed ? "'" : ''}`;
}

export function formatMoves(moves: readonly Move[], families: readonly string[] = CUBE_3X3_FAMILIES): string {
  return moves.map(move => formatMove(move, families)).join(' ');
}

/** Reverses the expanded turn list and inverts every turn (bend `invert_words`, proved equal to its specification). */
export function invertMoves(moves: readonly Move[]): Move[] {
  return fromBendMoves(core.invert_words!(toBendMoves(moves)));
}
