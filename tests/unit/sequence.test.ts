import {describe, expect, test} from 'bun:test';
import {
  BUDGETS, compileComposerText, compileLibrary, compileSequence, composerSource, CUBE_3X3_CATALOG, CUBE_3X3_FAMILIES, formatMove, formatMoves,
  invertMoves, parseComposerText, tokenizeForHighlight, type CompileResult, type SequenceErrorCode, type SequenceSource,
} from '../../src/domain/index.ts';

const ok = (result: CompileResult) => {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.moves;
};
const text = (source: string, library: SequenceSource[] = []) => formatMoves(ok(compileComposerText(source, library)));
const errors = (result: CompileResult) => {
  if (result.ok) throw new Error('expected failure');
  return result.errors;
};
const firstError = (source: string, library: SequenceSource[] = []) => errors(compileComposerText(source, library))[0]!;
const source = (id: string, expression: string, locals: [string, string][] = [], links: [string, string][] = []): SequenceSource => ({
  id, expression, locals: locals.map(([name, expression]) => ({name, expression})), links: links.map(([alias, target]) => ({alias, target})),
});

describe('expression forms', () => {
  const cases: [string, string][] = [
    ['', ''], ['()', ''], ["R U R' U'", "R U R' U'"], ['(R U)0', ''], ['(R U)3', 'R U R U R U'], ["(R U)3'", "U' R' U' R' U' R'"],
    ["(R U)'3", "U' R' U' R' U' R'"], ['[R,U]', "R U R' U'"], ['[R:U]', "R U R'"], ['([R:U] F)2', "R U R' F R U R' F"],
    ['R2', 'R2'], ["R2'", "R2'"], ['(R)2', 'R R'], ['r u f d l b', 'Rw Uw Fw Dw Lw Bw'], ['x y z M E S', 'x y z M E S'],
    ["[R U:F]'", "R U F' U' R'"], ["[R,U]'", "U R U' R'"], ['[[R,U],F]', "R U R' U' F U R U' R' F'"], ['R3', 'R3'], ['(R2)2', 'R2 R2'],
    ["(R U)2'", "U' R' U' R'"],
  ];
  test.each(cases)('%j expands to %j', (input, expected) => expect(text(input)).toBe(expected));

  test('half turn and explicit repetition keep different structure', () => {
    expect(ok(compileComposerText('R2'))).toHaveLength(1);
    expect(ok(compileComposerText('(R)2'))).toHaveLength(2);
  });
  test('formatMove round-trips family names', () => {
    expect(CUBE_3X3_FAMILIES).toHaveLength(18);
    expect(formatMove({family: 6, amount: 2, reversed: true})).toBe("Uw2'");
    expect(() => formatMove({family: 99, amount: 1, reversed: false})).toThrow();
    expect(CUBE_3X3_CATALOG.r).toBe(CUBE_3X3_CATALOG.Rw);
    expect(CUBE_3X3_CATALOG.u).toBe(6);
  });
  test('catalog is per puzzle', () => {
    const tiny = {T: 0};
    const result = compileComposerText('(T)3', [], [], {catalog: tiny});
    expect(ok(result)).toHaveLength(3);
    expect(errors(compileComposerText('R', [], [], {catalog: tiny}))[0]!.code).toBe('unknown-primitive');
  });
  test('invalid catalogs are rejected at the boundary', () => {
    expect(() => compileComposerText('R', [], [], {catalog: {'': 0}})).toThrow();
    expect(() => compileComposerText('R', [], [], {catalog: {R: -1}})).toThrow();
    expect(() => compileComposerText('R', [], [], {catalog: {R1: 1}})).toThrow();
  });
});

