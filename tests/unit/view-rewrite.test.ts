import {describe, expect, test} from 'bun:test';
import {
  buildCatalog, compileLibrary, composerSource, getPuzzle, POCKET_CUBE, resolveWorkspaceMoves, rewriteEntryForView, rewriteGuideEmbedsForView,
  rewritePrimitivesForView, rewriteSequenceForView, validateMoves, type Move, type Primitive, type PuzzleDefinition,
} from '../../src/domain/index.ts';

const CUBE = getPuzzle('3x3x3')!;
const POCKET = POCKET_CUBE.definition;
const UFR = 'iso-ufr', UBR = 'iso-ubr';
const rewrite = (p: PuzzleDefinition, from: string, to: string, text: string, primitives: readonly Primitive[] = p.defaultPrimitives) => rewriteSequenceForView(p, primitives, from, to, text);
// the Pocket Cube names its UFR corner view `front`
const ufr = (p: PuzzleDefinition) => p.defaultView;

/** the physical moves a sequence text performs in a view, or the compile error */
function physical(p: PuzzleDefinition, primitives: readonly Primitive[], view: string, text: string): Move[] {
  const result = compileLibrary([composerSource('t', text)], 't', {catalog: buildCatalog(p, primitives)});
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return resolveWorkspaceMoves(p, primitives, view, [...result.setup, ...result.moves]);
}

describe('rewriteSequenceForView', () => {
  for (const p of [CUBE, POCKET]) {
    test(`${p.id}: UFR to UBR renames moves and keeps every other character`, () => {
      expect(rewrite(p, ufr(p), UBR, "R U R'")).toBe("F U F'");
      expect(rewrite(p, ufr(p), UBR, '[R, U]')).toBe('[F, U]');
      expect(rewrite(p, ufr(p), UBR, '[F: R]')).toBe('[L: F]');
      expect(rewrite(p, ufr(p), UBR, '$a = R U\n$a2 # comment R')).toBe('$a = F U\n$a2 # comment R');
      expect(rewrite(p, ufr(p), UBR, '$sune $sune')).toBe('$sune $sune');
      expect(rewrite(p, ufr(p), UBR, "R --- U R'")).toBe("F --- U F'");
      expect(rewrite(p, ufr(p), UBR, "  (R2 U')3\n\n# R U\nR2' ")).toBe("  (F2 U')3\n\n# R U\nF2' ");
    });

    test(`${p.id}: unknown tokens and an unchanged view are left alone`, () => {
      expect(rewrite(p, ufr(p), UBR, 'Q R $R ?')).toBe('Q F $R ?');
      expect(rewrite(p, UFR, UFR, "R U R'")).toBe("R U R'");
      expect(rewrite(p, ufr(p), UBR, '')).toBe('');
    });

    test(`${p.id}: UFR to UBR and back restores the original text`, () => {
      const text = "# alg\n$a = R U R' U'\n[R, U] $a 2 (F2 D')2 --- x2 L'";
      const there = rewrite(p, ufr(p), UBR, text);
      expect(there).not.toBe(text);
      expect(rewrite(p, UBR, ufr(p), there)).toBe(text);
    });
  }

  test('3x3x3: every view pair keeps slices, wide turns and rotations physically equal, and round-trips', () => {
    const text = "R U R' M x' r Rw2 S E' y F2' z' L D B2 (M U)3";
    for (const from of CUBE.views) for (const to of CUBE.views) {
      const out = rewrite(CUBE, from.id, to.id, text);
      expect(physical(CUBE, CUBE.defaultPrimitives, to.id, out)).toEqual(physical(CUBE, CUBE.defaultPrimitives, from.id, text));
      expect(rewrite(CUBE, to.id, from.id, out)).toBe(text);
    }
  });

  test('3x3x3: a flipped turn toggles its inverse mark instead of doubling it', () => {
    for (const to of CUBE.views) {
      for (const text of ["M", "M'", 'M2', "x", "x'", "S2'"]) {
        const out = rewrite(CUBE, UFR, to.id, text);
        expect(out).not.toContain("''");
        expect(physical(CUBE, CUBE.defaultPrimitives, to.id, out)).toEqual(physical(CUBE, CUBE.defaultPrimitives, UFR, text));
      }
    }
  });

  test('pocket cube: every legal sequence stays legal and performs the same physical moves', () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const faces = ['U', 'D', 'L', 'R', 'F', 'B'];
    const suffixes = ['', "'", '2'];
    let tested = 0;
    for (let round = 0; round < 60; round++) {
      let state = POCKET.solvedState();
      const parts: string[] = [];
      for (let step = 0; step < 12; step++) {
        const part = faces[next(6)]! + suffixes[next(3)]!;
        const moves = physical(POCKET, POCKET.defaultPrimitives, ufr(POCKET), part);
        if (!validateMoves(POCKET, moves, state).ok) continue;
        state = POCKET.applyMoves(state, moves);
        parts.push(part);
      }
      const text = parts.join(' ');
      const out = rewrite(POCKET, ufr(POCKET), UBR, text);
      const before = physical(POCKET, POCKET.defaultPrimitives, ufr(POCKET), text);
      expect(physical(POCKET, POCKET.defaultPrimitives, UBR, out)).toEqual(before);
      expect(validateMoves(POCKET, physical(POCKET, POCKET.defaultPrimitives, UBR, out))).toEqual({ok: true});
      expect(rewrite(POCKET, UBR, ufr(POCKET), out)).toBe(text);
      tested += parts.length;
    }
    expect(tested).toBeGreaterThan(100);
  });

  test('a custom primitive keeps its symbol and is remapped so it turns the same layer', () => {
    const primitives: Primitive[] = [...CUBE.defaultPrimitives, {symbol: 'X', move: 'R'}, {symbol: 'h', move: 'U2'}];
    const next = rewritePrimitivesForView(CUBE, primitives, UFR, UBR);
    expect(next.find(p => p.symbol === 'X')).toEqual({symbol: 'X', move: 'F'});
    expect(next.find(p => p.symbol === 'R')).toEqual({symbol: 'R', move: 'R'});
    expect(next.find(p => p.symbol === 'h')).toEqual({symbol: 'h', move: 'U2'});
    const text = "X R X' h U";
    const out = rewrite(CUBE, UFR, UBR, text, primitives);
    expect(out).toBe("X F X' h U");
    expect(physical(CUBE, next, UBR, out)).toEqual(physical(CUBE, primitives, UFR, text));
    expect(rewritePrimitivesForView(CUBE, next, UBR, UFR)).toEqual(primitives);
  });

  test('a standard symbol remapped to another move counts as custom', () => {
    const primitives: Primitive[] = CUBE.defaultPrimitives.map(p => p.symbol === 'R' ? {symbol: 'R', move: 'L'} : p);
    const next = rewritePrimitivesForView(CUBE, primitives, UFR, UBR);
    expect(next.find(p => p.symbol === 'R')!.move).not.toBe('L');
    expect(rewrite(CUBE, UFR, UBR, "R U", primitives)).toBe('R U');
    expect(physical(CUBE, next, UBR, 'R U')).toEqual(physical(CUBE, primitives, UFR, 'R U'));
  });

  test('a removed target primitive falls back to the puzzle name', () => {
    const primitives = CUBE.defaultPrimitives.filter(p => p.symbol !== 'F');
    expect(rewrite(CUBE, UFR, UBR, 'R', primitives)).toBe('F');
  });
});

