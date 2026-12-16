import {describe, expect, test} from 'bun:test';
import {compileGuideEmbed, compileGuideEmbeds, compileScratchpadSequence, extractGuideEmbeds, getPuzzle, invertMoves, MIXUP_3X3X3, type GuideEmbedLibraryEntry} from '../../src/domain/index.ts';
import {createLivePool} from '../../src/renderer/pool.ts';
import {guideTitleFromBody} from '../../src/storage/guide-codec.ts';
import {guideDefaultTab, guideTitleProblem, highlightGuideMarkdown} from '../../src/ui/guide-editor.ts';

const P = getPuzzle('3x3x3')!;
const workspace = {puzzleId: P.id, primitives: P.defaultPrimitives, defaultView: P.defaultView};
const entry = (name: string | null, expression: string, id: string = crypto.randomUUID()): GuideEmbedLibraryEntry => ({id, name, expression, bindings: []});

describe('embed extraction', () => {
  test('finds player and result fences in document order and ignores other code', () => {
    const body = [
      '# T', '', '```player', '$sune\'', '---', '$sune', '```', '', '```js', 'x', '```', '',
      '- item', '', '  ```result', '  R U', '  ```', '', '~~~result extra', 'F', '~~~', '', '    ```player', '    indented',
    ].join('\n');
    expect(extractGuideEmbeds(body)).toEqual([
      {index: 0, kind: 'player', source: "$sune'\n---\n$sune"},
      {index: 1, kind: 'result', source: 'R U'},
      {index: 2, kind: 'result', source: 'F'},
    ]);
  });

  test('::scratchpad lines keep document order with fences', () => {
    const body = '# T\n\n```player\nR\n```\n\n  ::scratchpad  \n\ntext\n::scratchpad\nmore\n\n```result\nU\n```\n\n```md\n::scratchpad\n```\n\n- ::scratchpad\n';
    expect(extractGuideEmbeds(body)).toEqual([
      {index: 0, kind: 'player', source: 'R'},
      {index: 1, kind: 'scratchpad', source: ''},
      {index: 2, kind: 'scratchpad', source: ''},
      {index: 3, kind: 'result', source: 'U'},
      {index: 4, kind: 'scratchpad', source: ''},
    ]);
    expect(extractGuideEmbeds('# T\n\n::scratchpad x\n`::scratchpad`\n    ::scratchpad\n')).toEqual([]);
  });

  test('::scratchpad must be its own line, even under a paragraph or above a setext underline', () => {
    const scratch = {index: 0, kind: 'scratchpad', source: ''} as const;
    for (const body of ['x::scratchpad\n', 'text x::scratchpad\nmore\n', 'x ::scratchpad\n', '::scratchpad x\n'])
      expect(extractGuideEmbeds(body)).toEqual([]);
    expect(extractGuideEmbeds('x\n::scratchpad\n---\n')).toEqual([scratch]);
    expect(extractGuideEmbeds('x\n::scratchpad\n===\n')).toEqual([scratch]);
    expect(extractGuideEmbeds('x\ny\n::scratchpad\nz\n')).toEqual([scratch]);
    // a setext heading without the directive is still a heading
    expect(extractGuideEmbeds('Title\n---\n::scratchpad\n')).toEqual([scratch]);
  });

  test('a fence inside a longer fence is text, not an embed', () => {
    expect(extractGuideEmbeds('````md\n```player\nR\n```\n````\n')).toEqual([]);
  });
});

