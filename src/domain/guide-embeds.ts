// Guide embeds: the ```player and ```result fenced blocks of a guide's markdown, compiled against the linked workspace.
// DOM-free, so the browser view and the hosted MCP guide tools share one definition. See docs/language.md.
import {Lexer, type Token, type Tokens} from 'marked';
import {parseComposerText} from './composer.ts';
import {tokenizeForHighlight} from './highlight.ts';
import {resolveLibrarySlug} from './library-slug.ts';
import {getPuzzle} from './builtin.ts';
import {blockedMoveMessage, buildCatalog, formatWorkspaceMove, resolveWorkspaceMoves, validateMoves, type Primitive, type PuzzleDefinition} from './puzzles.ts';
import {compileLibrary, composerSource, type LibraryLink, type SequenceErrorCode, type SequenceSource} from './sequence.ts';
import type {Move} from './sequence-types.ts';

export type GuideEmbedKind = 'player' | 'result';
/** One embed block in document order; `source` is the fenced block's text. */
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

/** Every ```player / ```result block of `body` in document order (GFM block structure, nested blocks included). */
export function extractGuideEmbeds(body: string): GuideEmbedBlock[] {
  const out: GuideEmbedBlock[] = [];
  const visit = (tokens: readonly Token[]) => {
    for (const token of tokens) {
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
  visit(new Lexer({gfm: true}).lex(body));
  return out;
}

const entryText = (entry: GuideEmbedLibraryEntry) =>
  [...entry.bindings.flatMap(b => b.kind === 'local' ? [`$${b.name} = ${b.expression}`] : []), entry.expression].join('\n');

/** A library entry as a compiler source (its local bindings and saved links). */
export function guideLibrarySource(entry: GuideEmbedLibraryEntry): SequenceSource {
  return composerSource(entry.id, entryText(entry), entry.bindings.flatMap(b => b.kind === 'saved' ? [{alias: b.name, target: b.targetId}] : []));
}

const ACTIVE = '\u0000guide-embed';

/**
 * Compiles one embed. `$name` references not defined in the block resolve against `library` by exact name, then slug;
 * then the block compiles like a workspace sequence (locals, one `---` setup separator, cycles, budgets) and setup + main
 * are checked against the puzzle's blocked turns from solved. Never throws for user text.
 */
export function compileGuideEmbed(block: GuideEmbedBlock, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]): CompiledGuideEmbed {
  const failed = (diagnostics: GuideEmbedDiagnostic[]): CompiledGuideEmbed => ({...block, ok: false, diagnostics});
  const puzzle: PuzzleDefinition | undefined = getPuzzle(workspace.puzzleId);
  if (!puzzle) return failed([{code: 'unknown-puzzle', message: `unknown puzzle ${workspace.puzzleId}`, start: 0, end: 0}]);
  const catalog = buildCatalog(puzzle, workspace.primitives);
  const text = block.source;

  const locals = new Set(parseComposerText(text).definitions.map(d => d.name));
  const links: LibraryLink[] = [];
  const diagnostics: GuideEmbedDiagnostic[] = [];
  const seen = new Set<string>();
  for (const token of tokenizeForHighlight(text, catalog)) {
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

  const setup = resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, result.setup, null);
  const moves = resolveWorkspaceMoves(puzzle, workspace.primitives, workspace.defaultView, result.moves, null);
  // bandaged puzzles block some turns depending on the state: check setup and main together from solved
  const checked = validateMoves(puzzle, [...setup, ...moves]);
  if (!checked.ok) {
    const inSetup = checked.index < setup.length;
    const step = inSetup ? checked.index : checked.index - setup.length;
    const label = formatWorkspaceMove(workspace.primitives, (inSetup ? result.setup : result.moves)[step]!);
    return failed([{code: 'blocked-move', message: blockedMoveMessage(puzzle.id, label, step, checked.reason, inSetup ? 'setup ' : ''), start: 0, end: 0}]);
  }
  return {...block, ok: true, setup, moves, labels: result.moves.map(m => formatWorkspaceMove(workspace.primitives, m))};
}

/** Extracts and compiles every embed of a guide body, in document order. */
export function compileGuideEmbeds(body: string, workspace: GuideEmbedWorkspace, library: readonly GuideEmbedLibraryEntry[]): CompiledGuideEmbed[] {
  return extractGuideEmbeds(body).map(block => compileGuideEmbed(block, workspace, library));
}
