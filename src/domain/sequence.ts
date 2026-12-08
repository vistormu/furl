// Boundary around the proven bend pipeline: lex -> parse -> lower (scoped) -> resolve -> bounded expansion.
// A sequence may hold one `---` line: the setup above it is played first and is never part of a `$ref` expansion.
import {CUBE_3X3_CATALOG} from './catalog.ts';
import {parseComposerText, splitSequenceSections, type ParsedComposer, type SequenceSections} from './composer.ts';
import {binder, expander, fromBendMoves, graph, items, lexer, list, lowerer, parser, resolver, tag, type Data} from './bend.ts';
import {runesOf} from './runes.ts';
import {BUDGETS, type Move, type PrimitiveCatalog} from './sequence-types.ts';

export type SequenceErrorCode =
  | 'bad-character' | 'expected-name' | 'count-too-large' | 'missing-operand' | 'wrong-close' | 'missing-separator'
  | 'missing-close' | 'unknown-primitive' | 'unexpected-count'
  | 'text-too-long' | 'nesting-limit' | 'turn-limit' | 'work-limit' | 'too-many-definitions' | 'too-many-bindings'
  | 'unresolved-name' | 'duplicate-name' | 'invalid-name' | 'reference-cycle' | 'missing-library-entry'
  | 'duplicate-separator' | 'ambiguous-reference';
export type SequenceErrorCategory = 'syntax' | 'binding' | 'cycle' | 'budget' | 'library';

export type SequenceError = {
  readonly code: SequenceErrorCode;
  readonly category: SequenceErrorCategory;
  readonly message: string;
  /** identity of the sequence whose text the range refers to (a dependency's id when the fault is in a dependency) */
  readonly owner: string;
  /** half-open UTF-16 range in the owner's composer text */
  readonly start: number;
  readonly end: number;
  /** unfinished input rather than invalid input */
  readonly incomplete: boolean;
};

export type LocalBinding = {readonly name: string; readonly expression: string; /** offset of `expression` in the composer text */ readonly offset?: number; readonly nameStart?: number; readonly nameEnd?: number};
export type LibraryLink = {readonly alias: string; readonly target: string};
export type SequenceSource = {
  /** stable identity, independent of any display name */
  readonly id: string;
  /** the sequence text; at most one line holding only `---` splits setup (above) from main (below) */
  readonly expression: string;
  readonly locals?: readonly LocalBinding[];
  readonly links?: readonly LibraryLink[];
};
export type CompileOptions = {readonly catalog?: PrimitiveCatalog};
/**
 * `moves` is the main section (what playback steps through, analytics measures and `$ref` expands to); `setup` is
 * the active sequence's setup section, applied before step 0. `setup` is empty when there is no `---` line.
 */
export type CompileResult =
  | {readonly ok: true; readonly moves: Move[]; readonly setup: Move[]}
  | {readonly ok: false; readonly errors: SequenceError[]};

/** Builds a source from multi-line composer text (`$name = expression` lines plus the sequence). */
export function composerSource(id: string, text: string, links: readonly LibraryLink[] = []): SequenceSource {
  const parsed: ParsedComposer = parseComposerText(text);
  return {
    id,
    expression: parsed.expression,
    links,
    locals: parsed.definitions.map(d => ({name: d.name, expression: d.expression, offset: d.offset, nameStart: d.nameStart, nameEnd: d.nameEnd})),
  };
}

const WORK = {cycle: 100_000, resolve: 250_000, expand: 1_000_000};
const SYNTAX: Record<string, [SequenceErrorCode, string]> = {
  BadCharacter: ['bad-character', 'unexpected character'],
  ExpectedName: ['expected-name', 'a name must follow $'],
  NumericLimit: ['count-too-large', `repetition counts are limited to ${BUDGETS.repetitionCount}`],
  MissingOperand: ['missing-operand', 'an operand is missing'],
  WrongClose: ['wrong-close', 'unexpected or mismatched closing delimiter'],
  MissingSeparator: ['missing-separator', 'a bracket needs exactly one , or : separator'],
  MissingClose: ['missing-close', 'unfinished group or bracket'],
  UnknownPrimitive: ['unknown-primitive', 'unknown move'],
  UnexpectedCount: ['unexpected-count', 'a count must follow a group or bracket'],
  ParseDepthLimit: ['nesting-limit', `nesting is limited to ${BUDGETS.nestingLevels} levels`],
  LexWorkLimit: ['work-limit', 'expression is too complex'],
  ParseWorkLimit: ['work-limit', 'expression is too complex'],
};
const CATEGORY: Partial<Record<SequenceErrorCode, SequenceErrorCategory>> = {
  'unresolved-name': 'binding', 'duplicate-name': 'binding', 'invalid-name': 'binding', 'too-many-definitions': 'budget',
  'too-many-bindings': 'budget', 'text-too-long': 'budget', 'nesting-limit': 'budget', 'turn-limit': 'budget', 'work-limit': 'budget',
  'count-too-large': 'budget', 'reference-cycle': 'cycle', 'missing-library-entry': 'library', 'ambiguous-reference': 'library',
};

