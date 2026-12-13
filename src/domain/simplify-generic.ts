import type {Move} from './sequence-types.ts';
import {compareMoves, compareWords, fromSigned, layerAlgebra, rotationAlgebra, signed, type SimplifyFamily} from './simplify-geometry.ts';
import {IDENTITY_FRAME} from './symmetry.ts';

export type SimplifyMode = 'keep-rotations' | 'drop-rotations';

export type SimplifySpec = {
  readonly order: (family: number) => number;
  /** Families on the same non-negative axis commute. */
  readonly axis: (family: number) => number;
};

function fold(moves: readonly Move[], order: SimplifySpec['order']): Move[] {
  const totals = new Map<number, number>();
  for (const move of moves) totals.set(move.family, (totals.get(move.family) ?? 0) + signed(move));
  return [...totals.keys()].sort((a, b) => a - b).flatMap(family => {
    const move = fromSigned(family, totals.get(family)!, order(family));
    return move ? [move] : [];
  });
}

/** Basic simplification for callers that supply orders and commuting axes only. */
export function simplifyWithSpec(moves: readonly Move[], spec: SimplifySpec): Move[] {
  let current = moves.slice();
  for (;;) {
    const next: Move[] = [];
    for (let i = 0; i < current.length;) {
      const axis = spec.axis(current[i]!.family);
      let end = i + 1;
      while (axis >= 0 && end < current.length && spec.axis(current[end]!.family) === axis) end++;
      next.push(...fold(current.slice(i, end), spec.order));
      i = end;
    }
    if (!compareWords(next, current)) return next;
    current = next;
  }
}

type Guard = (start: number, end: number, replacement: readonly Move[]) => boolean;
export type RewriteGuard = (moves: readonly Move[]) => Guard;

