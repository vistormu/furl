// `---` setup separator (docs/language.md) and slugified library lookup for guide embeds.
import {describe, expect, test} from 'bun:test';
import {
  analyzeMovesEffect, BUDGETS, compileComposerText, compileLibrary, composerSource, CUBE_3X3X3, createPlaybackState, defaultCatalog,
  editValid, formatMoves, invertMoves, MIXUP_3X3X3, MIXUP_WIDTH, mirrorMoves, parseComposerText, reset, resolveLibrarySlug, scrub,
  slugifyName, splitSequenceSections, tokenizeForHighlight, resolveWorkspaceMoves, type CompileResult, type Move, type PuzzleState, type SequenceSource,
} from '../../src/domain/index.ts';
import {PrivateStore} from '../../src/mcp/store.ts';
import {entryText} from '../../src/ui/helpers.ts';
import type {Entry} from '../../src/storage/index.ts';

const ok = (result: CompileResult) => {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return {setup: formatMoves(result.setup), main: formatMoves(result.moves)};
};
const errors = (result: CompileResult) => {
  if (result.ok) throw new Error('expected failure');
  return result.errors;
};
const compile = (text: string, library: SequenceSource[] = [], links: [string, string][] = []) =>
  compileComposerText(text, library, links.map(([alias, target]) => ({alias, target})));

describe('setup and main parsing', () => {
  test('one --- line splits setup above from main below', () => {
    expect(ok(compile("R U\n---\nF R'"))).toEqual({setup: 'R U', main: "F R'"});
  });
  test('without --- the setup is empty and the whole text is main', () => {
    expect(ok(compile('R U F'))).toEqual({setup: '', main: 'R U F'});
  });
  test('either section may be empty', () => {
    expect(ok(compile('---\nR'))).toEqual({setup: '', main: 'R'});
    expect(ok(compile('R\n---'))).toEqual({setup: 'R', main: ''});
    expect(ok(compile('---'))).toEqual({setup: '', main: ''});
  });
  test('blanks, comments and CRLF around --- are allowed', () => {
    expect(ok(compile('R\n  ---  # setup ends\nU'))).toEqual({setup: 'R', main: 'U'});
    expect(ok(compile('R\r\n---\r\nU'))).toEqual({setup: 'R', main: 'U'});
    expect(ok(compile('# head\nR # a\n\n---\n\nU # b'))).toEqual({setup: 'R', main: 'U'});
  });
  test('sections keep absolute offsets and the full length', () => {
    const input = "R U\n--- # x\nF $a\n$a = D";
    const parsed = parseComposerText(input);
    expect(parsed.separator).toEqual({start: 4, end: 7});
    expect(parsed.setup).toBe('R U');
    expect(parsed.main).toHaveLength(input.length);
    expect(parsed.main.trim()).toBe('# x\nF $a');
    // a main-section diagnostic points into the original text
    const e = errors(compile('R U\n---\nF (U'))[0]!;
    expect([e.code, e.start, e.end]).toEqual(['missing-close', 12, 12]);
    const s = errors(compile('R (U\n---\nF'))[0]!;
    expect([s.code, s.start, s.end, s.incomplete]).toEqual(['missing-close', 4, 4, true]);
  });
  test('only a line of exactly three dashes is a separator', () => {
    expect(errors(compile('R\n----\nU'))[0]!.code).toBe('bad-character');
    expect(errors(compile('R ---\nU'))[0]!.code).toBe('bad-character');
    expect(errors(compile('R\n- - -\nU'))[0]!.code).toBe('bad-character');
    expect(splitSequenceSections('R\n# ---\nU').separator).toBeUndefined();
  });
  test('a --- inside a definition line is not a separator, and hyphenated names still parse', () => {
    expect(parseComposerText('$a = ---\nR').separator).toBeUndefined();
    expect(ok(compile("$t-perm = R U\n---\n$t-perm'"))).toEqual({setup: '', main: "U' R'"});
  });
});

