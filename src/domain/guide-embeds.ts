// Guide embeds: the ```player and ```result fenced blocks and the `::scratchpad` directive of a guide's markdown, compiled
// against the linked workspace.
// DOM-free, so the browser view and the hosted MCP guide tools share one definition. See docs/language.md.
import {Marked, type MarkedExtension, type Token, type TokenizerExtension, type Tokens} from 'marked';
import {mathMarked} from './guide-math.ts';
import {parseComposerText} from './composer.ts';
import {tokenizeForHighlight} from './highlight.ts';
import {resolveLibrarySlug} from './library-slug.ts';
import {getPuzzle} from './builtin.ts';
import {blockedMoveMessage, buildCatalog, formatWorkspaceMove, resolveWorkspaceMoves, validateMoves, type Primitive, type PuzzleDefinition} from './puzzles.ts';
import {compileLibrary, composerSource, type LibraryLink, type SequenceErrorCode, type SequenceSource} from './sequence.ts';
import {invertMoves, type Move} from './sequence-types.ts';

export type GuideEmbedKind = 'player' | 'result' | 'scratchpad';
/** One embed block in document order; `source` is the fenced block's text (empty for `::scratchpad`). */
export type GuideEmbedBlock = {readonly index: number; readonly kind: GuideEmbedKind; readonly source: string};

/** The workspace fields an embed compiles against (a stored workspace fits). */
export type GuideEmbedWorkspace = {readonly puzzleId: string; readonly primitives: readonly Primitive[]; readonly defaultView: string};
/** A saved library entry of the workspace (a stored sequence entry fits). */
export type GuideEmbedLibraryEntry = {
  readonly id: string;
  readonly name: string | null;
  readonly expression: string;
  readonly bindings: readonly ({readonly kind: 'local'; readonly name: string; readonly expression: string} | {readonly kind: 'saved'; readonly name: string; readonly targetId: string})[];
};

export type GuideEmbedDiagnosticCode = SequenceErrorCode | 'blocked-move' | 'unknown-puzzle';
export type GuideEmbedDiagnostic = {
  readonly code: GuideEmbedDiagnosticCode;
  readonly message: string;
  /** half-open UTF-16 range in the block source; `0, 0` when the fault is in a library entry or not positional */
  readonly start: number;
  readonly end: number;
};
/**
 * `setup` and `moves` are physical moves (workspace primitives resolved for its default view): play `setup` from solved
 * to reach step 0, then step through `moves`. `labels` name `moves` in the workspace's own symbols.
 */
export type CompiledGuideEmbed = GuideEmbedBlock & (
  | {readonly ok: true; readonly setup: Move[]; readonly moves: Move[]; readonly labels: string[]}
  | {readonly ok: false; readonly diagnostics: GuideEmbedDiagnostic[]}
);

const EMBED_KINDS: readonly string[] = ['player', 'result'];

/** The embed kind of a fenced block's info string, or null for any other code block. */
export function guideEmbedKind(lang: string | undefined): GuideEmbedKind | null {
  const word = (lang ?? '').trim().split(/\s+/)[0] ?? '';
  return EMBED_KINDS.includes(word) ? word as GuideEmbedKind : null;
}

const SCRATCHPAD_LINE = / {0,3}::scratchpad[ \t]*(?:\n|$)/;
const SCRATCHPAD_AT_START = new RegExp(`^${SCRATCHPAD_LINE.source}`);
const SCRATCHPAD_AFTER_NEWLINE = new RegExp(`\\n${SCRATCHPAD_LINE.source}`);

/** True for a markdown line that is the `::scratchpad` directive. */
export const isScratchpadLine = (line: string) => SCRATCHPAD_AT_START.test(line);

/**
 * Block-level marked extension for the single-line `::scratchpad` directive. Marked tries block extensions at every block
 * start, which is always a line start; `start` only reports positions right after a newline, so a paragraph is cut at a
 * directive line and never mid-line (`x::scratchpad` stays text).
 */
