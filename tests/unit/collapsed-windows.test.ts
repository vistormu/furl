import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {COLLAPSED_KEY, makeCollapsible, isCollapsed, resetCollapsedMemory, setCollapsed, windowKey} from '../../src/ui/collapsed-windows.ts';

const store = new Map<string, string>();
const fake = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
};
const g = globalThis as {localStorage?: unknown};
let original: unknown;

beforeEach(() => { original = g.localStorage; store.clear(); resetCollapsedMemory(); g.localStorage = fake; });
afterEach(() => { g.localStorage = original; });

describe('collapsed windows', () => {
  test('windows start expanded and remember collapse across reads', () => {
    const key = windowKey('puzzles', 'category', 'cuboids');
    expect(isCollapsed(key)).toBe(false);
    setCollapsed(key, true);
    expect(isCollapsed(key)).toBe(true);
    expect(JSON.parse(store.get(COLLAPSED_KEY)!)).toEqual([key]);
    setCollapsed(key, false);
    expect(isCollapsed(key)).toBe(false);
  });

  test('corrupt stored data recovers to expanded', () => {
    store.set(COLLAPSED_KEY, '{nope');
    expect(isCollapsed('puzzles:category:cuboids')).toBe(false);
    store.set(COLLAPSED_KEY, '{"a":1}');
    expect(isCollapsed('a')).toBe(false);
    store.set(COLLAPSED_KEY, JSON.stringify([1, 'puzzles:category:cuboids']));
    expect(isCollapsed('puzzles:category:cuboids')).toBe(true);
  });

  test('keys never collide between routes and built-in windows', () => {
    const keys = [
      windowKey('collection', 'single'),
      windowKey('collection', 'uncategorized'),
      windowKey('collection', 'category', 'collection'),
      windowKey('collection', 'category', 'uncategorized'),
      windowKey('puzzles', 'category', 'collection'),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    setCollapsed(keys[2]!, true);
    expect(isCollapsed(keys[0]!)).toBe(false);
    expect(isCollapsed(keys[1]!)).toBe(false);
  });

  test('falls back to memory when storage throws', () => {
    g.localStorage = {getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }};
    setCollapsed('collection:single', true);
    expect(isCollapsed('collection:single')).toBe(true);
  });

  test('stale readable storage never overrides memory after a rejected write', () => {
    store.set(COLLAPSED_KEY, '[]');
    g.localStorage = {getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw new Error('quota'); }};
    setCollapsed('collection:single', true);
    expect(isCollapsed('collection:single')).toBe(true);
    setCollapsed('collection:single', false);
    expect(isCollapsed('collection:single')).toBe(false);
  });

  test('colliding category names get distinct body ids', () => {
    const ids = ['a+b', 'a b'].map(name => {
      const body = {} as HTMLElement;
      const make = () => ({setAttribute() {}, append() {}, addEventListener() {}, set innerHTML(_: string) {}, set textContent(_: string) {}} as unknown as HTMLElement);
      const created: Record<string, HTMLElement> = {};
      const doc = globalThis as {document?: unknown};
      const saved = doc.document;
      doc.document = {createElement: (tag: string) => (created[tag] = make())};
      try { makeCollapsible(make(), body, windowKey('collection', 'category', name), name); } finally { doc.document = saved; }
      return body.id;
    });
    expect(ids[0]).not.toBe(ids[1]);
  });
});