describe('inversion', () => {
  test('reverses the expanded list and inverts each turn, preserving structure', () => {
    const moves = ok(compileComposerText("R U2 F' Rw"));
    expect(formatMoves(invertMoves(moves))).toBe("Rw' F U2' R'");
    expect(formatMoves(invertMoves(invertMoves(moves)))).toBe(formatMoves(moves));
    expect(invertMoves([])).toEqual([]);
  });
  test('matches the inverse operator on the expression', () => {
    for (const expr of ["R U R' U'", '[R,U]', '[R:U F2]', '(R U2 Fw)3', 'R2 (U)2']) {
      expect(formatMoves(invertMoves(ok(compileComposerText(expr))))).toBe(text(`(${expr})'`));
    }
  });
  test('does not mutate its input', () => {
    const moves = ok(compileComposerText('R U'));
    const copy = structuredClone(moves);
    invertMoves(moves);
    expect(moves).toEqual(copy);
  });
});

describe('diagnostics use half-open UTF-16 ranges', () => {
  const cases: [string, SequenceErrorCode, number, number, boolean][] = [
    ['$', 'expected-name', 0, 1, true], ['$!', 'expected-name', 0, 2, false], ['(R', 'missing-close', 2, 2, true],
    ['[R,', 'missing-close', 3, 3, true], ['[R,]', 'missing-operand', 3, 4, false], ['[R]', 'missing-separator', 2, 3, false],
    ['R)', 'wrong-close', 1, 2, false], ['(R]', 'wrong-close', 2, 3, false], ['[R,U,F]', 'missing-separator', 4, 5, false],
    ['(R)-1', 'bad-character', 3, 4, false], ['(R)1.5', 'bad-character', 4, 5, false], ['Q', 'unknown-primitive', 0, 1, false],
    ["$name'2", 'unexpected-count', 6, 7, false], ['$𐐀 !', 'bad-character', 4, 5, false], ['R = U', 'bad-character', 2, 3, false],
    ["'", 'missing-operand', 0, 1, false], ['RU', 'unknown-primitive', 0, 2, false], ['2', 'unexpected-count', 0, 1, false],
    ['R U\n  (F\n', 'missing-close', 9, 9, true], ['R U\n  F )', 'wrong-close', 8, 9, false],
  ];
  test.each(cases)('%j', (input, code, start, end, incomplete) => {
    const error = firstError(input);
    expect([error.code, error.start, error.end, error.incomplete]).toEqual([code, start, end, incomplete]);
  });
  test('surrogate pairs advance by two units', () => {
    const e = firstError('R 𐐀 U');
    expect([e.start, e.end]).toEqual([2, 4]);
  });
  test('categories distinguish syntax, binding, cycle, budget and library faults', () => {
    expect(firstError('(R').category).toBe('syntax');
    expect(firstError('$x').category).toBe('binding');
    expect(firstError('$a = $a\nR').category).toBe('cycle');
    expect(firstError('(R)10001').category).toBe('budget');
    expect(errors(compileLibrary([source('a', 'R', [], [['b', 'ghost']])], 'a'))[0]!.category).toBe('library');
  });
  test('every independent fault is reported', () => {
    const found = errors(compileComposerText('$a = (R\n$b = Q\nZ $c'));
    expect(found.map(e => e.code)).toEqual(['missing-close', 'unknown-primitive', 'unknown-primitive']);
  });
});