describe('rewriteEntryForView', () => {
  test('rewrites the expression and local definitions, not saved links', () => {
    const entry: Parameters<typeof rewriteEntryForView>[4] & {id: string} = {id: 'e', expression: "$a R U'", bindings: [{kind: 'local', name: 'a', expression: 'R U'}, {kind: 'saved', name: 'b', targetId: 'z'}]};
    const saved = {kind: 'saved', name: 'b', targetId: 'z'} as const;
    const out = rewriteEntryForView(CUBE, CUBE.defaultPrimitives, UFR, UBR, entry);
    expect(out.expression).toBe("$a F U'");
    expect(out.bindings).toEqual([{kind: 'local', name: 'a', expression: 'F U'}, saved]);
  });
});

describe('rewriteGuideEmbedsForView', () => {
  const body = [
    '# Guide R U', '', 'Turn R then F. $sune is great; R U R\' in prose.', '', '```player', "R U R' # R", '$sune', '```', '', '```js', "R U R'", '```', '',
    '- item', '', '  ```result', '  [R, U]', '  ---', '  F2', '  ```', '', '::scratchpad', '', '~~~player extra', '$a = R', '$a F', '~~~', '', '    ```player', '    R', '',
  ].join('\n');

  test('rewrites literal moves in player and result blocks only', () => {
    const out = rewriteGuideEmbedsForView(CUBE, CUBE.defaultPrimitives, UFR, UBR, body);
    expect(out).toBe([
      '# Guide R U', '', 'Turn R then F. $sune is great; R U R\' in prose.', '', '```player', "F U F' # R", '$sune', '```', '', '```js', "R U R'", '```', '',
      '- item', '', '  ```result', '  [F, U]', '  ---', '  L2', '  ```', '', '::scratchpad', '', '~~~player extra', '$a = F', '$a L', '~~~', '', '    ```player', '    R', '',
    ].join('\n'));
    expect(rewriteGuideEmbedsForView(CUBE, CUBE.defaultPrimitives, UBR, UFR, out)).toBe(body);
  });

  test('keeps CRLF line endings and an unchanged view', () => {
    const crlf = "# T\r\n\r\n```player\r\nR U\r\n```\r\n";
    expect(rewriteGuideEmbedsForView(CUBE, CUBE.defaultPrimitives, UFR, UBR, crlf)).toBe("# T\r\n\r\n```player\r\nF U\r\n```\r\n");
    expect(rewriteGuideEmbedsForView(CUBE, CUBE.defaultPrimitives, UFR, UFR, body)).toBe(body);
  });
});