export const scratchpadExtension: TokenizerExtension = {
  name: 'scratchpad',
  level: 'block',
  start(src: string) {
    const m = SCRATCHPAD_AFTER_NEWLINE.exec(src);
    return m ? m.index + 1 : undefined;
  },
  tokenizer(src: string) {
    const m = new RegExp(`^${SCRATCHPAD_LINE.source}\\n*`).exec(src);
    return m ? {type: 'scratchpad', raw: m[0]} : undefined;
  },
};

/**
 * The `::scratchpad` marked plugin: the block extension, plus a setext-heading guard so `x\n::scratchpad\n---` keeps the
 * directive (a setext heading would otherwise swallow it as heading text before the paragraph is cut).
 */
export function scratchpadMarked(render?: () => string): MarkedExtension {
  return {
    extensions: [render ? {...scratchpadExtension, renderer: render} : scratchpadExtension],
    tokenizer: {
      lheading(src: string) {
        const lines = src.split('\n');
        for (const line of lines.slice(1)) {
          if (!line.trim() || /^ {0,3}(=+|-+)[ \t]*$/.test(line)) break;
          if (isScratchpadLine(line)) return undefined;
        }
        return false;
      },
    },
  };
}

/** Every ```player / ```result block and `::scratchpad` line of `body` in document order (GFM block structure, nested blocks included). */
export function extractGuideEmbeds(body: string): GuideEmbedBlock[] {
  const out: GuideEmbedBlock[] = [];
  const visit = (tokens: readonly Token[]) => {
    for (const token of tokens) {
      if (token.type === 'scratchpad') {
        out.push({index: out.length, kind: 'scratchpad', source: ''});
        continue;
      }
      if (token.type === 'code') {
        const kind = guideEmbedKind((token as Tokens.Code).lang);
        if (kind && (token as Tokens.Code).codeBlockStyle !== 'indented') out.push({index: out.length, kind, source: (token as Tokens.Code).text});
        continue;
      }
      const t = token as Token & {tokens?: Token[]; items?: Tokens.ListItem[]; header?: Tokens.TableCell[]; rows?: Tokens.TableCell[][]};
      if (t.items) for (const item of t.items) visit(item.tokens);
      else if (t.tokens) visit(t.tokens);
    }
  };
  visit(new Marked({gfm: true}).use(scratchpadMarked()).use(mathMarked()).lexer(body));
  return out;
}

const entryText = (entry: GuideEmbedLibraryEntry) =>
  [...entry.bindings.flatMap(b => b.kind === 'local' ? [`$${b.name} = ${b.expression}`] : []), entry.expression].join('\n');

/** A library entry as a compiler source (its local bindings and saved links). */
export function guideLibrarySource(entry: GuideEmbedLibraryEntry): SequenceSource {
  return composerSource(entry.id, entryText(entry), entry.bindings.flatMap(b => b.kind === 'saved' ? [{alias: b.name, target: b.targetId}] : []));
}

const ACTIVE = '\u0000guide-embed';

type EmbedResult = {readonly ok: true; readonly setup: Move[]; readonly moves: Move[]; readonly labels: string[]} | {readonly ok: false; readonly diagnostics: GuideEmbedDiagnostic[]};

/** Compiles embed text to logical setup + main moves, resolving `$name` against the library. Never throws for user text. */
function compileText(text: string, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]) {
  const failed = (diagnostics: GuideEmbedDiagnostic[]) => ({ok: false as const, diagnostics});
  const puzzle: PuzzleDefinition | undefined = getPuzzle(workspace.puzzleId);
  if (!puzzle) return failed([{code: 'unknown-puzzle', message: `unknown puzzle ${workspace.puzzleId}`, start: 0, end: 0}]);
  const catalog = buildCatalog(puzzle, workspace.primitives);

  const locals = new Set(parseComposerText(text).definitions.map(d => d.name));
  const links: LibraryLink[] = [];
  const diagnostics: GuideEmbedDiagnostic[] = [];
  const seen = new Set<string>();
  const tokens = tokenizeForHighlight(text, catalog);
  for (const token of tokens) {
    if (token.kind !== 'reference') continue;
    const name = text.slice(token.start + 1, token.end);
    if (locals.has(name) || seen.has(name)) continue;
    seen.add(name);
    const found = resolveLibrarySlug(library, name);
    if (found.ok) links.push({alias: name, target: found.entry.id});
    else diagnostics.push({code: found.code, message: found.message, start: token.start, end: token.end});
  }
  if (diagnostics.length) return failed(diagnostics);

  let result;
  try {
    result = compileLibrary([...library.map(guideLibrarySource), composerSource(ACTIVE, text, links)], ACTIVE, {catalog});
  } catch (error) {
    return failed([{code: 'missing-library-entry', message: error instanceof Error ? error.message : String(error), start: 0, end: 0}]);
  }
  if (!result.ok)
    return failed(result.errors.map(e => ({
      code: e.code,
      message: e.owner === ACTIVE ? e.message : `${e.message} (in library entry ${library.find(l => l.id === e.owner)?.name ?? e.owner})`,
      start: e.owner === ACTIVE ? e.start : 0,
      end: e.owner === ACTIVE ? e.end : 0,
    })));
  return {ok: true as const, puzzle, tokens, setup: result.setup, moves: result.moves};
}

