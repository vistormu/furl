import {expect, test} from 'bun:test';
import {clampCursor, forgetSession, prunePositions, recallSession, rememberSession, usableCamera, validSpeedIndex, type TabPosition} from '../../src/ui/workspace-session.ts';

const pos = (cursor: number): TabPosition => ({cursor, inverse: false, mirror: null, simplify: null});

test('a session is kept per workspace until forgotten', () => {
  rememberSession('w1', {positions: new Map([['a', pos(3)]]), analytics: true, speedIndex: 2, selected: 's', camera: null});
  expect(recallSession('w1')?.positions.get('a')?.cursor).toBe(3);
  expect(recallSession('w2')).toBeUndefined();
  forgetSession('w1');
  expect(recallSession('w1')).toBeUndefined();
});

test('a cursor stays inside the sequence that is left', () => {
  expect(clampCursor(9, 4)).toBe(4);
  expect(clampCursor(2, 4)).toBe(2);
  expect(clampCursor(3, 0)).toBe(0);
  expect(clampCursor(-1, 4)).toBe(0);
  expect(clampCursor(Number.NaN, 4)).toBe(0);
});

test('positions of deleted tabs are dropped', () => {
  const kept = prunePositions(new Map([['a', pos(1)], ['b', pos(2)]]), ['b', 'c']);
  expect([...kept.keys()]).toEqual(['b']);
});

test('speed indexes outside the speed list are ignored', () => {
  expect(validSpeedIndex(2)).toBe(2);
  expect(validSpeedIndex(99)).toBeNull();
  expect(validSpeedIndex(-1)).toBeNull();
  expect(validSpeedIndex(1.5)).toBeNull();
});

test('a camera is reused only under the same default view and with sane numbers', () => {
  const snapshot = [1, 2, 3, 0, 1, 0, 1];
  expect(usableCamera({snapshot, view: 'UFR'}, 'UFR')).toBe(snapshot);
  expect(usableCamera({snapshot, view: 'UFR'}, 'UBR')).toBeNull();
  expect(usableCamera(null, 'UFR')).toBeNull();
  expect(usableCamera({snapshot: [0, 0, 0, 0, 1, 0, 1], view: 'UFR'}, 'UFR')).toBeNull();
  expect(usableCamera({snapshot: [Number.NaN, 2, 3, 0, 1, 0, 1], view: 'UFR'}, 'UFR')).toBeNull();
});

test('camera poses with parallel, zero or non-finite vectors are refused', async () => {
  const {validCameraPose} = await import('../../src/renderer/camera-pose.ts');
  expect(validCameraPose([1, 2, 3, 0, 1, 0, 1])).toBe(true);
  expect(validCameraPose([0, 5, 0, 0, 1, 0, 1])).toBe(false);
  expect(validCameraPose([1, 1, 1, 0, 0, 0, 1])).toBe(false);
  expect(validCameraPose([1, 1, Infinity, 0, 1, 0, 1])).toBe(false);
});

test('only the live saver of a workspace is flushed', async () => {
  const {flushLiveSession, setLiveSaver, clearLiveSaver} = await import('../../src/ui/workspace-session.ts');
  const calls: string[] = [];
  const a = () => calls.push('a'), b = () => calls.push('b');
  setLiveSaver('w', a); setLiveSaver('w', b);
  clearLiveSaver('w', a);
  flushLiveSession('w');
  clearLiveSaver('w', b);
  flushLiveSession('w');
  expect(calls).toEqual(['b']);
});
