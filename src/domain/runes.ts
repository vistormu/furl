// Character classification: the only text-dependent work typescript does. It maps each code point to the tagged
// rune the bend lexer and composer expect, with half-open UTF-16 ranges.
import {list, tag, type Data} from './bend.ts';

const MARKS: Record<string, string> = {'(': 'ParenOpen', ')': 'ParenClose', '[': 'SquareOpen', ']': 'SquareClose', ',': 'CommaMark', ':': 'ColonMark', "'": 'PrimeMark'};

function runeKind(char: string): Data {
  if (/\s/u.test(char)) return tag('SpaceRune');
  if (char === '$') return tag('DollarRune');
  if (MARKS[char]) return tag('MarkRune', {mark: tag(MARKS[char]!)});
  if (/[0-9]/u.test(char)) return tag('DigitRune', {digit: Number(char)});
  if (/[\p{L}_]/u.test(char)) return tag('LetterRune');
  if (/\p{Nd}/u.test(char) || char === '-') return tag('NameDigitRune');
  return tag('BadRune');
}

function lineKind(char: string): string {
  if (char === '\n' || char === '\r') return 'NewlineChar';
  if (char === ' ' || char === '\t') return 'BlankChar';
  if (char === '$') return 'DollarChar';
  if (/[\p{L}_]/u.test(char)) return 'NameStartChar';
  if (/\p{Nd}/u.test(char) || char === '-') return 'NameDigitChar';
  if (char === '=') return 'EqualsChar';
  return 'OtherChar';
}

function classified(text: string) {
  const out: {rune: Data; line: string}[] = [];
  let start = 0;
  for (const char of text) {
    const end = start + char.length;
    out.push({rune: tag('Rune', {char, kind: runeKind(char), start, end}), line: lineKind(char)});
    start = end;
  }
  return out;
}

export const runesOf = (text: string): Data =>
  list(classified(text).map(c => c.rune), 'Runes', 'NoRunes');

export const cellsOf = (text: string): Data =>
  list(classified(text).map(c => tag('Cell', {rune: c.rune, kind: tag(c.line)})), 'Cells', 'NoCells');
