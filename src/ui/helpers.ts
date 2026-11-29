import { composerSource, type SequenceSource } from "../domain/index.ts";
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
  return /^[\p{L}_]/u.test(clean) ? clean : `sequence_${clean}`;
}
export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