describe('duplicate separator', () => {
  test('a second --- line is a syntax diagnostic on its dashes', () => {
    const errs = errors(compile('R\n---\nU\n---\nF'));
    expect(errs.map(e => [e.code, e.category, e.start, e.end])).toEqual([['duplicate-separator', 'syntax', 8, 11]]);
  });
  test('every extra separator is reported', () => {
    expect(errors(compile('---\n---\n---')).map(e => [e.code, e.start])).toEqual([['duplicate-separator', 4], ['duplicate-separator', 8]]);
  });
  test('a dependency with two separators fails its dependants', () => {
    const lib = composerSource('lib', 'R\n---\nU\n---\nF');
    const e = errors(compile('$x', [lib], [['x', 'lib']]))[0]!;
    expect([e.code, e.owner]).toEqual(['duplicate-separator', 'lib']);
  });
});

describe('scope', () => {
  test('definitions above --- are in scope below it', () => {
    expect(ok(compile("$a = R U\n$a\n---\n$a'"))).toEqual({setup: 'R U', main: "U' R'"});
  });
  test('the composition has one scope: a definition below --- is visible above it', () => {
    expect(ok(compile('$a\n---\n$a = F\n$a $a'))).toEqual({setup: 'F', main: 'F F'});
  });
  test('names are unique across both sections', () => {
    expect(errors(compile('$a = R\n---\n$a = U\n$a'))[0]!.code).toBe('duplicate-name');
  });
  test('an unresolved name in setup is a binding diagnostic', () => {
    const e = errors(compile('$nope\n---\nR'))[0]!;
    expect([e.code, e.start, e.end]).toEqual(['unresolved-name', 0, 5]);
  });
});

describe('library $ref', () => {
  const lib = composerSource('lib', 'D D\n---\nR U');
  test('a reference expands only the main section of the saved entry', () => {
    expect(ok(compile('$x F', [lib], [['x', 'lib']]))).toEqual({setup: '', main: 'R U F'});
  });
  test('a reference inside the setup also uses the main section', () => {
    expect(ok(compile('$x\n---\n$x\'', [lib], [['x', 'lib']]))).toEqual({setup: 'R U', main: "U' R'"});
  });
  test('a dependency setup is validated but not played', () => {
    const broken = composerSource('lib', '(D\n---\nR');
    const e = errors(compile('$x', [broken], [['x', 'lib']]))[0]!;
    expect([e.code, e.owner]).toEqual(['missing-close', 'lib']);
  });
  test('an active entry compiled from the library keeps its own setup', () => {
    const result = compileLibrary([lib], 'lib');
    expect(ok(result)).toEqual({setup: 'D D', main: 'R U'});
  });
});

describe('budgets', () => {
  test('setup and main share the expanded-turn budget', () => {
    const half = BUDGETS.expandedTurns / 2;
    expect(compile(`(R)${half}\n---\n(U)${half}`).ok).toBe(true);
    const e = errors(compile(`(R)${half}\n---\n(U)${half + 1}`))[0]!;
    expect(e.code).toBe('turn-limit');
    const s = errors(compile(`((R)${half})3\n---\nU`))[0]!;
    expect([s.code, s.start, s.end]).toEqual(["turn-limit", 0, 10]);
  });
});

describe('playback and analytics', () => {
  const P = CUBE_3X3X3;
  const result = compile("R U\n---\nF R'");
  if (!result.ok) throw new Error('compile failed');
  const start = P.applyMoves(P.solvedState(), result.setup);
  test('step 0 is the post-setup state and the step count covers only main', () => {
    let state = editValid(createPlaybackState(), result.moves.length);
    expect([state.cursor, state.length]).toEqual([0, 2]);
    expect(P.applyMoves(start, result.moves.slice(0, state.cursor))).toEqual(start);
    expect(start).not.toEqual(P.solvedState());
    state = reset(scrub(state, 2));
    expect(state.cursor).toBe(0);
    expect(P.applyMoves(start, result.moves.slice(0, state.cursor))).toEqual(start);
  });
  test('analytics measures the main section alone, not setup plus main', () => {
    const mainOnly = P.analyzeEffect(P.applyMoves(P.solvedState(), result.moves));
    const whole = P.analyzeEffect(P.applyMoves(start, result.moves));
    const direct = compile("F R'");
    if (!direct.ok) throw new Error('compile failed');
    expect(mainOnly).toEqual(P.analyzeEffect(P.applyMoves(P.solvedState(), direct.moves)));
    expect(mainOnly).not.toEqual(whole);
  });
});

