import {CUBE_3X3_CATALOG} from './catalog.ts';
import {parseComposerText} from './composer.ts';
import type {PrimitiveCatalog} from './sequence-types.ts';

export type HighlightKind =
  | 'move' | 'unknown-move' | 'reference' | 'definition' | 'assign' | 'count' | 'inverse' | 'group' | 'separator' | 'setup-separator' | 'comment' | 'invalid';
export type HighlightToken = {readonly kind: HighlightKind; readonly start: number; readonly end: number};

const isLetter = (c: string) => /^[\p{L}_]$/u.test(c);
const isNameChar = (c: string) => /^[\p{L}\p{Nd}_-]$/u.test(c);
const isDigit = (c: string) => c >= '0' && c <= '9';

/**
 * Presentation projection of composer text. It never fails: unknown characters become `invalid` tokens.
 * Whitespace produces no tokens. Ranges are half-open UTF-16 offsets into `text`; the definition-line
 * structure comes from the bend composer.
 */
export function tokenizeForHighlight(text: string, catalog: PrimitiveCatalog = CUBE_3X3_CATALOG): HighlightToken[] {
  const parsed = parseComposerText(text);
  const out: HighlightToken[] = [];
  for (const def of parsed.definitions) {
    out.push({kind: 'definition', start: def.nameStart, end: def.nameEnd});
    out.push({kind: 'assign', start: def.offset - 1, end: def.offset});
    scan(def.expression, 0, def.offset, catalog, out);
  }
  // every `---` line yields a setup-separator token for its dashes (an extra one too: the compiler reports it)
  let sequence = parsed.expression;
  for (const range of [parsed.separator, ...parsed.extraSeparators]) {
    if (!range) continue;
    out.push({kind: 'setup-separator', start: range.start, end: range.end});
    sequence = sequence.slice(0, range.start) + '   ' + sequence.slice(range.end);
  }
  scan(sequence, 0, 0, catalog, out);
  return out.sort((x, y) => x.start - y.start);
}

function scan(line: string, from: number, base: number, catalog: PrimitiveCatalog, out: HighlightToken[]) {
  const chars = [...line.slice(from)];
  let i = from;
  for (let k = 0; k < chars.length; ) {
    const c = chars[k]!;
    const push = (kind: HighlightKind, count: number) => {
      const len = chars.slice(k, k + count).join('').length;
      out.push({kind, start: base + i, end: base + i + len});
      i += len;
      k += count;
    };
    if (/^\s$/u.test(c)) { i += c.length; k++; }
    else if (c === '#') { let n = 1; while (chars[k + n] !== undefined && chars[k + n] !== '\n' && chars[k + n] !== '\r') n++; push('comment', n); }
    else if (c === '$') {
      let n = 1;
      if (chars[k + 1] !== undefined && isNameChar(chars[k + 1]!)) { n = 2; while (chars[k + n] !== undefined && isNameChar(chars[k + n]!)) n++; push('reference', n); }
      else push('invalid', 1);
    } else if ('()[]'.includes(c)) push('group', 1);
    else if (c === ',' || c === ':') push('separator', 1);
    else if (c === "'") push('inverse', 1);
    else if (isDigit(c) || isLetter(c)) {
      // a layer number directly before a letter belongs to the move (`2R`, `3Rw2`); otherwise digits are a count
      let n = 0;
      while (chars[k + n] !== undefined && isDigit(chars[k + n]!)) n++;
      if (n > 0 && (chars[k + n] === undefined || !isLetter(chars[k + n]!))) { push('count', n); continue; }
      n++;
      while (chars[k + n] !== undefined && isLetter(chars[k + n]!)) n++;
      const alias = chars.slice(k, k + n).join('');
      let digits = 0;
      while (chars[k + n + digits] !== undefined && isDigit(chars[k + n + digits]!)) digits++;
      push(Object.hasOwn(catalog, alias) ? 'move' : 'unknown-move', n + digits);
    } else push('invalid', 1);
  }
}
