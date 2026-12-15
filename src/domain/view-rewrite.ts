// Changing a workspace's default view changes the frame its moves are named in. These pure helpers rewrite sequence text
// (and the literal moves of guide embeds) so every sequence keeps performing the same physical moves. DOM-free.
import {Marked, type Token, type Tokens} from 'marked';
import {guideEmbedKind, scratchpadMarked} from './guide-embeds.ts';
import {tokenizeForHighlight} from './highlight.ts';
import {buildCatalog, expandVirtualMoves, legalMove, type Primitive, type PuzzleDefinition} from './puzzles.ts';

/** A primitive is standard when it is one of the puzzle's own (same symbol, same move): it stays view-relative. */
const isStandard = (puzzle: PuzzleDefinition, p: Primitive) => puzzle.defaultPrimitives.some(d => d.symbol === p.symbol && d.move === p.move);

type Retarget = {readonly move: string; readonly flipped: boolean};

/** The legal move that performs, in `newView`'s frame, the physical move that legal move `id` performs in `oldView`'s frame. */
function retarget(puzzle: PuzzleDefinition, id: string, oldView: string, newView: string): Retarget | undefined {
  const legal = legalMove(puzzle, id);
  if (!legal) return undefined;
  try {
    const real = expandVirtualMoves(puzzle, [{family: legal.family, amount: legal.amount, reversed: false}])[0]!;
    const named = puzzle.unmapMoveForView(newView, puzzle.mapMoveForView(oldView, real));
    const order = puzzle.familyOrder(named.family);
    const half = named.amount * 2 === order || order === 2;
    const found = puzzle.legalMoves.find(l => {
      const r = expandVirtualMoves(puzzle, [{family: l.family, amount: l.amount, reversed: false}])[0]!;
      return r.family === named.family && r.amount === named.amount;
    });
    return found && {move: found.id, flipped: named.reversed && !half};
  } catch {
    return undefined;
  }
}

/**
 * The workspace's primitives after its default view changes: standard primitives stay as they are (`R` is still the right
 * face of the new view), custom ones keep turning the same physical layer, so their move is renamed into the new frame.
 */
export function rewritePrimitivesForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string): Primitive[] {
  return primitives.map(p => {
    if (oldView === newView || isStandard(puzzle, p)) return {...p};
    const target = retarget(puzzle, p.move, oldView, newView);
    // a turn that is the inverse of its quarter-turn target has no legal move to name it: it keeps its move
    return target && !target.flipped ? {symbol: p.symbol, move: target.move} : {...p};
  });
}

type Edit = {start: number; end: number; text: string};

/**
 * Sequence text (a sequence, a local definition body or a whole composer text) with every move of a standard primitive
 * renamed from `oldView`'s frame into `newView`'s. Comments, whitespace, `$refs`, brackets, counts, `---`, unknown tokens and
 * custom-primitive symbols stay byte for byte.
 */
export function rewriteSequenceForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, source: string): string {
  if (oldView === newView || !source) return source;
  const oldCatalog = buildCatalog(puzzle, primitives);
  const next = rewritePrimitivesForView(puzzle, primitives, oldView, newView);
  const newCatalog = buildCatalog(puzzle, next);
  const tokens = tokenizeForHighlight(source, oldCatalog);
  const edits: Edit[] = [];
  tokens.forEach((token, i) => {
    if (token.kind !== 'move') return;
    const text = source.slice(token.start, token.end);
    const parts = /^(\d*[\p{L}_]+)(\d*)$/u.exec(text);
    if (!parts) return;
    const [, alias, count] = parts as unknown as [string, string, string];
    const index = oldCatalog[alias];
    const primitive = index === undefined ? undefined : primitives[index];
    if (!primitive || !isStandard(puzzle, primitive)) return;
    const target = retarget(puzzle, primitive.move, oldView, newView);
    if (!target) return;
    // the symbol that now names that turn: a standard primitive, else any primitive with that move, else the puzzle's own name
    const named = next.find(p => p.move === target.move && isStandard(puzzle, p)) ?? next.find(p => p.move === target.move);
    let symbol = named?.symbol ?? target.move;
    // a shorthand alias (`r` for `Rw`) keeps its style when the new primitive has one
    if (alias !== primitive.symbol && named) {
      const at = next.indexOf(named);
      const short = Object.entries(newCatalog).find(([a, n]) => n === at && a !== named.symbol && a !== symbol);
      if (short) symbol = short[0];
    }
    let end = token.end;
    let text2 = symbol + count;
    if (target.flipped) {
      const after = tokens[i + 1];
      // a following inverse mark cancels the flip; otherwise one is added
      if (after?.kind === 'inverse' && /^[ \t]*$/.test(source.slice(token.end, after.start))) { end = after.end; text2 = symbol + count; }
      else text2 += "'";
    }
    if (end === token.end && text2 === text) return;
    edits.push({start: token.start, end, text: text2});
  });
  let out = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

/** A saved sequence as stored: its expression and local definitions are rewritten, saved links keep their targets. */
export function rewriteEntryForView<E extends {readonly expression: string; readonly bindings: readonly ({readonly kind: 'local'; readonly name: string; readonly expression: string} | {readonly kind: 'saved'; readonly name: string; readonly targetId: string})[]}>(
  puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, entry: E,
): E {
  const rewrite = (text: string) => rewriteSequenceForView(puzzle, primitives, oldView, newView, text);
  return {...entry, expression: rewrite(entry.expression), bindings: entry.bindings.map(b => b.kind === 'local' ? {...b, expression: rewrite(b.expression)} : b)};
}

/**
 * Guide markdown with the literal moves of its ```player and ```result blocks renamed into `newView`'s frame. Prose, headings,
 * other code blocks, `$refs` and `::scratchpad` lines are untouched.
 */
export function rewriteGuideEmbedsForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, body: string): string {
  if (oldView === newView) return body;
  const blocks: Tokens.Code[] = [];
  const visit = (tokens: readonly Token[]) => {
    for (const token of tokens) {
      if (token.type === 'code') {
        const code = token as Tokens.Code;
        if (guideEmbedKind(code.lang) && code.codeBlockStyle !== 'indented') blocks.push(code);
        continue;
      }
      const t = token as Token & {tokens?: Token[]; items?: Tokens.ListItem[]};
      if (t.items) for (const item of t.items) visit(item.tokens);
      else if (t.tokens) visit(t.tokens);
    }
  };
  visit(new Marked({gfm: true}).use(scratchpadMarked()).lexer(body));
  const lines = body.split('\n');
  let cursor = 0;
  for (const block of blocks) {
    const word = (block.lang ?? '').trim().split(/\s+/)[0]!;
    const before = block.text.split('\n');
    const after = rewriteSequenceForView(puzzle, primitives, oldView, newView, block.text).split('\n');
    for (let open = cursor; open < lines.length; open++) {
      const fence = /(`{3,}|~{3,})[ \t]*(\S+)/.exec(lines[open]!);
      if (!fence || fence[2] !== word) continue;
      const fits = before.every((line, j) => line === '' || (lines[open + 1 + j]?.replace(/\r$/, '') ?? '').endsWith(line));
      if (!fits) continue;
      before.forEach((line, j) => {
        if (line === after[j] || line === '') return;
        const raw = lines[open + 1 + j]!;
        const cr = raw.endsWith('\r') ? '\r' : '';
        const core = raw.slice(0, raw.length - cr.length);
        lines[open + 1 + j] = core.slice(0, core.length - line.length) + after[j] + cr;
      });
      cursor = open + 1 + before.length;
      break;
    }
  }
  return lines.join('\n');
}