describe('unicode identifiers', () => {
  test.each(['setup', 'A2', '_temp', 'sune-left', 'a-1-b', '1a', '2-gen', '1', '-leading', '٣a', 'α', '变量٣', '𐐀a', 'Ünï'])('%s', name => {
    expect(text(`$${name} = R\n$${name} U`)).toBe('R U');
  });
  test('kebab-case names work in definitions, references, and highlighting while negative counts stay rejected', () => {
    expect(text("$sune-left = R U R' U'\n$sune-left F $sune-left'")).toBe("R U R' U' F U R U' R'");
    expect(firstError('(R U)-1').code).toBe('bad-character');
    const input = '$sune-left = R U\n$sune-left';
    expect(tokenizeForHighlight(input).map(t => `${t.kind}:${input.slice(t.start, t.end)}`)).toEqual([
      'definition:$sune-left', 'assign:=', 'move:R', 'move:U', 'reference:$sune-left',
    ]);
  });
  test('digit-leading names work in local definitions, library references, and highlighting', () => {
    expect(text('$1a = R U\n$1a')).toBe('R U');
    expect(text("$1a = R U\n$2b = F\n$1a $1a' ($1a)3 [$1a, $2b]")).toBe("R U U' R' R U R U R U R U F U' R' F'");
    const library = [source('lib-1a', 'R U'), source('lib-2b', 'F')];
    const links = [{alias: '1a', target: 'lib-1a'}, {alias: '2b', target: 'lib-2b'}];
    expect(formatMoves(ok(compileSequence({id: 'top', expression: "$1a $1a' ($1a)3 [$1a, $2b]", links}, library))))
      .toBe("R U U' R' R U R U R U R U F U' R' F'");
    const input = "$1a = R U\n$1a $1a' ($1a)3 [$1a, $2b]";
    expect(tokenizeForHighlight(input).map(t => `${t.kind}:${input.slice(t.start, t.end)}`)).toEqual([
      'definition:$1a', 'assign:=', 'move:R', 'move:U',
      'reference:$1a', 'reference:$1a', "inverse:'",
      'group:(', 'reference:$1a', 'group:)', 'count:3',
      'group:[', 'reference:$1a', 'separator:,', 'reference:$2b', 'group:]',
    ]);
  });
  test('names are case sensitive', () => {
    expect(firstError('$Setup = R\n$setup').code).toBe('unresolved-name');
    expect(text('$a = R\n$A = U\n$a $A')).toBe('R U');
  });
  test('repeating a reference needs a group so digits stay in the name', () => {
    expect(text('$a = R\n($a)3')).toBe('R R R');
    expect(firstError('$a = R\n$a3').code).toBe('unresolved-name');
    expect(text('$a3 = R\n$a3')).toBe('R');
  });
  test('non-identifier characters after $ are rejected', () => {
    expect(firstError('$!a = R').code).toBe('expected-name');
    expect(firstError('$ = R').code).toBe('expected-name');
  });
  test('non-ASCII digits are never repetition counts', () => {
    expect(firstError('(R)٣').code).toBe('bad-character');
  });
});

