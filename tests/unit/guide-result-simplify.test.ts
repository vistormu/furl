import {describe, expect, test} from 'bun:test';
import {compileGuideEmbed, getPuzzle} from '../../src/domain/index.ts';
import {initialEmbedSequence} from '../../src/ui/guide-embeds.ts';

const P = getPuzzle('3x3x3')!;
const workspace = {primitives: P.defaultPrimitives, defaultView: P.defaultView};

function baseOf(source: string) {
  const c = compileGuideEmbed({index: 0, kind: 'result', source}, {puzzleId: P.id, primitives: P.defaultPrimitives, defaultView: P.defaultView}, []);
  if (!c.ok) throw new Error(c.diagnostics[0]!.message);
  return {setup: c.setup, moves: c.moves, labels: c.labels};
}

describe('initial embed sequence', () => {
  test('result drops rotations by default', () => {
    const base = baseOf('R x U');
    const s = initialEmbedSequence(P, workspace, 'result', base);
    expect(s.transform).toEqual({inverse: false, mirror: null, simplify: 'drop-rotations'});
    expect(s.labels).toEqual(['R', 'F', 'x']);
    expect(s.labels.length).toBe(s.moves.length);
  });

  test('result reduces cancelling turns', () => {
    const s = initialEmbedSequence(P, workspace, 'result', baseOf("R R' U"));
    expect(s.moves.length).toBe(1);
  });

  test('result with an empty sequence stays empty', () => {
    const s = initialEmbedSequence(P, workspace, 'result', {setup: [], moves: [], labels: []});
    expect(s.moves).toEqual([]);
    expect(s.transform.simplify).toBe('drop-rotations');
  });

  test('player and scratchpad keep the raw sequence', () => {
    for (const kind of ['player', 'scratchpad'] as const) {
      const base = baseOf("R R' U");
      const s = initialEmbedSequence(P, workspace, kind, base);
      expect(s.transform.simplify).toBeNull();
      expect(s.moves).toBe(base.moves);
      expect(s.labels).toBe(base.labels);
    }
  });
});