export function createAlgebraicSimplifier(families: readonly SimplifyFamily[]) {
  const rotation = rotationAlgebra(families);
  const layers = new Map([...new Set(families.map(f => f.axisIndex))].map(axis => [axis, layerAlgebra(families, axis)]));
  const order = (i: number) => families[i]!.order;
  const axis = (move: Move) => families[move.family]!.axisIndex;

  function layerWords(run: readonly Move[]): readonly Move[][] {
    const reduce = layers.get(axis(run[0]!))!;
    const merged = fold(run, order);
    const candidates = [merged];
    const [short, rotating] = reduce(run);
    if (short) candidates.push([...short]);
    if (rotating && rotating.length < merged.length) candidates.push([...rotating]);
    // A long block can still contain a shorter identity on two commuting layers.
    for (let i = 0; i < merged.length; i++) for (let j = i + 1; j < merged.length; j++) {
      const pair = [merged[i]!, merged[j]!];
      const [reduced] = reduce(pair);
      if (!reduced || compareWords(reduced, pair) >= 0) continue;
      const remaining = merged.filter((_, k) => k !== i && k !== j);
      candidates.push([...remaining, ...reduced].sort(compareMoves));
    }
    return candidates.sort(compareWords);
  }

  function combine(a: Move | null, b: Move): readonly Move[] | undefined {
    if (!a || axis(a) !== axis(b)) return undefined;
    const [word] = layers.get(axis(a))!([a, b]);
    return word && word.length < 2 ? word : undefined;
  }

  function runPass(moves: readonly Move[], accept: Guard): Move[] {
    const next: Move[] = [];
    for (let i = 0; i < moves.length;) {
      const first = moves[i]!;
      const rotating = rotation.isRotation(first);
      let end = i + 1;
      while (end < moves.length && rotation.isRotation(moves[end]!) === rotating && (rotating || axis(moves[end]!) === axis(first))) end++;
      const run = moves.slice(i, end);
      const candidates = rotating ? [rotation.word(rotation.frame(run))] : layerWords(run);
      const chosen = candidates.find(word => word && (rotating ? compareWords(word, run) !== 0 : compareWords(word, run) < 0) && accept(i, end, word));
      if (chosen) next.push(...chosen);
      else {
        // A constrained puzzle may block the sorted or combined form. Try merging
        // each uninterrupted same-family group at its original position.
        for (let j = i; j < end;) {
          let stop = j + 1;
          while (stop < end && moves[stop]!.family === moves[j]!.family) stop++;
          const adjacent = moves.slice(j, stop);
          const merged = fold(adjacent, order);
          next.push(...(compareWords(merged, adjacent) < 0 && accept(j, stop, merged) ? merged : adjacent));
          j = stop;
        }
      }
      i = end;
    }
    return next;
  }

  function crossPass(moves: readonly Move[], accept: Guard): Move[] {
    const next: Move[] = [];
    for (let i = 0; i < moves.length;) {
      const left = moves[i]!;
      let end = i + 1;
      while (end < moves.length && rotation.isRotation(moves[end]!)) end++;
      const right = moves[end];
      if (end > i + 1 && right && !rotation.isRotation(left)) {
        const run = moves.slice(i + 1, end);
        const frame = rotation.frame(run);
        const after = combine(rotation.conjugate(frame, left, false), right);
        const before = combine(rotation.conjugate(frame, right, true), left);
        const onRight = after && [...run, ...after];
        const onLeft = before && [...before, ...run];
        const chosen = [onRight, onLeft].find(word => word && accept(i, end + 1, word));
        if (chosen) {
          next.push(...chosen);
          i = end + 1;
          continue;
        }
      }
      next.push(...moves.slice(i, end));
      i = end;
    }
    return next;
  }

  function parallelPass(moves: readonly Move[], accept: Guard): Move[] {
    const next: Move[] = [];
    for (let i = 0; i < moves.length;) {
      const first = moves[i]!;
      let end = i + 1;
      while (end < moves.length && axis(moves[end]!) === axis(first)) end++;
      const run = moves.slice(i, end);
      const splitsRotation = i > 0 && rotation.isRotation(moves[i - 1]!) && rotation.isRotation(first) ||
        end < moves.length && rotation.isRotation(moves[end]!) && rotation.isRotation(moves[end - 1]!);
      const chosen = !splitsRotation && run.length > 1 && run.some(rotation.isRotation)
        ? layerWords(run).find(word => word.length < run.length && accept(i, end, word))
        : undefined;
      next.push(...(chosen ?? run));
      i = end;
    }
    return next;
  }

  const unchecked: RewriteGuard = () => () => true;
  function keep(input: readonly Move[], guard: RewriteGuard): Move[] {
    let moves = input;
    for (;;) {
      const runs = runPass(moves, guard(moves));
      const crossed = crossPass(runs, guard(runs));
      const next = parallelPass(crossed, guard(crossed));
      if (!compareWords(moves, next)) return next;
      moves = next;
    }
  }

  function drop(input: readonly Move[]): Move[] | null {
    let moves = input;
    for (;;) {
      let frame = IDENTITY_FRAME;
      const body: Move[] = [];
      for (const move of moves) {
        if (rotation.isRotation(move)) frame = rotation.append(frame, move);
        else if (signed(move) % order(move.family)) {
          // Turns are written in execution order. To swap R m into m' R,
          // apply the inverse of the accumulated physical frame to m's axis.
          const local = rotation.conjugate(frame, move, true);
          if (!local) return null;
          body.push(local);
        }
      }
      const net = rotation.word(frame);
      if (!net) return null;
      const reduced = keep(body, unchecked);
      const candidate = [...reduced, ...net];
      if (candidate.length > moves.length) return null;
      if (!reduced.some(rotation.isRotation)) return candidate;
      // A layer rewrite can create a rotation only by shortening the body.
      // Absorb it as well before returning a word with all rotations at the end.
      moves = candidate;
    }
  }

  return (moves: readonly Move[], mode: SimplifyMode = 'keep-rotations', guard: RewriteGuard = unchecked): Move[] => {
    if (moves.some(move => !families[move.family])) return moves.slice();
    if (mode === 'drop-rotations') {
      const dropped = drop(moves);
      if (dropped && guard(moves)(0, moves.length, dropped)) return dropped;
    }
    const kept = keep(moves, guard);
    if (mode === 'drop-rotations' && compareWords(moves, kept)) {
      const dropped = drop(kept);
      if (dropped && guard(kept)(0, kept.length, dropped)) return dropped;
    }
    return kept;
  };
}
