// Library lookup for guide embeds: a `$name` matches a saved entry by exact display name first, then by slug
// (lowercase letter/digit words joined by `-`, e.g. "T Perm" -> `t-perm`). See docs/language.md.

/** Lowercase letter/digit runs of `name` joined by `-`; `''` when the name has none. */
export function slugifyName(name: string): string {
  return (name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join('-');
}

export type LibrarySlugResult<T> =
  | {readonly ok: true; readonly entry: T; readonly by: 'exact' | 'slug'}
  | {
    readonly ok: false;
    /** `unresolved-name`: nothing matches; `ambiguous-reference`: several entries share the matching name or slug */
    readonly code: 'unresolved-name' | 'ambiguous-reference';
    readonly message: string;
    /** the colliding entries (empty when unresolved) */
    readonly candidates: readonly T[];
  };

/**
 * Resolves `refName` (without `$`) against saved library entries. An exact name match wins; otherwise `refName` must
 * equal an entry's slug. Two or more matches at the deciding step are an ambiguity, never a silent pick.
 * Entries without a name never match.
 */
export function resolveLibrarySlug<T extends {readonly name: string | null}>(entries: readonly T[], refName: string): LibrarySlugResult<T> {
  if (typeof refName !== 'string') throw new TypeError('reference name must be a string');
  const pick = (matches: T[], by: 'exact' | 'slug'): LibrarySlugResult<T> | undefined =>
    matches.length === 1 ? {ok: true, entry: matches[0]!, by}
    : matches.length > 1 ? {ok: false, code: 'ambiguous-reference', message: `$${refName} matches ${matches.length} library entries; rename one of them`, candidates: matches}
    : undefined;
  return pick(entries.filter(e => e.name !== null && e.name === refName), 'exact')
    ?? pick(refName === '' ? [] : entries.filter(e => e.name !== null && slugifyName(e.name) === refName), 'slug')
    ?? {ok: false, code: 'unresolved-name', message: `$${refName} matches no library entry`, candidates: []};
}