describe('composer text', () => {
  test('splits definition lines from the sequence and keeps absolute offsets', () => {
    const input = "$a = R U\nF $a\n  $b=D\r\nL";
    const parsed = parseComposerText(input);
    expect(parsed.definitions.map(d => [d.name, d.expression, d.offset, d.nameStart, d.nameEnd])).toEqual([
      ['a', ' R U', 4, 0, 2],
      ['b', 'D', 19, 16, 18],
    ]);
    expect(parsed.expression).toHaveLength(input.length);
    expect(parsed.expression.replace(/\s+/g, ' ').trim()).toBe('F $a L');
    for (const d of parsed.definitions) expect(input.slice(d.offset, d.offset + d.expression.length)).toBe(d.expression);
  });
  test('compiles locals and the remaining lines', () => {
    expect(text("$setup = R U\n$setup F $setup'\nD")).toBe("R U F U' R' D");
    expect(text("D\n$setup = R U\nL")).toBe('D L');
  });
  test('unresolved names report absolute offsets in definitions and the sequence', () => {
    const e1 = firstError('$a = R $missing\nF');
    expect([e1.code, e1.start, e1.end]).toEqual(['unresolved-name', 7, 15]);
    const e2 = firstError('$a = R\nF\n  $nope');
    expect([e2.start, e2.end]).toEqual([11, 16]);
  });
  test('syntax diagnostics inside a definition are offset into the full text', () => {
    const e = firstError('F\n$a = R (U\nD');
    expect([e.code, e.start, e.end, e.incomplete]).toEqual(['missing-close', 11, 11, true]);
  });
  test('# starts a comment to the end of its line, in definitions and in the sequence', () => {
    expect(text("# sune\n$a = R U R' # setup, with $b and ( inside\n$a U # done\n# trailing")).toBe("R U R' U");
    expect(text('R#U\nF')).toBe('R F');
    expect(text('# $a = R\nU')).toBe('U');
    const e = firstError('# note\nR (U');
    expect([e.code, e.start, e.end]).toEqual(['missing-close', 11, 11]);
    const input = '$a = R # x [\nU # y';
    expect(tokenizeForHighlight(input).map(t => `${t.kind}:${input.slice(t.start, t.end)}`)).toEqual([
      'definition:$a', 'assign:=', 'move:R', 'comment:# x [', 'move:U', 'comment:# y',
    ]);
  });
  test('a definition line may be empty and is then an empty sequence', () => {
    expect(text('$a =\n$a R')).toBe('R');
  });
  test('lines that only look like definitions are errors in the sequence', () => {
    expect(firstError('R = U').code).toBe('bad-character');
    expect(firstError('$!x = R').code).toBe('expected-name');
  });
  test('highlight tokens project the text without failing', () => {
    const input = "$a = (R U2)3'\n[$a, Qx]é";
    const tokens = tokenizeForHighlight(input);
    const view = tokens.map(t => `${t.kind}:${input.slice(t.start, t.end)}`);
    expect(view).toEqual([
      'definition:$a', 'assign:=', 'group:(', 'move:R', 'move:U2', 'group:)', 'count:3', "inverse:'",
      'group:[', 'reference:$a', 'separator:,', 'unknown-move:Qx', 'group:]', 'unknown-move:é',
    ]);
    expect(tokenizeForHighlight('$ 5 𐐀 !').map(t => [t.kind, t.start, t.end])).toEqual([
      ['invalid', 0, 1], ['count', 2, 3], ['unknown-move', 4, 6], ['invalid', 7, 8],
    ]);
    expect(tokenizeForHighlight('R\n$a = U')).toEqual([
      {kind: 'move', start: 0, end: 1}, {kind: 'definition', start: 2, end: 4}, {kind: 'assign', start: 5, end: 6}, {kind: 'move', start: 7, end: 8},
    ]);
  });
});

