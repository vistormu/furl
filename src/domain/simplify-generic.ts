// Puzzle-agnostic algebraic move simplifier: merges/cancels same-family turns modulo each family's order
// and canonically reorders turns whose families share a commuting axis.
import type {Move} from './sequence-types.ts';

export type SimplifySpec = {
  /** Move order of `family` (e.g. 4 for 90° turns, 2 for 180° turns, 5 for pentagonal turns). */
  readonly order: (family: number) => number;
  /** Commutation group id for `family` (families with the same non-negative axis id commute; negative means commutes with nothing else). */
  readonly axis: (family: number) => number;
};

/** Signed quarter/base turn count reduced to the shortest representative in (-order/2, order/2]. */
function signedTurns(move: Move, order: number): number {
  const raw = move.reversed ? -move.amount : move.amount;
  const mod = ((raw % order) + order) % order;
  return mod > order / 2 ? mod - order : mod;
}

function fromSigned(family: number, signed: number, order: number): Move | null {
  const mod = ((signed % order) + order) % order;
  if (mod === 0) return null;
  if (mod > order / 2) return {family, amount: order - mod, reversed: true};
  return {family, amount: mod, reversed: false};
}

/**
 * Simplifies a sequence of physical moves using only exact same-family reduction and same-axis commutation.
 * Runs to a fixed point so newly adjacent commuting turns also merge.
 */
export function simplifyWithSpec(moves: readonly Move[], spec: SimplifySpec): Move[] {
  let current: Move[] = moves.slice();
  for (;;) {
    const next: Move[] = [];
    let i = 0;
    while (i < current.length) {
      const axis = spec.axis(current[i]!.family);
      if (axis < 0) {
        const m = current[i]!;
        const order = spec.order(m.family);
        const reduced = fromSigned(m.family, signedTurns(m, order), order);
        if (reduced) next.push(reduced);
        i++;
        continue;
      }
      // Collect maximal run of turns sharing the same commuting axis
      const totals = new Map<number, number>();
      while (i < current.length && spec.axis(current[i]!.family) === axis) {
        const m = current[i]!;
        const order = spec.order(m.family);
        totals.set(m.family, (totals.get(m.family) ?? 0) + signedTurns(m, order));
        i++;
      }
      const families = [...totals.keys()].sort((a, b) => a - b);
      for (const family of families) {
        const order = spec.order(family);
        const reduced = fromSigned(family, totals.get(family)!, order);
        if (reduced) next.push(reduced);
      }
    }
    const same =
      next.length === current.length &&
      next.every((m, idx) => m.family === current[idx]!.family && m.amount === current[idx]!.amount && m.reversed === current[idx]!.reversed);
    if (same) return next;
    current = next;
  }
}