function fail(code: SequenceErrorCode, owner: string, start: number, end: number, message: string, incomplete = false): SequenceError {
  return {code, category: CATEGORY[code] ?? 'syntax', message, owner, start, end, incomplete};
}

function validateCatalog(catalog: PrimitiveCatalog) {
  const entries = Object.entries(catalog);
  if (entries.length > 64) throw new RangeError('primitive catalog is too large');
  for (const [alias, family] of entries)
    if (!/^(?:[1-9][0-9]*)?\p{L}+$/u.test(alias) || !Number.isSafeInteger(family) || family < 0) throw new TypeError(`invalid primitive catalog entry ${alias}`);
  return entries.reduceRight<Data>((tail, [alias, family]) => tag('Aliases', {alias, family, tail}), tag('NoAliases'));
}

type ParseOutcome = {ok: true; expr: Data} | {ok: false; error: SequenceError};

function parseExpression(owner: string, text: string, offset: number, aliases: Data): ParseOutcome {
  if (text.length > BUDGETS.expressionUnits)
    return {ok: false, error: fail('text-too-long', owner, offset + BUDGETS.expressionUnits, offset + text.length, `an expression is limited to ${BUDGETS.expressionUnits} UTF-16 units`)};
  const work = 4 * text.length + 8;
  const lexed = lexer.lex!(runesOf(text), text.length, work);
  const parsed = lexed.$ === 'Lexed' ? parser.parse!(lexed.tokens, aliases, text.length, work, BUDGETS.nestingLevels) : lexed;
  if (parsed.$ === 'Parsed') return {ok: true, expr: parsed.expr as Data};
  const d = (parsed.diagnostic ?? (parsed as Data).diagnostic) as Data;
  const issue = (d.issue as Data).$;
  const [code, message] = SYNTAX[issue] ?? ['bad-character', issue];
  let end = d.end as number;
  if (issue === 'NumericLimit') while (/[0-9]/.test(text[end] ?? '')) end++; // highlight the whole count
  return {ok: false, error: fail(code, owner, offset + (d.start as number), offset + end, message, d.incomplete as boolean)};
}

type Entry = {source: SequenceSource; index: number};

/**
 * Compiles `active` against the saved library. Local bindings belong to their owning sequence; a linked entry keeps
 * its own private bindings; unused definitions and dependencies are still validated, without adding their moves.
 * Throws only for malformed arguments; user text problems and budget overruns are typed errors in the result.
 */