describe('scoped bindings', () => {
  test('a saved sequence keeps its own private bindings', () => {
    const saved = source('saved', "$setup R $setup'", [['setup', 'R U']]);
    const caller = source('caller', '$setup $saved', [['setup', 'F']], [['saved', 'saved']]);
    expect(formatMoves(ok(compileLibrary([saved, caller], 'caller')))).toBe("F R U R U' R'");
    const edited = source('caller', '$setup $saved', [['setup', 'B']], [['saved', 'saved']]);
    expect(formatMoves(ok(compileLibrary([saved, edited], 'caller')))).toBe("B R U R U' R'");
  });
  test('a callee cannot borrow a caller local', () => {
    const saved = source('saved', '$setup');
    const caller = source('caller', '$saved', [['setup', 'F']], [['saved', 'saved']]);
    const found = errors(compileLibrary([saved, caller], 'caller'));
    expect(found[0]!.code).toBe('unresolved-name');
    expect(found[0]!.owner).toBe('saved');
  });
  test('names never silently match library entries', () => {
    const library = [source('x', 'R')];
    expect(firstError('$x', library).code).toBe('unresolved-name');
  });
  test('conjugate with local and linked operands: $Y $X $Y\'', () => {
    const library = [source('lib-x', 'R U')];
    const result = compileSequence({...composerSource('a', "$Y = F\n$Y $X $Y'", [{alias: 'X', target: 'lib-x'}]), id: 'a'}, library);
    expect(formatMoves(ok(result))).toBe("F R U F'");
  });
  test('a linked binding keeps identity independent of display names', () => {
    // display names are not part of the source; only the stable id and alias are
    const before = [source('id-1', 'R'), source('top', '$a $a', [], [['a', 'id-1']])];
    const after = [source('id-1', 'R U'), source('top', '$a $a', [], [['a', 'id-1']])];
    expect(formatMoves(ok(compileLibrary(before, 'top')))).toBe('R R');
    expect(formatMoves(ok(compileLibrary(after, 'top')))).toBe('R U R U');
  });
  test('a linked entry can be inverted and repeated', () => {
    const library = [source('s', 'R U')];
    const result = compileSequence({id: 'c', expression: "$s' ($s)2", links: [{alias: 's', target: 's'}]}, library);
    expect(formatMoves(ok(result))).toBe("U' R' R U R U");
  });
  test('duplicate names in one scope are rejected', () => {
    const e = firstError('$a = R\n$a = U\n$a');
    expect([e.code, e.start, e.end]).toEqual(['duplicate-name', 7, 9]);
    const clash = compileLibrary([source('x', 'R'), {...source('c', '$a', [['a', 'U']]), links: [{alias: 'a', target: 'x'}]}], 'c');
    expect(errors(clash)[0]!.code).toBe('duplicate-name');
  });
  test('the same name may exist in different scopes', () => {
    const library = [source('one', '$a', [['a', 'R']]), source('two', '$a $one', [['a', 'U']], [['one', 'one']])];
    expect(formatMoves(ok(compileLibrary(library, 'two')))).toBe('U R');
  });
  test('invalid binding names are rejected', () => {
    expect(errors(compileLibrary([source('a', 'R', [['', 'R']])], 'a'))[0]!.code).toBe('invalid-name');
    expect(errors(compileLibrary([source('a', 'R', [], [['x y', 'a']])], 'a'))[0]!.code).toBe('invalid-name');
  });
  test('missing library targets are typed errors', () => {
    const e = errors(compileLibrary([source('a', '$b', [], [['b', 'ghost']])], 'a'))[0]!;
    expect(e.code).toBe('missing-library-entry');
    expect(e.owner).toBe('a');
  });
  test('only the active sequence and its dependencies are validated', () => {
    const library = [source('bad', '(R'), source('good', 'U'), source('top', '$g', [], [['g', 'good']])];
    expect(formatMoves(ok(compileLibrary(library, 'top')))).toBe('U');
    const withBad = [...library, source('top2', '$b', [], [['b', 'bad']])];
    const found = errors(compileLibrary(withBad, 'top2'));
    expect(found[0]!.owner).toBe('bad');
  });
  test('unused local definitions are validated but add no moves', () => {
    expect(text('$unused = U U\nR')).toBe('R');
    expect(firstError('$unused = U (\nR').code).toBe('missing-close');
    expect(firstError('$unused = $nowhere\nR').code).toBe('unresolved-name');
  });
  test('unused library aliases are validated but add no moves', () => {
    const library = [source('lib', 'U')];
    const used = compileSequence({id: 'a', expression: 'R', links: [{alias: 'unused', target: 'lib'}]}, library);
    expect(formatMoves(ok(used))).toBe('R');
    const broken = compileSequence({id: 'a', expression: 'R', links: [{alias: 'unused', target: 'bad'}]}, [source('bad', '(U')]);
    expect(errors(broken)[0]!.owner).toBe('bad');
  });
  test('malformed library arguments throw instead of returning user errors', () => {
    expect(() => compileLibrary([source('a', 'R'), source('a', 'U')], 'a')).toThrow();
    expect(() => compileLibrary([source('a', 'R')], 'nope')).toThrow();
    expect(() => compileLibrary([{id: 1, expression: 'R'} as never], '1')).toThrow();
    expect(() => parseComposerText(5 as never)).toThrow();
  });
});

