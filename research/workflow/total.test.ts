import { expect, test } from "bun:test";
import { total } from "./total";

test("empty input sums to zero", () => {
  expect(total([])).toBe(0);
});

test("every item contributes, including the last", () => {
  expect(total([7])).toBe(7);
  expect(total([1, 2, 4])).toBe(7);
});

test("signed values and zero are preserved without mutating input", () => {
  const values = Object.freeze([-4, 0, 1.5, 2.5]);
  expect(total(values)).toBe(0);
  expect(values).toEqual([-4, 0, 1.5, 2.5]);
});
