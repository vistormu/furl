import {expect, test} from 'bun:test';
import {PANE_SELECTOR, recallPane, recallWindow, rememberPane, rememberPanes, rememberWindow, restorePanes} from '../../src/ui/scroll.ts';

const root = (...panes: {className: string; scrollTop: number}[]) =>
  ({querySelectorAll: (selector: string) => { expect(selector).toBe(PANE_SELECTOR); return {forEach: (fn: (pane: unknown, i: number) => void) => panes.forEach(fn)}; }}) as unknown as ParentNode;

test('window scroll is remembered per route key', () => {
  rememberWindow('/guides/a', {x: 0, y: 420});
  rememberWindow('/guides/a?edit=1', {x: 0, y: 10});
  expect(recallWindow('/guides/a')).toEqual({x: 0, y: 420});
  expect(recallWindow('/guides/a?edit=1')).toEqual({x: 0, y: 10});
  expect(recallWindow('/guides/never')).toBeUndefined();
});

test('pane scroll is saved per route and restored by position', () => {
  const left = [{className: 'prim-list', scrollTop: 90}, {className: 'list-well', scrollTop: 0}];
  rememberPanes('/settings', root(...left));
  const back = [{className: 'prim-list', scrollTop: 0}, {className: 'list-well', scrollTop: 5}];
  restorePanes('/settings', root(...back));
  expect(back.map(p => p.scrollTop)).toEqual([90, 5]); // an unscrolled pane keeps its fresh value
  const other = [{className: 'prim-list', scrollTop: 0}];
  restorePanes('/elsewhere', root(...other));
  expect(other[0]!.scrollTop).toBe(0);
});

test('named panes forget a pane scrolled back to the top', () => {
  rememberPane('guide:x:edit', 300);
  expect(recallPane('guide:x:edit')).toBe(300);
  rememberPane('guide:x:edit', 0);
  expect(recallPane('guide:x:edit')).toBe(0);
});