describe('embed compilation', () => {
  const sune = entry('Sune', "R U R' U R U2 R'");
  const tperm = entry('T Perm', "R U R' U' R' F R2 U' R' U' R U R' F'");

  test('setup separator and slug references', () => {
    const [player] = compileGuideEmbeds("# x\n```player\n$sune'\n---\n$t-perm\n```", workspace, [sune, tperm]);
    if (!player?.ok) throw new Error(JSON.stringify(player));
    expect(player.setup).toHaveLength(7);
    expect(player.moves).toHaveLength(14);
    expect(player.labels.slice(0, 3)).toEqual(['R', 'U', "R'"]);
  });

  test('exact name wins and locals shadow the library', () => {
    const exact = compileGuideEmbed({index: 0, kind: 'result', source: '$Sune'}, workspace, [sune, entry('sune', 'U')]);
    expect(exact.ok && exact.moves.length).toBe(7);
    const local = compileGuideEmbed({index: 0, kind: 'result', source: '$sune = R\n$sune'}, workspace, [sune]);
    expect(local.ok && local.moves.length).toBe(1);
  });

  test('ambiguous and unresolved references are diagnostics with ranges', () => {
    const ambiguous = compileGuideEmbed({index: 0, kind: 'player', source: 'R $t-perm'}, workspace, [tperm, entry('t perm!', 'U')]);
    expect(ambiguous.ok ? null : ambiguous.diagnostics[0]).toMatchObject({code: 'ambiguous-reference', start: 2, end: 9});
    const missing = compileGuideEmbed({index: 0, kind: 'player', source: '$nope'}, workspace, []);
    expect(missing.ok ? null : missing.diagnostics[0]?.code).toBe('unresolved-name');
  });

  test('syntax errors, cycles, extra separators and library faults', () => {
    const code = (source: string, library: GuideEmbedLibraryEntry[] = []) => {
      const r = compileGuideEmbed({index: 0, kind: 'result', source}, workspace, library);
      return r.ok ? 'ok' : r.diagnostics[0]!.code;
    };
    expect(code('R (U')).toBe('missing-close');
    expect(code('Q')).toBe('unknown-primitive');
    expect(code('$a = $b\n$b = $a\n$a')).toBe('reference-cycle');
    expect(code('R\n---\nU\n---\nF')).toBe('duplicate-separator');
    expect(code('$broken', [entry('broken', 'R (')])).toBe('missing-close');
  });

  test('blocked turns are checked over setup and main', () => {
    const mixup = {puzzleId: MIXUP_3X3X3.id, primitives: MIXUP_3X3X3.defaultPrimitives, defaultView: MIXUP_3X3X3.defaultView};
    expect(compileGuideEmbed({index: 0, kind: 'player', source: "m'\n---\nm s"}, mixup, []).ok).toBe(true);
    const blocked = compileGuideEmbed({index: 0, kind: 'player', source: 'm s'}, mixup, []);
    expect(blocked.ok ? null : blocked.diagnostics[0]).toMatchObject({code: 'blocked-move', message: 's is blocked at step 2: an edge blocks the slice'});
  });

  test('saved links resolve transitively and report cycles', () => {
    const c = entry('C', 'F');
    const b = {...entry('B', 'U $c'), bindings: [{kind: 'saved' as const, name: 'c', targetId: c.id}]};
    const a = {...entry('A', 'R $b'), bindings: [{kind: 'saved' as const, name: 'b', targetId: b.id}]};
    const chain = compileGuideEmbed({index: 0, kind: 'result', source: '$a $a'}, workspace, [a, b, c]);
    expect(chain.ok && chain.labels).toEqual(['R', 'U', 'F', 'R', 'U', 'F']);
    const x = entry('X', 'R $y', 'x-id'), y = entry('Y', 'U $x', 'y-id');
    const loopX = {...x, bindings: [{kind: 'saved' as const, name: 'y', targetId: 'y-id'}]};
    const loopY = {...y, bindings: [{kind: 'saved' as const, name: 'x', targetId: 'x-id'}]};
    const cycle = compileGuideEmbed({index: 0, kind: 'player', source: '$x'}, workspace, [loopX, loopY]);
    expect(cycle.ok ? null : cycle.diagnostics[0]).toMatchObject({code: 'reference-cycle'});
  });

  test('unknown puzzle', () => {
    const r = compileGuideEmbed({index: 0, kind: 'result', source: 'R'}, {...workspace, puzzleId: 'nope'}, []);
    expect(r.ok ? null : r.diagnostics[0]?.code).toBe('unknown-puzzle');
  });
});

describe('guide title and editor', () => {
  test('H1 title parsing', () => {
    expect(guideTitleFromBody('# Sune and Antisune\n\ntext')).toBe('Sune and Antisune');
    expect(guideTitleFromBody('#   \ntext')).toBeNull();
    expect(guideTitleFromBody('## Sub\n')).toBeNull();
    expect(guideTitleFromBody('# #')).toBeNull();
    expect(guideTitleFromBody('# ###\ntext')).toBeNull();
    expect(guideTitleFromBody('    # code')).toBeNull();
    expect(guideTitleFromBody('   # Indented ok #')).toBe('Indented ok');
    expect(guideTitleFromBody('# C# notes')).toBe('C# notes');
    expect(guideTitleProblem('# ok\n')).toBeNull();
    expect(guideTitleProblem('text only')).toBe('■ guide needs a # Title heading');
  });

  test('default tab', () => {
    expect(guideDefaultTab('# untitled\n\n', '')).toBe('edit');
    expect(guideDefaultTab('# untitled\n\nmore', '')).toBe('read');
    expect(guideDefaultTab('# Sune\n', '?edit=1')).toBe('edit');
    expect(guideDefaultTab('# Sune\n', '')).toBe('read');
  });

  test('highlighting marks headings, fences, separators, refs and modifiers', () => {
    const html = highlightGuideMarkdown("# T\n\nuse `$sune` here\n```player\n$sune'\n---\nR2 U\n```\n");
    expect(html).toContain('<span class="md-heading"># T</span>');
    expect(html).toContain('<span class="md-code">`$sune`</span>');
    expect(html).toContain('<span class="md-fence">```player</span>');
    expect(html).toContain('<span class="token-linked">$sune</span><span class="token-inverse">\'</span>');
    expect(html).toContain('<span class="md-separator">---</span>');
    expect(html).toContain('R<span class="token-count">2</span>');
    expect(highlightGuideMarkdown('# T\n::scratchpad\n')).toContain('<span class="md-fence">::scratchpad</span>');
  });
});

