export const CATEGORIES_KEY = 'furl:collection-categories.v1';
export const MAX_CATEGORY_LENGTH = 60;

let memory: string[] | undefined;

/** A trimmed, non-empty category name of at most 60 characters, or undefined. */
export function normalizeCategory(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  return trimmed && trimmed.length <= MAX_CATEGORY_LENGTH ? trimmed : undefined;
}

function clean(list: unknown): string[] {
  const out: string[] = [];
  if (Array.isArray(list)) for (const item of list) {
    const name = normalizeCategory(item);
    if (name && !out.includes(name)) out.push(name);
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
  for (const {category} of workspaces) if (category && !out.includes(category)) out.push(category);
  return out;
}

export const listCategories = (workspaces: readonly {category?: string}[]) => mergeCategories(loadCategoryList(), workspaces);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Returns the list with `name` appended, or the same list when the name is invalid or already used. */
export function addCategory(list: readonly string[], name: string): string[] {
  const n = normalizeCategory(name);
  return n && !list.some(c => same(c, n)) ? [...list, n] : [...list];
}

export function renameCategory(list: readonly string[], from: string, to: string): string[] {
  const n = normalizeCategory(to);
  if (!n || !list.includes(from) || list.some(c => c !== from && same(c, n))) return [...list];
  return list.map(c => (c === from ? n : c));
}

export function moveCategory(list: readonly string[], name: string, delta: -1 | 1): string[] {
  const at = list.indexOf(name), to = at + delta;
  if (at < 0 || to < 0 || to >= list.length) return [...list];
  const out = [...list];
  [out[at], out[to]] = [out[to]!, out[at]!];
  return out;
}

export const removeCategory = (list: readonly string[], name: string) => list.filter(c => c !== name);
