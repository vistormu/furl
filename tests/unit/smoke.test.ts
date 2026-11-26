import {expect, test} from 'bun:test';
import smoke from '../../src/generated/bend/smoke/smoke.mjs';

test('emitted smoke module cycles slots and inverts', () => {
  const s = {$: 'Slots', a: 0, b: 1, c: 2, d: 3};
  expect(smoke.forward(s)).toEqual({$: 'Slots', a: 3, b: 0, c: 1, d: 2});
  expect(smoke.backward(smoke.forward(s))).toEqual(s);
});
