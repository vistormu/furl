// Changing a workspace's default view changes the frame its moves are named in. These pure helpers rewrite sequence text
// (and the literal moves of guide embeds) so every sequence keeps performing the same physical moves. DOM-free.
import {Marked, type Token, type Tokens} from 'marked';
import {guideEmbedKind, scratchpadMarked} from './guide-embeds.ts';
import {mathMarked} from './guide-math.ts';
import {tokenizeForHighlight} from './highlight.ts';
import {buildCatalog, expandVirtualMoves, getView, legalMove, type Primitive, type PuzzleDefinition} from './puzzles.ts';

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

/** A rewrite that cannot keep every move physically the same refuses, with the reason, instead of writing a different one. */
export type RewriteFailure = {readonly ok: false; readonly reason: string};

type Edit = {start: number; end: number; text: string};

type Entryish = {
  readonly expression: string;
  readonly bindings: readonly ({readonly kind: 'local'; readonly name: string; readonly expression: string} | {readonly kind: 'saved'; readonly name: string; readonly targetId: string})[];
};

export type ViewRewriter = {
  readonly ok: true;
  /** the workspace's primitives for the new view */
  readonly primitives: Primitive[];
  sequence(source: string): {readonly ok: true; readonly text: string} | RewriteFailure;
  entry<E extends Entryish>(entry: E): {readonly ok: true; readonly entry: E} | RewriteFailure;
  guide(body: string): {readonly ok: true; readonly body: string} | RewriteFailure;
};

/**
 * Renames moves from `oldView`'s frame into `newView`'s so every sequence keeps performing the same physical moves.
 * Standard primitives stay view-relative (`R` is still the right face), so the text of their moves changes; custom primitives
 * keep their symbol and get a remapped move. Fails, naming why, when a custom primitive cannot be remapped (the new move would
 * be a reversed quarter turn no primitive can name) or when a move needs a primitive the workspace no longer has.
 */
export function createViewRewriter(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string): ViewRewriter | RewriteFailure {
  const label = (id: string) => getView(puzzle, id).label;
  const next: Primitive[] = [];
  for (const p of primitives) {
    if (oldView === newView || isStandard(puzzle, p)) { next.push({...p}); continue; }
    const target = retarget(puzzle, p.move, oldView, newView);
    if (!target) return {ok: false, reason: `primitive ${p.symbol} cannot be moved to the ${label(newView)} view`};
    if (target.flipped) return {ok: false, reason: `primitive ${p.symbol} would turn backwards in the ${label(newView)} view, which no primitive can name`};
    next.push({symbol: p.symbol, move: target.move});
  }
  const oldCatalog = buildCatalog(puzzle, primitives);
  const newCatalog = buildCatalog(puzzle, next);

  const sequence = (source: string): {ok: true; text: string} | RewriteFailure => {
    if (oldView === newView || !source) return {ok: true, text: source};
    const tokens = tokenizeForHighlight(source, oldCatalog);
    const edits: Edit[] = [];
    for (const [i, token] of tokens.entries()) {
      if (token.kind !== 'move') continue;
      const text = source.slice(token.start, token.end);
      const parts = /^(\d*[\p{L}_]+)(\d*)$/u.exec(text);
      if (!parts) continue;
      const [, alias, count] = parts as unknown as [string, string, string];
      const index = oldCatalog[alias];
      const primitive = index === undefined ? undefined : primitives[index];
      if (!primitive || !isStandard(puzzle, primitive)) continue;
      const target = retarget(puzzle, primitive.move, oldView, newView);
      const named = target && (next.find(p => p.move === target.move && isStandard(puzzle, p)) ?? next.find(p => p.move === target.move));
      if (!target || !named) return {ok: false, reason: `no primitive turns ${target?.move ?? primitive.move} in the ${label(newView)} view, so ${text} cannot be rewritten`};
      let symbol = named.symbol;
      // a shorthand alias (`r` for `Rw`) keeps its style when the new primitive has one
      if (alias !== primitive.symbol) {
        const at = next.indexOf(named);
        const short = Object.entries(newCatalog).find(([a, n]) => n === at && a !== named.symbol);
        if (short) symbol = short[0];
      }
      edits.push({start: token.start, end: token.end, text: symbol + count});
      if (target.flipped) {
        const after = tokens[i + 1];
        // a following inverse mark cancels the flip (whitespace before it stays); otherwise one is added
        if (after?.kind === 'inverse' && /^[ \t]*$/.test(source.slice(token.end, after.start))) edits.push({start: after.start, end: after.end, text: ''});
        else edits[edits.length - 1]!.text += "'";
      }
    }
    let out = source;
    for (const edit of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    return {ok: true, text: out};
  };

  const entry = <E extends Entryish>(value: E): {ok: true; entry: E} | RewriteFailure => {
    const expression = sequence(value.expression);
    if (!expression.ok) return expression;
    const bindings: E['bindings'][number][] = [];
    for (const b of value.bindings) {
      if (b.kind !== 'local') { bindings.push(b); continue; }
      const rewritten = sequence(b.expression);
      if (!rewritten.ok) return rewritten;
      bindings.push({...b, expression: rewritten.text});
    }
    return {ok: true, entry: {...value, expression: expression.text, bindings}};
  };

  return {ok: true, primitives: next, sequence, entry, guide: body => rewriteGuide(body, sequence)};
}

/** The workspace's primitives after its default view changes (see `createViewRewriter`). */
export function rewritePrimitivesForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string): {ok: true; primitives: Primitive[]} | RewriteFailure {
  const rewriter = createViewRewriter(puzzle, primitives, oldView, newView);
  return rewriter.ok ? {ok: true, primitives: rewriter.primitives} : rewriter;
}