describe('scratchpad', () => {
  const sune = entry('Sune', "R U R' U R U2 R'");

  test('the block compiles empty, so guide tools never fail on it', () => {
    expect(compileGuideEmbeds('# T\n::scratchpad\n', workspace, [])).toEqual([{index: 0, kind: 'scratchpad', source: '', ok: true, setup: [], moves: [], labels: []}]);
  });

  test("input x compiles as x' --- x", () => {
    expect(compileScratchpadSequence('  \n ', workspace, [])).toEqual({ok: true, setup: [], moves: [], labels: []});
    const r = compileScratchpadSequence("R U R'", workspace, []);
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.labels).toEqual(['R', 'U', "R'"]);
    expect(r.setup).toEqual(invertMoves(r.moves));
    expect(P.applyMoves(P.applyMoves(P.solvedState(), r.setup), r.moves)).toEqual(P.solvedState());
  });

  test('$name resolves locals and the library by name or slug', () => {
    const linked = compileScratchpadSequence('$sune', workspace, [sune]);
    expect(linked.ok && linked.labels).toEqual(['R', 'U', "R'", 'U', 'R', 'U2', "R'"]);
    const local = compileScratchpadSequence('$a = R U\n$a $a', workspace, []);
    expect(local.ok && local.labels).toEqual(['R', 'U', 'R', 'U']);
    const missing = compileScratchpadSequence('R $nope', workspace, []);
    expect(missing.ok ? null : missing.diagnostics[0]).toMatchObject({start: 2, end: 7});
  });

  test('diagnostics for bad input and an explicit ---, never throwing', () => {
    const separator = compileScratchpadSequence('R\n---\nU', workspace, []);
    expect(separator.ok ? null : separator.diagnostics[0]).toMatchObject({code: 'duplicate-separator', start: 2, end: 5});
    for (const text of ['R (', 'Q', '$', "'", '(((']) expect(compileScratchpadSequence(text, workspace, []).ok).toBe(false);
    expect(compileScratchpadSequence('R', {...workspace, puzzleId: 'nope'}, [])).toMatchObject({ok: false});
  });

  test('bandaged: x only needs to be legal after its inverse', () => {
    const pocket = getPuzzle('pocket-cube')!;
    const ws = {puzzleId: pocket.id, primitives: pocket.defaultPrimitives, defaultView: pocket.defaultView};
    // L D' is blocked from solved at D', but legal after its inverse D L'
    expect(compileGuideEmbed({index: 0, kind: 'player', source: "L D'"}, ws, []).ok).toBe(false);
    const legal = compileScratchpadSequence("L D'", ws, []);
    expect(legal.ok).toBe(true);
    // D L' needs L D' as setup, which is blocked at its second turn
    const blocked = compileScratchpadSequence("D L'", ws, []);
    expect(blocked.ok ? null : blocked.diagnostics[0]).toMatchObject({code: 'blocked-move'});
    expect(blocked.ok ? '' : blocked.diagnostics[0]!.message).toContain('setup');
  });
});

describe('live WebGL pool', () => {
  test('evicts least recently used past capacity', () => {
    const pool = createLivePool<number>(4);
    for (const k of [1, 2, 3, 4]) expect(pool.acquire(k)).toEqual([]);
    expect(pool.acquire(1)).toEqual([]);
    expect(pool.acquire(5)).toEqual([2]);
    expect(pool.keys()).toEqual([3, 4, 1, 5]);
    pool.release(3);
    expect(pool.acquire(6)).toEqual([]);
    expect(pool.has(3)).toBe(false);
    for (let k = 10; k < 30; k++) pool.acquire(k);
    expect(pool.keys()).toEqual([26, 27, 28, 29]);
    expect(() => createLivePool(0)).toThrow();
  });
});

describe('math blocks', () => {
  test('a display math block hides scratchpad and fence-like lines from embed extraction', () => {
    const body = '# T\n\n$$\n\\text{::scratchpad} \\text{```player}\n\nx\n$$\n\n```result\nU\n```\n\ntext $x$ and $$y$$\n';
    expect(extractGuideEmbeds(body)).toEqual([{index: 0, kind: 'result', source: 'U'}]);
  });

  test('an unmatched $$ never closes on a $$ inside a fence or past a scratchpad line', () => {
    const body = '$$\nx\n\n```player\nR\n$$\n```\n\n$$\ny\n::scratchpad\n$$\n\n```result\nU\n```\n';
    expect(extractGuideEmbeds(body)).toEqual([
      {index: 0, kind: 'player', source: 'R\n$$'},
      {index: 1, kind: 'scratchpad', source: ''},
      {index: 2, kind: 'result', source: 'U'},
    ]);
  });

  test('a matched multi-line $$ block may contain blank lines', () => {
    const body = '$$\na\n\nb\n$$\n\n```player\nR\n```\n';
    expect(extractGuideEmbeds(body)).toEqual([{index: 0, kind: 'player', source: 'R'}]);
  });

  test('currency and escaped dollars never open math that swallows embeds', () => {
    const body = 'costs $5 and $10\n\n\\$$\n\n::scratchpad\n\n```player\nR\n```\n';
    expect(extractGuideEmbeds(body).map(b => b.kind)).toEqual(['scratchpad', 'player']);
  });
});
