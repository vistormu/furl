// Thin boundary around the emitted bend simplifier (bend/simplify/simplify.bend). All rewrite decisions happen in bend.
import simplifyModule from '../generated/bend/simplify/simplify.mjs';
import {fromBendMoves, toBendMoves, type Data} from './bend.ts';
import type {Move} from './sequence-types.ts';

const simplifier = simplifyModule as unknown as Record<string, (...args: unknown[]) => Data>;

/**
 * Algebraic simplification: merges and cancels same-family turns modulo four and reorders turns that commute exactly
 * on the 3×3×3 (same-axis families). The result has the same full piece state as the input, including orientation and
 * whole-cube rotation.
 */
export function simplifyMoves(moves: readonly Move[]): Move[] {
  return fromBendMoves(simplifier.simplify_moves!(toBendMoves(moves)));
}
