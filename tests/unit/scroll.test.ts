import {expect, test} from 'bun:test';
import {PANES, panesToRestore, recallPane, recallWindow, rememberPane, rememberPanes, rememberWindow, retryScroll} from '../../src/ui/scroll.ts';

type Fake = {scrollTop: number; hidden?: boolean; closest: (s: string) => unknown};
const fake = (scrollTop: number, hidden = false): Fake => ({scrollTop, hidden, closest: () => hidden ? {} : null});
const root = (byRole: Record<string, Fake[]>) =>
  ({querySelectorAll: (selector: string) => byRole[PANES.find(p => p.selector === selector)!.role] ?? []}) as unknown as ParentNode;

test('window scroll is remembered per route key', () => {
  rememberWindow('/guides/a', {x: 0, y: 420});
  rememberWindow('/guides/a?edit=1', {x: 0, y: 10});
  expect(recallWindow('/guides/a')).toEqual({x: 0, y: 420});
  expect(recallWindow('/guides/a?edit=1')).toEqual({x: 0, y: 10});
  expect(recallWindow('/guides/never')).toBeUndefined();
});

test('panes are saved by role and restored only when visible', () => {
  rememberPanes('/w', root({prims: [fake(90)], composer: [fake(40)], library: [fake(7)]}));
  const back = root({prims: [fake(0)], composer: [fake(0)], library: [fake(0, true)]});
  expect(panesToRestore('/w', back).map(p => p.top).sort()).toEqual([40, 90]);
  expect(panesToRestore('/elsewhere', back)).toEqual([]);
});

test('a hidden pane never erases its saved offset', () => {
  rememberPanes('/h', root({library: [fake(55)]}));
  rememberPanes('/h', root({library: [fake(0, true)]})); // library closed while leaving
  expect(panesToRestore('/h', root({library: [fake(0)]})).map(p => p.top)).toEqual([55]);
});

test('named panes forget a pane scrolled back to the top', () => {
  rememberPane('guide:x:edit', 300);
  expect(recallPane('guide:x:edit')).toBe(300);
  rememberPane('guide:x:edit', 0);
  expect(recallPane('guide:x:edit')).toBe(0);
});

test('scroll restoration retries a clamped position until layout grows', () => {
  const frames: FrameRequestCallback[] = [];
  let height = 50, top = 0, finished = 0, attempts = 0;
  retryScroll(() => { attempts++; top = Math.min(100, height); return top === 100; }, () => finished++, fn => frames.push(fn));
  expect(top).toBe(50);
  height = 100;
  frames.shift()!(0);
  expect([top, attempts, finished, frames.length]).toEqual([100, 2, 1, 0]);
});

test('scroll restoration stops after a bounded number of retries', () => {
  const frames: FrameRequestCallback[] = [];
  let attempts = 0, finished = 0;
  retryScroll(() => { attempts++; return false; }, () => finished++, fn => frames.push(fn));
  while (frames.length) frames.shift()!(0);
  expect([attempts, finished]).toEqual([6, 1]);
});