describe('cycles', () => {
  test('direct and indirect local cycles', () => {
    expect(firstError('$a = $a\nR').code).toBe('reference-cycle');
    expect(firstError('$a = $b\n$b = $a\nR').code).toBe('reference-cycle');
    expect(firstError('$a = $b\n$b = $c\n$c = R $a\n$c').code).toBe('reference-cycle');
  });
  test('cycle diagnostic points at a definition name', () => {
    const e = firstError('R\n$a = $a');
    expect([e.start, e.end]).toEqual([2, 4]);
  });
  test('library cycles, direct and indirect', () => {
    const self = [source('a', '$a', [], [['a', 'a']])];
    expect(errors(compileLibrary(self, 'a'))[0]!.code).toBe('reference-cycle');
    const indirect = [source('a', '$b', [], [['b', 'b']]), source('b', '$a', [], [['a', 'a']])];
    expect(errors(compileLibrary(indirect, 'a')).map(e => e.code)).toContain('reference-cycle');
  });
  test('unused library aliases that close a cycle are rejected', () => {
    const library = [source('a', 'R', [], [['unused', 'b']]), source('b', 'U', [], [['unused', 'a']])];
    expect(errors(compileLibrary(library, 'a')).map(e => e.code)).toContain('reference-cycle');
  });
  test('a diamond is not a cycle', () => {
    const library = [source('leaf', 'R'), source('l', '$x', [], [['x', 'leaf']]), source('r', '$x', [], [['x', 'leaf']]), source('top', '$l $r', [], [['l', 'l'], ['r', 'r']])];
    expect(formatMoves(ok(compileLibrary(library, 'top')))).toBe('R R');
  });
});

