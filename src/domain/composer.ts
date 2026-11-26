// Multi-line composer text: `$name = expression` lines are local definitions, everything else is the sequence.
// The line grammar and source ranges are computed by bend/sequence/composer.bend; this file only adapts the result.
import {composer, items, type Data} from './bend.ts';
import {cellsOf} from './runes.ts';

export type ComposerDefinition = {
  readonly name: string;
  /** range of `$name`, half-open UTF-16 */
  readonly nameStart: number;
  readonly nameEnd: number;
  /** the expression text after `=` and its offset in the full text */
  readonly expression: string;
  readonly offset: number;
};

export type ParsedComposer = {
  readonly definitions: readonly ComposerDefinition[];
  /** the sequence expression: the full text with definition lines blanked, so offsets stay absolute */
  readonly expression: string;
};

export function parseComposerText(text: string): ParsedComposer {
  if (typeof text !== 'string') throw new TypeError('composer text must be a string');
  const result = composer.split_composer!(cellsOf(text), text.length);
  let masked = '';
  let cursor = 0;
  const definitions = items(result.definitions as Data, 'Definitions').map(raw => {
    const d = raw as Data;
    masked += text.slice(cursor, d.line_start as number) + ' '.repeat((d.line_end as number) - (d.line_start as number));
    cursor = d.line_end as number;
    return {
      name: d.name as string,
      nameStart: d.name_start as number,
      nameEnd: d.name_end as number,
      expression: text.slice(d.expr_start as number, d.expr_end as number),
      offset: d.expr_start as number,
    };
  });
  return {definitions, expression: masked + text.slice(cursor)};
}