/**
 * Sequence text (a sequence, a local definition body or a whole composer text) with every move of a standard primitive
 * renamed from `oldView`'s frame into `newView`'s. Comments, whitespace, `$refs`, brackets, counts, `---`, unknown tokens and
 * custom-primitive symbols stay byte for byte.
 */
export function rewriteSequenceForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, source: string): {ok: true; text: string} | RewriteFailure {
  const rewriter = createViewRewriter(puzzle, primitives, oldView, newView);
  return rewriter.ok ? rewriter.sequence(source) : rewriter;
}

/** A saved sequence as stored: its expression and local definitions are rewritten, saved links keep their targets. */
export function rewriteEntryForView<E extends Entryish>(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, entry: E): {ok: true; entry: E} | RewriteFailure {
  const rewriter = createViewRewriter(puzzle, primitives, oldView, newView);
  return rewriter.ok ? rewriter.entry(entry) : rewriter;
}

/**
 * Guide markdown with the literal moves of its ```player and ```result blocks renamed into `newView`'s frame. Prose, headings,
 * other code blocks, `$refs` and `::scratchpad` lines are untouched.
 */
export function rewriteGuideEmbedsForView(puzzle: PuzzleDefinition, primitives: readonly Primitive[], oldView: string, newView: string, body: string): {ok: true; body: string} | RewriteFailure {
  const rewriter = createViewRewriter(puzzle, primitives, oldView, newView);
  return rewriter.ok ? rewriter.guide(body) : rewriter;
}