describe('budgets (docs/acceptance.md #19)', () => {
  test('constants are the agreed values', () => {
    expect(BUDGETS).toEqual({expressionUnits: 32_768, nestingLevels: 128, repetitionCount: 10_000, expandedTurns: 10_000, localDefinitions: 100, bindings: 200});
  });
  test('32,768 UTF-16 units per expression', () => {
    expect(ok(compileComposerText(' '.repeat(32_768)))).toEqual([]);
    expect(ok(compileComposerText('R'.repeat(1) + ' '.repeat(32_767)))).toHaveLength(1);
    const e = firstError(' '.repeat(32_769));
    expect([e.code, e.category, e.start, e.end]).toEqual(['text-too-long', 'budget', 32_768, 32_769]);
    const local = firstError(`$a = ${' '.repeat(32_769)}\nR`);
    expect(local.code).toBe('text-too-long');
    expect(local.start).toBe(4 + 32_768);
    // units, not code points
    expect(firstError('R'.repeat(0) + '𐐀'.repeat(16_385)).code).toBe('text-too-long');
  });
  test('128 nesting levels', () => {
    expect(ok(compileComposerText('('.repeat(128) + 'R' + ')'.repeat(128)))).toHaveLength(1);
    const e = firstError('('.repeat(129) + 'R' + ')'.repeat(129));
    expect([e.code, e.start, e.end]).toEqual(['nesting-limit', 128, 129]);
    expect(firstError('['.repeat(129) + 'R' + ',U]'.repeat(129)).code).toBe('nesting-limit');
  });
  test('128 resolution levels', () => {
    const chain = (n: number) => Array.from({length: n}, (_, i) => `$a${i} = $a${i + 1}`).join('\n') + `\n$a${n} = R\n$a0`;
    expect(text(chain(99))).toBe('R');
    const library = Array.from({length: 130}, (_, i) => source(`s${i}`, i === 129 ? 'R' : '$n', [], i === 129 ? [] : [['n', `s${i + 1}`]]));
    const e = errors(compileLibrary(library, 's0'))[0]!;
    expect(e.code).toBe('nesting-limit');
    expect(compileLibrary(library.slice(30), 's30').ok).toBe(true);
  });
  test('the 128-level boundary: 127 linked hops plus a final R succeed, 129 levels fail', () => {
    const chain = (entries: number, unusedLinks = false) =>
      Array.from({length: entries}, (_, i) =>
        i === entries - 1 ? source(`s${i}`, 'R')
          : source(`s${i}`, '$n', [], [['n', `s${i + 1}`], ...(unusedLinks ? [['spare', `s${entries - 1}`] as [string, string]] : [])]));
    expect(formatMoves(ok(compileLibrary(chain(128), 's0')))).toBe('R'); // s0 -> ... -> s127 is 127 hops, 128 levels
    expect(compileLibrary(chain(128, true), 's0').ok).toBe(true); // unused links add no resolution levels
    const e = errors(compileLibrary(chain(129), 's0'))[0]!;
    expect(e.code).toBe('nesting-limit');
    expect(e.category).toBe('budget');
    expect(compileLibrary(chain(129, true), 's0').ok).toBe(false);
    // the same boundary through local definitions (main -> a0 -> ... -> a98 = R is 100 levels)
    const locals = Array.from({length: 99}, (_, i) => `$a${i} = ${i === 98 ? 'R' : `$a${i + 1}`}`).join('\n');
    expect(text(locals + '\n$a0')).toBe('R');
  });
  test('expansion depth is bounded', () => {
    const e = firstError('('.repeat(70) + 'R' + ")2'".repeat(70));
    expect(e.code).toBe('nesting-limit');
    expect(e.category).toBe('budget');
  });
  test('10,000 repetitions per operator', () => {
    expect(ok(compileComposerText('(R)10000'))).toHaveLength(10_000);
    const e = firstError('R (R)10001 U');
    expect([e.code, e.start, e.end]).toEqual(['count-too-large', 5, 10]);
    expect(firstError('[R,U]100000').code).toBe('count-too-large');
    expect(firstError('(R)99999999999999999999').code).toBe('count-too-large');
    expect(ok(compileComposerText('(R)00010'))).toHaveLength(10);
    expect(ok(compileComposerText('(())10000'))).toEqual([]);
  });
  test('10,000 expanded turns, never truncated', () => {
    expect(ok(compileComposerText('(R)10000'))).toHaveLength(10_000);
    expect(ok(compileComposerText('(R)9999 U'))).toHaveLength(10_000);
    const e = firstError('(R)10000 U');
    expect([e.code, e.category]).toEqual(['turn-limit', 'budget']);
    expect(firstError('((R)100)101').code).toBe('turn-limit');
    expect(compileComposerText('((R)100)101').ok).toBe(false);
    expect(firstError("R ".repeat(10_001)).code).toBe('turn-limit');
  });
  test('turn limit counts turns, not quarter-turn amounts', () => {
    expect(ok(compileComposerText('R2 '.repeat(10_000)))).toHaveLength(10_000);
  });
  test('100 local definitions and 200 bindings per sequence', () => {
    const defs = (n: number) => Array.from({length: n}, (_, i) => `$d${i} = R`).join('\n');
    expect(ok(compileComposerText(defs(100) + '\n$d99'))).toHaveLength(1);
    const e = firstError(defs(101) + '\n$d99');
    expect(e.code).toBe('too-many-definitions');
    const links = Array.from({length: 101}, (_, i) => ({alias: `l${i}`, target: 'lib'}));
    const library = [source('lib', 'U')];
    const within = compileSequence({id: 'a', expression: '$l0', locals: Array.from({length: 100}, (_, i) => ({name: `d${i}`, expression: 'R'})), links: links.slice(0, 100)}, library);
    expect(within.ok).toBe(true);
    const over = compileSequence({id: 'a', expression: '$l0', locals: Array.from({length: 100}, (_, i) => ({name: `d${i}`, expression: 'R'})), links}, library);
    expect(errors(over)[0]!.code).toBe('too-many-bindings');
  });
  test('exponential definition blowup is a typed work-limit error', () => {
    const src = Array.from({length: 40}, (_, i) => `$a${i} = $a${i + 1} $a${i + 1}`).join('\n') + '\n$a40 = R\n$a0';
    const started = performance.now();
    const found = errors(compileComposerText(src));
    expect(found.every(e => e.code === 'work-limit')).toBe(true);
    expect(performance.now() - started).toBeLessThan(20_000);
  });
  test('huge empty repetition is a typed work-limit error', () => {
    expect(firstError('((()10000)10000)10000').code).toBe('work-limit');
  });
});