/** Resolves logical setup + main to physical moves and checks them together from solved (bandaged puzzles block turns by state). */
function resolveChecked(puzzle: PuzzleDefinition, workspace: GuideEmbedWorkspace, logicalSetup: Move[], logicalMoves: Move[]): EmbedResult {
  const setup = resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, logicalSetup, null);
  const moves = resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, logicalMoves, null);
  const checked = validateMoves(puzzle, [...setup, ...moves]);
  if (!checked.ok) {
    const inSetup = checked.index < setup.length;
    const step = inSetup ? checked.index : checked.index - setup.length;
    const label = formatWorkspaceMove(workspace.primitives, (inSetup ? logicalSetup : logicalMoves)[step]!);
    return {ok: false, diagnostics: [{code: 'blocked-move', message: blockedMoveMessage(puzzle.id, label, step, checked.reason, inSetup ? 'setup ' : ''), start: 0, end: 0}]};
  }
  return {ok: true, setup, moves, labels: logicalMoves.map(m => formatWorkspaceMove(workspace.primitives, m))};
}

/**
 * Compiles one embed. `$name` references not defined in the block resolve against `library` by exact name, then slug;
 * then the block compiles like a workspace sequence (locals, one `---` setup separator, cycles, budgets) and setup + main
 * are checked against the puzzle's blocked turns from solved. A `::scratchpad` has no source and compiles empty; the
 * reader's input goes through `compileScratchpadSequence`. Never throws for user text.
 */
export function compileGuideEmbed(block: GuideEmbedBlock, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]): CompiledGuideEmbed {
  if (block.kind === 'scratchpad') return {...block, ok: true, setup: [], moves: [], labels: []};
  const compiled = compileText(block.source, workspace, library);
  if (!compiled.ok) return {...block, ...compiled};
  return {...block, ...resolveChecked(compiled.puzzle, workspace, compiled.setup, compiled.moves)};
}

/**
 * The reader's scratchpad input `x`, compiled as `x' --- x`: `moves` is `x` and `setup` its inverse, checked together from
 * solved, so `x` only needs to be legal after `x'` (bandaged puzzles). Empty input is an empty sequence; an explicit `---`
 * is rejected because the scratchpad supplies its own. Never throws for user text.
 */
export function compileScratchpadSequence(source: string, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]): EmbedResult {
  if (!source.trim()) return {ok: true, setup: [], moves: [], labels: []};
  const compiled = compileText(source, workspace, library);
  if (!compiled.ok) return compiled;
  const separator = compiled.tokens.find(t => t.kind === 'setup-separator');
  if (separator || compiled.setup.length)
    return {ok: false, diagnostics: [{
      code: 'duplicate-separator', message: "the scratchpad adds its own x' --- setup; remove ---",
      start: separator?.start ?? 0, end: separator?.end ?? 0,
    }]};
  return resolveChecked(compiled.puzzle, workspace, invertMoves(compiled.moves), compiled.moves);
}

/** Extracts and compiles every embed of a guide body, in document order. */
export function compileGuideEmbeds(body: string, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]): CompiledGuideEmbed[] {
  return extractGuideEmbeds(body).map(block => compileGuideEmbed(block, workspace, library));
}
