export const CATEGORIES_KEY = 'furl:collection-categories.v1';
export const MAX_CATEGORY_LENGTH = 60;

let memory: string[] | undefined;

/** A trimmed, non-empty category name of at most 60 characters, or undefined. */
export function normalizeCategory(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  return trimmed && trimmed.length <= MAX_CATEGORY_LENGTH ? trimmed : undefined;
}

/** Categories are matched case-insensitively. */
export const categoryKey = (name: string) => name.trim().toLowerCase();
export const UNCATEGORIZED = 'uncategorized';
/** The built-in group's name cannot be used by a custom category, in any casing. */
export const isReservedCategory = (name: string) => categoryKey(name) === UNCATEGORIZED;
export const sameCategory = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && categoryKey(a) === categoryKey(b);

function clean(list: unknown): string[] {
  const out: string[] = [];
  if (Array.isArray(list)) for (const item of list) {
    const name = normalizeCategory(item);
    if (name && !isReservedCategory(name) && !out.some(c => sameCategory(c, name))) out.push(name);
  }
  return out;
}

export function loadCategoryList(): string[] {
  if (memory) return [...memory];
  try {
    return clean(JSON.parse(localStorage.getItem(CATEGORIES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function saveCategoryList(list: readonly string[]) {
  const next = clean(list);
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(next));
    memory = undefined;
  } catch {
    memory = next;
  }
}

/** Stored order first, then categories only present on (synced) workspaces, in order of appearance. */
export function mergeCategories(stored: readonly string[], workspaces: readonly {category?: string}[]): string[] {
  const out = clean(stored);
  for (const {category} of workspaces) if (category && !isReservedCategory(category) && !out.some(c => sameCategory(c, category))) out.push(category);
  return out;
}

export const listCategories = (workspaces: readonly {category?: string}[]) => mergeCategories(loadCategoryList(), workspaces);

/** Returns the list with `name` appended, or the same list when the name is invalid or already used. */
export function addCategory(list: readonly string[], name: string): string[] {
  const n = normalizeCategory(name);
  return n && !isReservedCategory(n) && !list.some(c => sameCategory(c, n)) ? [...list, n] : [...list];
}

export function renameCategory(list: readonly string[], from: string, to: string): string[] {
  const n = normalizeCategory(to);
  if (!n || isReservedCategory(n) || !list.some(c => sameCategory(c, from)) || list.some(c => !sameCategory(c, from) && sameCategory(c, n))) return [...list];
  return list.map(c => (sameCategory(c, from) ? n : c));
}

export function moveCategory(list: readonly string[], name: string, delta: -1 | 1): string[] {
  const at = list.findIndex(c => sameCategory(c, name)), to = at + delta;
  if (at < 0 || to < 0 || to >= list.length) return [...list];
  const out = [...list];
  [out[at], out[to]] = [out[to]!, out[at]!];
  return out;
}

export const removeCategory = (list: readonly string[], name: string) => list.filter(c => !sameCategory(c, name));
