// View-relative moves of the 3×3×3: a workspace's `F`, `R`, `x`... are named from its default view, so each one is
// conjugated by the signed axis permutation that carries the view's frame onto the world frame.
import {CUBE_3X3_FAMILIES} from './catalog.ts';
import type {Move} from './sequence-types.ts';

type Vec = readonly [number, number, number];
/** Where the view's own right, up and front axes point in world axes (the world frame is right = +X, up = +Y, front = +Z). */
type Frame = {readonly right: Vec; readonly up: Vec; readonly front: Vec};

const IDENTITY: Frame = {right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1]};
const Y: Frame = {right: [0, 0, -1], up: [0, 1, 0], front: [1, 0, 0]};
const Y2: Frame = {right: [-1, 0, 0], up: [0, 1, 0], front: [0, 0, -1]};
const Y_PRIME: Frame = {right: [0, 0, 1], up: [0, 1, 0], front: [-1, 0, 0]};
const X_PRIME: Frame = {right: [1, 0, 0], up: [0, 0, -1], front: [0, 1, 0]};
const X: Frame = {right: [1, 0, 0], up: [0, 0, 1], front: [0, -1, 0]};

const FRAMES: Readonly<Record<string, Frame>> = {
  'iso-ufr': IDENTITY, front: IDENTITY, 'iso-dfr': IDENTITY,
  'iso-ubr': Y, right: Y, 'iso-dbr': Y,
  'iso-ubl': Y2, back: Y2, 'iso-dbl': Y2,
  'iso-ufl': Y_PRIME, left: Y_PRIME, 'iso-dfl': Y_PRIME,
  top: X_PRIME, bottom: X,
};

const U: Vec = [0, 1, 0], R: Vec = [1, 0, 0], F: Vec = [0, 0, 1], D: Vec = [0, -1, 0], L: Vec = [-1, 0, 0], B: Vec = [0, 0, -1];
/** The rotation axis each family turns about, by family index (`M` follows `L`, `E` follows `D`, `S` follows `F`, `x y z` follow `R U F`). */
const AXES: Readonly<Record<string, Vec>> = {U, R, F, D, L, B, Uw: U, Rw: R, Fw: F, Dw: D, Lw: L, Bw: B, M: L, E: D, S: F, x: R, y: U, z: F};
const FAMILY_AXES: readonly Vec[] = CUBE_3X3_FAMILIES.map(name => AXES[name]!);
/** Families that can be conjugated into one another: faces, wide turns, slices, and rotations. */
const GROUPS = [[0, 6], [6, 12], [12, 15], [15, 18]] as const;
const FAMILY_COUNT = CUBE_3X3_FAMILIES.length;

const along = (v: Vec, a: Vec) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
const toWorld = (f: Frame, v: Vec): Vec => [0, 1, 2].map(i => v[0] * f.right[i]! + v[1] * f.up[i]! + v[2] * f.front[i]!) as unknown as Vec;
const toView = (f: Frame, v: Vec): Vec => [along(v, f.right), along(v, f.up), along(v, f.front)];

function conjugate(move: Move, carry: (v: Vec) => Vec): Move {
  const base = move.family % FAMILY_COUNT;
  const [from, to] = GROUPS.find(([a, b]) => base >= a && base < b)!;
  const axis = carry(FAMILY_AXES[base]!);
  const offset = move.family - base;
  // a family turning the same way about that axis, else (slices and rotations have one axis each) its inverse
  for (const sign of [1, -1])
    for (let family = from; family < to; family++)
      if (along(axis, FAMILY_AXES[family]!) === sign)
        return {family: family + offset, amount: move.amount, reversed: sign > 0 ? move.reversed : !move.reversed};
  throw new RangeError(`no family turns about ${axis}`);
}

const frameOf = (viewId: string) => FRAMES[viewId] ?? IDENTITY;
/** A move named in `viewId`'s frame, as the physical (world-frame) move it performs. Virtual half-turn families are kept virtual. */
export const mapCubeMove = (viewId: string, move: Move): Move => conjugate(move, v => toWorld(frameOf(viewId), v));
/** The inverse of `mapCubeMove`: a physical move as it is named in `viewId`'s frame. */
export const unmapCubeMove = (viewId: string, move: Move): Move => conjugate(move, v => toView(frameOf(viewId), v));
