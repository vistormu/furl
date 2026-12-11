import { composerSource, type SequenceErrorCode, type SequenceSource } from "../domain/index.ts";
import type { Entry } from "../storage/index.ts";
const names =
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(
    " ",
  );
const letters = [..."αβγδεζηθικλμνξοπρστυφχψω"];
export function greekLabel(text: string): string {
  const i = names.indexOf(text.toLowerCase());
  return i < 0
    ? text
    : text[0] === text[0]?.toUpperCase()
      ? letters[i]!.toUpperCase()
      : letters[i]!;
}
export function completionEntries(
  entries: readonly Entry[],
  query: string,
): Entry[] {
  return entries.filter((e) =>
    e.name?.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
}
export function findLibraryEntryByAlias(
  entries: readonly Entry[],
  alias: string,
): Entry | undefined {
  return (
    entries.find((e) => e.name === alias) ??
    entries.find((e) => e.name != null && referenceAlias(e.name) === alias)
  );
}
export function entryText(entry: Entry): string {
  return [
    ...entry.bindings
      .filter((b) => b.kind === "local")
      .map((b) => `$${b.name} = ${b.kind === "local" ? b.expression : ""}`),
    entry.expression,
  ].join("\n");
}
export function entrySource(entry: Entry): SequenceSource {
  return composerSource(
    entry.id,
    entryText(entry),
    entry.bindings.flatMap((b) =>
      b.kind === "saved" ? [{ alias: b.name, target: b.targetId }] : [],
    ),
  );
}
export function referenceAlias(name: string): string {
  const clean = name.replace(/[^\p{L}\p{Nd}_-]/gu, "_");
  return /[\p{L}\p{Nd}_-]/u.test(name) ? clean : `sequence_${clean}`;
}
export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** A dismissal follows edits to the same token, but not a replacement token. */
export function sameDismissedToken(start: number, token: string, dismissedStart: number, dismissedToken: string): boolean {
  return start === dismissedStart && (token.startsWith(dismissedToken) || dismissedToken.startsWith(token));
}

/** Compact editor titles; the full domain message remains available to the agent API. */
export function diagnosticTitle(code: string): string {
  const titles: Record<SequenceErrorCode | 'blocked-move', string> = {
    'bad-character': 'invalid character', 'expected-name': 'name required', 'count-too-large': 'count too large',
    'missing-operand': 'missing operand', 'wrong-close': 'wrong delimiter', 'missing-separator': 'missing separator',
    'missing-close': 'missing close', 'unknown-primitive': 'unknown move', 'unexpected-count': 'unexpected count',
    'text-too-long': 'text too long', 'nesting-limit': 'nesting limit', 'turn-limit': 'turn limit',
    'work-limit': 'complexity limit', 'too-many-definitions': 'too many locals', 'too-many-bindings': 'too many links',
    'unresolved-name': 'unknown name', 'duplicate-name': 'duplicate name', 'invalid-name': 'invalid name',
    'reference-cycle': 'reference cycle', 'missing-library-entry': 'missing entry', 'blocked-move': 'blocked move',
    'duplicate-separator': 'extra separator', 'ambiguous-reference': 'ambiguous name',
  };
  return titles[code as SequenceErrorCode | 'blocked-move'] ?? 'invalid sequence';
}