describe('transforms', () => {
  const result = compile("R U\n---\nF F R'");
  if (!result.ok) throw new Error('compile failed');
  test('invert, simplify and mirror apply to main and leave setup untouched', () => {
    const P = CUBE_3X3X3;
    expect(formatMoves(invertMoves(result.moves))).toBe("R F' F'");
    expect(formatMoves(P.simplifyMoves(result.moves))).toBe("F2 R'");
    const plane = P.mirrorPlanes[0]!.id;
    expect(mirrorMoves(P, plane, result.moves)).not.toEqual(result.moves);
    expect(formatMoves(result.setup)).toBe('R U');
  });
  test('saving and reloading keeps setup and separator', () => {
    const text = "$a = R\n$a U\n---\nF $a'";
    const parsed = parseComposerText(text);
    const entry: Entry = {
      version: 1, id: '00000000-0000-4000-8000-000000000000', puzzle: '3x3x3', notation: 1, name: null,
      expression: parsed.expression.trim(), bindings: parsed.definitions.map(d => ({kind: 'local', name: d.name, expression: d.expression.trim()})),
    };
    expect(ok(compile(entryText(entry)))).toEqual({setup: 'R U', main: "F R'"});
  });
});

describe('highlighting', () => {
  test('--- is one setup-separator token and its comment stays a comment', () => {
    const input = "R\n --- # s\n$a = U\n$a'";
    expect(tokenizeForHighlight(input).map(t => `${t.kind}:${input.slice(t.start, t.end)}`)).toEqual([
      'move:R', 'setup-separator:---', 'comment:# s', 'definition:$a', 'assign:=', 'move:U', "reference:$a", "inverse:'",
    ]);
  });
  test('an extra separator is still highlighted as a separator', () => {
    expect(tokenizeForHighlight('---\n---').map(t => t.kind)).toEqual(['setup-separator', 'setup-separator']);
  });
});

describe('resolveLibrarySlug', () => {
  type E = {id: string; name: string | null};
  const entries: E[] = [{id: '1', name: 'T Perm'}, {id: '2', name: 'Sune'}, {id: '3', name: null}, {id: '4', name: 'sune'}];
  test('slugifies names into lowercase letter/digit words joined by -', () => {
    expect(slugifyName('T Perm')).toBe('t-perm');
    expect(slugifyName('  J-perm (b) #2 ')).toBe('j-perm-b-2');
    expect(slugifyName('Café Ñ')).toBe('café-ñ');
    expect(slugifyName('!!!')).toBe('');
  });
  test('an exact name match wins', () => {
    expect(resolveLibrarySlug(entries, 'Sune')).toEqual({ok: true, entry: entries[1]!, by: 'exact'});
    expect(resolveLibrarySlug(entries, 'sune')).toEqual({ok: true, entry: entries[3]!, by: 'exact'});
  });
  test('otherwise the slug matches', () => {
    expect(resolveLibrarySlug(entries, 't-perm')).toEqual({ok: true, entry: entries[0]!, by: 'slug'});
  });
  test('a slug collision is an ambiguity diagnostic', () => {
    const colliding: E[] = [{id: 'a', name: 'T Perm'}, {id: 'b', name: 't perm'}];
    const r = resolveLibrarySlug(colliding, 't-perm');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.code).toBe('ambiguous-reference');
    expect(r.candidates.map(c => c.id)).toEqual(['a', 'b']);
    expect(r.message).toContain('$t-perm');
  });
  test('duplicate exact names are ambiguous too', () => {
    const r = resolveLibrarySlug([{id: 'a', name: 'x'}, {id: 'b', name: 'x'}], 'x');
    expect(r.ok ? '' : r.code).toBe('ambiguous-reference');
  });
  test('no match, an unnamed entry or an empty name is unresolved', () => {
    for (const ref of ['nothing', '', 'T-Perm']) {
      const r = resolveLibrarySlug(entries, ref);
      expect(r.ok ? '' : r.code).toBe('unresolved-name');
    }
  });
});

