// Thin typed boundary around emitted bend modules. Only validated finite tagged data crosses it;
// all domain decisions are made by the emitted bend functions.
import coreModule from '../generated/bend/sequence/core.mjs';
import lexModule from '../generated/bend/sequence/lex.mjs';
import parseModule from '../generated/bend/sequence/parse.mjs';
import lowerModule from '../generated/bend/sequence/lower.mjs';
import resolveModule from '../generated/bend/sequence/resolve.mjs';
import boundsModule from '../generated/bend/sequence/bounds.mjs';
import composerModule from '../generated/bend/sequence/composer.mjs';
import bindModule from '../generated/bend/sequence/bind.mjs';
import graphModule from '../generated/bend/sequence/graph.mjs';
import puzzleModule from '../generated/bend/puzzle3x3/puzzle.mjs';
import type {Move} from './sequence-types.ts';

export type Data = {$: string; [field: string]: unknown};
type Exports = Record<string, (...args: unknown[]) => Data>;
const exportsOf = (raw: unknown) => raw as Exports;

export const core = exportsOf(coreModule);
export const lexer = exportsOf(lexModule);
export const parser = exportsOf(parseModule);
export const lowerer = exportsOf(lowerModule);
export const resolver = exportsOf(resolveModule);
export const expander = exportsOf(boundsModule);
export const composer = exportsOf(composerModule);
export const binder = exportsOf(bindModule);
export const graph = exportsOf(graphModule);
export const puzzle3x3 = exportsOf(puzzleModule);

export const tag = ($: string, fields: Record<string, unknown> = {}): Data => ({$, ...fields});

/** Builds a bend cons-list; `cons`/`end` are the constructor names. */
export function list(items: readonly unknown[], cons: string, end: string, head = 'head', tail = 'tail'): Data {
  return items.reduceRight<Data>((rest, item) => tag(cons, {[head]: item, [tail]: rest}), tag(end));
}

/** Reads a bend cons-list iteratively. */
export function items(node: Data, cons: string, head = 'head', tail = 'tail'): unknown[] {
  const result: unknown[] = [];
  for (let at = node; at.$ === cons; at = at[tail] as Data) result.push(at[head]);
  return result;
}

export function toBendMoves(moves: readonly Move[]): Data {
  for (const move of moves)
    if (!Number.isSafeInteger(move.family) || move.family < 0 || !Number.isSafeInteger(move.amount) || move.amount < 0 || typeof move.reversed !== 'boolean')
      throw new RangeError('invalid primitive move');
  return list(moves.map(m => tag('Primitive', {family: m.family, amount: m.amount, reversed: m.reversed})), 'Next', 'End', 'move', 'tail');
}

export function fromBendMoves(moves: Data): Move[] {
  let node = moves;
  const result: Move[] = [];
  while (node.$ === 'Next') {
    const move = node.move as Data;
    result.push({family: move.family as number, amount: move.amount as number, reversed: move.reversed as boolean});
    node = node.tail as Data;
  }
  if (node.$ !== 'End') throw new Error('invalid emitted moves');
  return result;
}