export function compileLibrary(library: readonly SequenceSource[], activeId: string, options: CompileOptions = {}): CompileResult {
  const catalog = options.catalog ?? CUBE_3X3_CATALOG;
  const aliases = validateCatalog(catalog);
  const byId = new Map<string, Entry>();
  for (const source of library) {
    if (typeof source?.id !== 'string' || typeof source.expression !== 'string') throw new TypeError('invalid sequence source');
    if (byId.has(source.id)) throw new TypeError(`duplicate sequence identity ${source.id}`);
    byId.set(source.id, {source, index: byId.size});
  }
  if (!byId.has(activeId)) throw new RangeError(`unknown active sequence ${activeId}`);

  // Only the active sequence and its transitive library dependencies matter.
  const reachable: Entry[] = [];
  const queued = new Set<string>([activeId]);
  for (let i = -1, queue = [activeId]; ++i < queue.length; ) {
    const entry = byId.get(queue[i]!)!;
    reachable.push(entry);
    for (const link of entry.source.links ?? []) if (byId.has(link.target) && !queued.has(link.target)) { queued.add(link.target); queue.push(link.target); }
  }

  const errors: SequenceError[] = [];
  const sections = new Map<string, SequenceSections>();
  // the budget guards the bend splitter too, so an oversized text never reaches it; the error is reported where the
  // expression would have been parsed, keeping the diagnostic order
  const oversized = new Map<string, SequenceError>();
  for (const {source} of reachable) {
    if (source.expression.length > BUDGETS.expressionUnits) {
      oversized.set(source.id, fail('text-too-long', source.id, BUDGETS.expressionUnits, source.expression.length, `an expression is limited to ${BUDGETS.expressionUnits} UTF-16 units`));
      sections.set(source.id, {setup: '', main: '', extraSeparators: []});
      continue;
    }
    const split = splitSequenceSections(source.expression);
    sections.set(source.id, split);
    for (const extra of split.extraSeparators)
      errors.push(fail('duplicate-separator', source.id, extra.start, extra.end, 'a sequence may contain only one --- setup separator'));
  }
  const localRows: {scope: number; id: number; owner: string; name: string; nameStart: number; nameEnd: number; expr: string; offset: number}[] = [];
  let symbols: Data = tag('NoSymbols');
  for (const entry of reachable) {
    const {source, index: scope} = entry;
    const locals = source.locals ?? [], links = source.links ?? [];
    if (locals.length > BUDGETS.localDefinitions)
      errors.push(fail('too-many-definitions', source.id, locals[BUDGETS.localDefinitions]!.nameStart ?? 0, locals[BUDGETS.localDefinitions]!.nameEnd ?? 0, `a sequence is limited to ${BUDGETS.localDefinitions} local definitions`));
    if (locals.length + links.length > BUDGETS.bindings)
      errors.push(fail('too-many-bindings', source.id, 0, 0, `a sequence is limited to ${BUDGETS.bindings} bindings`));
    // bend owns the name grammar and one-scope duplicate detection; typescript only maps results back to ranges
    const binders: {data: Data; start: number; end: number}[] = [];
    locals.forEach((local, id) => {
      const start = local.nameStart ?? 0, end = local.nameEnd ?? 0;
      localRows.push({scope, id, owner: source.id, name: local.name, nameStart: start, nameEnd: end, expr: local.expression, offset: local.offset ?? 0});
      if (!validName(local.name)) errors.push(fail('invalid-name', source.id, start, end, `invalid binding name ${local.name}`));
      else binders.push({data: tag('LocalBinder', {name: local.name, id}), start, end});
    });
    for (const link of links) {
      if (!validName(link.alias)) { errors.push(fail('invalid-name', source.id, 0, 0, `invalid binding name ${link.alias}`)); continue; }
      const target = byId.get(link.target);
      if (!target) errors.push(fail('missing-library-entry', source.id, 0, 0, `library entry ${link.target} does not exist`));
      binders.push({data: tag('LinkBinder', {alias: link.alias, target: target?.index ?? byId.size}), start: 0, end: 0});
    }
    const bound = binder.bind_scope!(binders.length, scope, list(binders.map(b => b.data), 'Binders', 'NoBinders'), symbols);
    symbols = bound.symbols as Data;
    for (const index of items(bound.duplicates as Data, 'Duplicates', 'index')) {
      const dup = binders[index as number]!;
      const name = (dup.data.name ?? dup.data.alias) as string;
      errors.push(fail('duplicate-name', source.id, dup.start, dup.end, `duplicate binding name ${name}`));
    }
  }

  // Parse and lower every stored expression; collect every independent fault.
  const bindingRows: Data[] = [];
  let activeRoot: Data | undefined, activeSetup: Data | undefined;
  const lower = (owner: string, scope: number, text: string, offset: number): Data | undefined => {
    const parsed = parseExpression(owner, text, offset, aliases);
    if (!parsed.ok) { errors.push(parsed.error); return undefined; }
    const lowered = lowerer.lower!(parsed.expr, scope, symbols, 8 * text.length + 64);
    if (lowered.$ === 'Lowered') return lowered.source as Data;
    const issue = lowered.issue as Data;
    if (issue.$ === 'MissingBinding')
      errors.push(fail('unresolved-name', owner, offset + (issue.start as number), offset + (issue.end as number), `$${issue.name as string} is not defined here; define it locally or select a library entry`));
    else errors.push(fail('work-limit', owner, offset, offset + text.length, 'expression is too complex'));
    return undefined;
  };
  for (const row of localRows) {
    const value = lower(row.owner, row.scope, row.expr, row.offset);
    if (value) bindingRows.push(tag('Binding', {key: tag('LocalKey', {scope: row.scope, id: row.id}), value}));
  }
  const roots: {entry: Entry; value: Data}[] = [];
  for (const entry of reachable) {
    const tooLong = oversized.get(entry.source.id);
    if (tooLong) { errors.push(tooLong); continue; }
    const {setup, main, separator} = sections.get(entry.source.id)!;
    // only the main section is the saved binding a `$ref` expands to; a setup is still validated
    const value = lower(entry.source.id, entry.index, main, 0);
    if (value) {
      roots.push({entry, value});
      bindingRows.push(tag('Binding', {key: tag('SavedKey', {id: entry.index}), value}));
      if (entry.source.id === activeId) activeRoot = value;
    }
    if (separator) {
      const lowered = lower(entry.source.id, entry.index, setup, 0);
      if (entry.source.id === activeId) activeSetup = lowered;
    }
  }
  if (errors.length) return {ok: false, errors};

  const rangeOf = (key: Data): {owner: string; start: number; end: number} => {
    if (key.$ === 'LocalKey') {
      const row = localRows.find(r => r.scope === key.scope && r.id === key.id)!;
      return {owner: row.owner, start: row.nameStart, end: row.nameEnd};
    }
    const entry = reachable.find(e => e.index === key.id)!;
    const text = sections.get(entry.source.id)!.main;
    const start = text.length - text.trimStart().length;
    return {owner: entry.source.id, start, end: Math.max(start, text.trimEnd().length)};
  };
  const resolveFailure = (reason: Data, where: {owner: string; start: number; end: number}) => {
    switch (reason.$) {
      case 'ReferenceCycle': return fail('reference-cycle', where.owner, where.start, where.end, 'this definition refers to itself, directly or through other definitions');
      case 'ResolveDepth': return fail('nesting-limit', where.owner, where.start, where.end, `resolution is limited to ${BUDGETS.nestingLevels} levels`);
      case 'ResolveWork': return fail('work-limit', where.owner, where.start, where.end, 'expression is too complex');
      default: return fail('unresolved-name', where.owner, where.start, where.end, 'an operand cannot be resolved');
    }
  };
  // Every stored binding is resolved at the full depth budget (no synthetic nodes), then checked against the
  // dependency graph, which also covers names and aliases the expression never uses.
  const env = bindingRows.reduceRight<Data>((tail, row) => ({...row, tail}), tag('NoBindings'));
  const edges = graph.graph_edges!(symbols, env);
  for (const row of bindingRows) {
    const key = row.key as Data;
    const result = resolver.resolve!(row.value, env, WORK.resolve, BUDGETS.nestingLevels);
    if (result.$ !== 'Resolved') { errors.push(resolveFailure(result.reason as Data, rangeOf(key))); continue; }
    const cycle = graph.on_cycle!(WORK.cycle, key, edges);
    if (cycle.$ === 'Cyclic') errors.push(resolveFailure(tag('ReferenceCycle'), rangeOf(key)));
    else if (cycle.$ === 'CycleWork') errors.push(resolveFailure(tag('ResolveWork'), rangeOf(key)));
  }
  if (errors.length) return {ok: false, errors};

  const active = roots.find(r => r.entry.source.id === activeId)!;
  const whole = rangeOf(tag('SavedKey', {id: active.entry.index}));
  // setup and main share one expanded-turn budget
  let setup: Move[] = [];
  if (activeSetup) {
    const text = sections.get(activeId)!.setup;
    const start = text.length - text.trimStart().length;
    const range = {owner: activeId, start, end: Math.max(start, text.trimEnd().length)};
    const played = expand(activeSetup, range, BUDGETS.expandedTurns);
    if (!played.ok) return played;
    setup = played.moves;
  }
  const played = expand(activeRoot!, whole, BUDGETS.expandedTurns - setup.length);
  return played.ok ? {ok: true, moves: played.moves, setup} : played;

  function expand(root: Data, where: {owner: string; start: number; end: number}, turns: number): {ok: true; moves: Move[]} | {ok: false; errors: SequenceError[]} {
    const resolved = resolver.resolve!(root, env, WORK.resolve, BUDGETS.nestingLevels);
    if (resolved.$ !== 'Resolved') return {ok: false, errors: [resolveFailure(resolved.reason as Data, where)]};
    const expanded = expander.bounded!(resolved.expr, tag('Forward'), WORK.expand, BUDGETS.nestingLevels, turns);
    if (expanded.$ === 'Expanded') return {ok: true, moves: fromBendMoves(expanded.moves as Data)};
    const why = (expanded.reason as Data).$;
    const error =
      why === 'OutputLimit' ? fail('turn-limit', where.owner, where.start, where.end, `a sequence is limited to ${BUDGETS.expandedTurns} expanded turns`)
      : why === 'DepthLimit' ? fail('nesting-limit', where.owner, where.start, where.end, `expansion is limited to ${BUDGETS.nestingLevels} levels`)
      : fail('work-limit', where.owner, where.start, where.end, 'expression is too complex');
    return {ok: false, errors: [error]};
  }
}

/** Convenience wrapper: compile one source, optionally against saved library entries it links to. */
export function compileSequence(source: Omit<SequenceSource, 'id'> & {id?: string}, library: readonly SequenceSource[] = [], options: CompileOptions = {}): CompileResult {
  const id = source.id ?? '';
  return compileLibrary([{...source, id}, ...library.filter(entry => entry.id !== id)], id, options);
}

/** Convenience wrapper: compile multi-line composer text. */
export function compileComposerText(text: string, library: readonly SequenceSource[] = [], links: readonly LibraryLink[] = [], options: CompileOptions = {}): CompileResult {
  return compileSequence(composerSource('', text, links), library, options);
}

const validName = (name: string) => (binder.valid_name!(runesOf(name)) as unknown) === true;