describe('state-dependent puzzles', () => {
  const P = MIXUP_3X3X3;
  const physical = (moves: Move[]) => resolveWorkspaceMoves(P, P.defaultPrimitives, P.defaultView, moves);
  // `s` is blocked right after `m` from solved, but legal once the `m'` setup is undone by `m`
  const compiled = compileComposerText("m'\n---\nm s", [], [], {catalog: defaultCatalog(P)});
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.errors));
  const result = {setup: physical(compiled.setup), moves: physical(compiled.moves)};
  const start = P.applyMoves(P.solvedState(), result.setup);
  const shown = P.applyMoves(start, result.moves);
  test('main is legal after setup though not from solved', () => {
    expect(() => P.applyMoves(P.solvedState(), result.moves)).toThrow();
  });
  test('analytics is the main effect from the post-setup state to the displayed state', () => {
    // slot effect start -> shown: which start slot each shown piece came from, and its orientation change
    const relative: Record<string, {pieces: number[]; orientation: number[]}> = {};
    for (const [orbit, width] of Object.entries(MIXUP_WIDTH)) {
      const from = start[orbit]!, to = shown[orbit]!;
      const pieces = to.pieces.map(piece => from.pieces.indexOf(piece));
      relative[orbit] = {pieces, orientation: to.orientation.map((o, slot) => (o - from.orientation[pieces[slot]!]! + width) % width)};
    }
    const analysis = analyzeMovesEffect(P, result.moves);
    expect(analysis).toEqual(P.analyzeEffect(relative as PuzzleState));
    expect(analysis.identity).toBe(false);
    for (let cursor = 0; cursor <= result.moves.length; cursor++) expect(() => analyzeMovesEffect(P, result.moves.slice(0, cursor))).not.toThrow();
  });
});

describe('MCP tools', () => {
  test('apply_sequence plays setup first, starts playback after it and checks blocked turns against the true state', () => {
    const store = new PrivateStore();
    const call = (name: string, args: object) => store.call(name as never, args) as {result?: any; error?: any};
    const s = call('create_session', {request_id: 'c', source: {puzzle_id: 'mixup-3x3x3'}}).result;
    const applied = call('apply_sequence', {target: s.target, expected_revision: s.revision, request_id: 'a', expression: "m'\n---\nm s"});
    expect(applied.error).toBeUndefined();
    expect(applied.result.turns).toBe(2);
    const session = store.sessions.get(s.target)!;
    const P = MIXUP_3X3X3;
    const setup = compileComposerText("m'", [], [], {catalog: defaultCatalog(P)});
    if (!setup.ok) throw new Error('compile failed');
    expect(session.start).toEqual(P.applyMoves(P.solvedState(), resolveWorkspaceMoves(P, P.defaultPrimitives, P.defaultView, setup.moves)));
    expect(session.state).toEqual(MIXUP_3X3X3.applyMoves(session.start, session.moves));
    expect([session.playback.cursor, session.playback.length]).toEqual([2, 2]);
    // a turn blocked in main after the setup is reported with its index over setup then main
    const fresh = call('create_session', {request_id: 'd', source: {puzzle_id: 'mixup-3x3x3'}}).result;
    const blocked = call('apply_sequence', {target: fresh.target, expected_revision: fresh.revision, request_id: 'b', expression: 'R\n---\nm s'});
    expect(blocked.error).toMatchObject({code: 'blocked_turn', index: 2});
    const inSetup = call('apply_sequence', {target: fresh.target, expected_revision: fresh.revision, request_id: 'e', expression: 'm s\n---\nR'});
    expect(inSetup.error).toMatchObject({code: 'blocked_turn', index: 1});
  });
  test('evaluate_sequences applies each candidate setup before its main turns', () => {
    const store = new PrivateStore();
    const r = (store.call('evaluate_sequences', {puzzle: 'mixup-3x3x3', sequences: ["m'\n---\nm s", 'm s', "R U F\n---\nF' U' R'"]}) as any).result;
    expect(r.results.map((x: any) => x.ok)).toEqual([true, false, true]);
    expect(r.results[0].turns).toBe(2);
    expect(r.results[2]).toMatchObject({turns: 3, solved: true});
  });
});

describe('length guard', () => {
  test('an oversized expression is rejected before the separator split', () => {
    const big = 'R '.repeat(BUDGETS.expressionUnits / 2) + '\n---\nU';
    const e = errors(compileLibrary([{id: 'a', expression: big}], 'a'))[0]!;
    expect([e.code, e.start, e.end]).toEqual(['text-too-long', BUDGETS.expressionUnits, big.length]);
  });
});

describe('separator padding', () => {
  test('any whitespace the lexer skips may pad ---, NBSP included', () => {
    expect(ok(compile('R\n --- \nU'))).toEqual({setup: 'R', main: 'U'});
  });
});