const FENCE_OPEN = /^(?:[ \t]*(?:>|[-*+]|\d+[.)]))*[ \t]*(`{3,}|~{3,})[ \t]*(\S*)/;

/**
 * Rewrites the embed blocks of a guide in place. Every block is placed by its exact line: top-level blocks by the line
 * count of the tokens before them, blocks inside lists and quotes by their order within their container. A literal
 * ```player inside another fence is code of that fence, never an embed, and a block that cannot be placed fails the rewrite.
 */
function rewriteGuide(body: string, sequence: (source: string) => {ok: true; text: string} | RewriteFailure): {ok: true; body: string} | RewriteFailure {
  const lines = body.split('\n');
  const tokens = new Marked({gfm: true}).use(scratchpadMarked()).use(mathMarked()).lexer(body);
  const lineCount = (text: string) => text.split('\n').length - 1;
  let failure: RewriteFailure | undefined;

  /** the open-fence line of `block` among lines [from, to], or -1 */
  const place = (block: Tokens.Code, from: number, to: number) => {
    const word = (block.lang ?? '').trim().split(/\s+/)[0] ?? '';
    const content = block.text.split('\n');
    for (let open = from; open <= to && open < lines.length; open++) {
      const fence = FENCE_OPEN.exec(lines[open]!);
      if (!fence || fence[2] !== word) continue;
      if (content.every((line, j) => line === '' || (lines[open + 1 + j]?.replace(/\r$/, '') ?? '').endsWith(line))) return open;
    }
    return -1;
  };
  const replace = (block: Tokens.Code, open: number) => {
    const result = sequence(block.text);
    if (!result.ok) { failure ??= result; return; }
    const before = block.text.split('\n'), after = result.text.split('\n');
    before.forEach((line, j) => {
      if (line === after[j] || line === '') return;
      const raw = lines[open + 1 + j]!;
      const cr = raw.endsWith('\r') ? '\r' : '';
      const core = raw.slice(0, raw.length - cr.length);
      lines[open + 1 + j] = core.slice(0, core.length - line.length) + after[j] + cr;
    });
  };
  const isEmbed = (code: Tokens.Code) => guideEmbedKind(code.lang) !== null && code.codeBlockStyle !== 'indented';

  // blocks nested in a list or quote, in document order within the container's lines
  const nested = (children: readonly Token[], cursor: {line: number}, last: number) => {
    for (const token of children) {
      // display math is opaque: a fence-looking line inside it is not a block, so step past the whole span
      if (token.type === 'mathBlock') {
        const first = token.raw.trim().split('\n')[0]!.trim();
        let open = cursor.line;
        while (open <= last && open < lines.length && !lines[open]!.replace(/\r$/, '').trimEnd().endsWith(first)) open++;
        if (open > last || open >= lines.length) { failure ??= {ok: false, reason: 'a guide embed could not be located'}; continue; }
        cursor.line = open + token.raw.trimEnd().split('\n').length;
        continue;
      }
      if (token.type === 'code') {
        const code = token as Tokens.Code;
        if (code.codeBlockStyle === 'indented') continue;
        const open = place(code, cursor.line, last);
        if (open < 0) { if (isEmbed(code)) failure ??= {ok: false, reason: 'a guide embed could not be located'}; continue; }
        if (isEmbed(code)) replace(code, open);
        cursor.line = open + 1 + code.text.split('\n').length;
        continue;
      }
      const t = token as Token & {tokens?: Token[]; items?: Tokens.ListItem[]};
      if (t.items) for (const item of t.items) nested(item.tokens, cursor, last);
      else if (t.tokens) nested(t.tokens, cursor, last);
    }
  };

  let line = 0;
  for (const token of tokens) {
    const span = lineCount(token.raw);
    if (token.type === 'code') {
      const code = token as Tokens.Code;
      if (isEmbed(code)) {
        const open = place(code, line, line);
        if (open < 0) failure ??= {ok: false, reason: 'a guide embed could not be located'};
        else replace(code, open);
      }
    } else {
      const t = token as Token & {tokens?: Token[]; items?: Tokens.ListItem[]};
      const children = t.items ? t.items.flatMap(item => item.tokens) : t.tokens;
      if (children && token.type !== 'paragraph' && token.type !== 'heading') nested(children, {line}, line + span);
    }
    line += span;
  }
  return failure ?? {ok: true, body: lines.join('\n')};
}
