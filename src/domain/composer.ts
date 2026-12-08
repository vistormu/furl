// Multi-line composer text: `$name = expression` lines are local definitions, a line holding only `---` splits setup
// (above) from main (below), everything else is the sequence. The line grammar and source ranges are computed by
// bend/sequence/composer.bend; this file only adapts the result.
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

/** Half-open UTF-16 range of the `---` dashes on a separator line. */
export type SeparatorRange = {readonly start: number; readonly end: number};

/** A sequence split at its first `---` line. Both sections start at offset 0 of the source, so ranges stay absolute. */
export type SequenceSections = {
  /** setup section: the text before the separator, trailing blanks dropped so end-of-input diagnostics sit after its last token; `''` when there is no separator */
  readonly setup: string;
  /** main section: the full-length text with everything up to the separator (and any extra separator) blanked */
  readonly main: string;
  /** the first `---` line, which splits setup from main */
  readonly separator?: SeparatorRange;
  /** every further `---` line: each one is a `duplicate-separator` syntax diagnostic */
  readonly extraSeparators: readonly SeparatorRange[];
};

export type ParsedComposer = SequenceSections & {
  readonly definitions: readonly ComposerDefinition[];
  /** the sequence: the full text with definition lines blanked (setup, `---` and main kept), so offsets stay absolute */
  readonly expression: string;
};

/** Replaces `[start, end)` with spaces, keeping line breaks, so ranges in the rest of the text stay valid. */
const blank = (text: string, start: number, end: number) =>
  text.slice(0, start) + text.slice(start, end).replace(/[^\n\r]/g, ' ') + text.slice(end);

function split(text: string): {result: Data; ranges: SeparatorRange[]} {
  const result = composer.split_composer!(cellsOf(text), text.length);
  const ranges = items(result.separators as Data, 'Separators').map(raw => {
    const s = raw as Data;
    const start = (s.line_start as number) + text.slice(s.line_start as number, s.line_end as number).indexOf('---');
    return {start, end: start + 3};
  });
  return {result, ranges};
}

function sectionsOf(text: string, ranges: readonly SeparatorRange[]): SequenceSections {
  const [separator, ...extraSeparators] = ranges;
  if (!separator) return {setup: '', main: text, extraSeparators};
  let main = blank(text, 0, separator.end);
  for (const extra of extraSeparators) main = blank(main, extra.start, extra.end);
  return {setup: text.slice(0, separator.start).trimEnd(), main, separator, extraSeparators};
}

export function parseComposerText(text: string): ParsedComposer {
  if (typeof text !== 'string') throw new TypeError('composer text must be a string');
  const {result, ranges} = split(text);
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
  const expression = masked + text.slice(cursor);
  // definition lines are never separator lines, so the separators found in `text` are exactly those of `expression`
  return {definitions, expression, ...sectionsOf(expression, ranges)};
}

/**
 * Splits a sequence expression (definition lines already removed or blanked) at its `---` line. Any `$name = ...`
 * line left in `expression` is not treated as a definition here; it stays in its section and fails to parse there.
 */
export function splitSequenceSections(expression: string): SequenceSections {
  if (typeof expression !== 'string') throw new TypeError('sequence expression must be a string');
  return sectionsOf(expression, split(expression).ranges);
}
