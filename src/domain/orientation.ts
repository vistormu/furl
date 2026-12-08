// View-relative moves of the 3×3×3: a workspace's `F`, `R`, `x`... are named from its default view, so each one is
// conjugated by the signed axis permutation that carries the view's frame onto the world frame.
import {CUBE_3X3_FAMILIES} from './catalog.ts';
import type {Vec3} from './rigid.ts';
import {dot as along} from './rigid.ts';
import type {Move} from './sequence-types.ts';
import {frameToView, frameToWorld, IDENTITY_FRAME, OCTAHEDRAL_FRAMES, ORTHOGONAL_MIRROR_PLANES, reflectVec, type Frame, type MirrorPlane} from './symmetry.ts';

type Vec = Vec3;

/** The octahedral view frames, shared with every cuboid puzzle (the world frame is right = +X, up = +Y, front = +Z). */
const frameOf = (viewId: string): Frame => OCTAHEDRAL_FRAMES[viewId] ?? IDENTITY_FRAME;

const U: Vec = [0, 1, 0], R: Vec = [1, 0, 0], F: Vec = [0, 0, 1], D: Vec = [0, -1, 0], L: Vec = [-1, 0, 0], B: Vec = [0, 0, -1];
/** The rotation axis each family turns about, by family index (`M` follows `L`, `E` follows `D`, `S` follows `F`, `x y z` follow `R U F`). */
const AXES: Readonly<Record<string, Vec>> = {U, R, F, D, L, B, Uw: U, Rw: R, Fw: F, Dw: D, Lw: L, Bw: B, M: L, E: D, S: F, x: R, y: U, z: F};
const FAMILY_AXES: readonly Vec[] = CUBE_3X3_FAMILIES.map(name => AXES[name]!);
/** Families that can be conjugated into one another: faces, wide turns, slices, and rotations. */
const GROUPS = [[0, 6], [6, 12], [12, 15], [15, 18]] as const;
const FAMILY_COUNT = CUBE_3X3_FAMILIES.length;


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

/** A move named in `viewId`'s frame, as the physical (world-frame) move it performs. Virtual half-turn families are kept virtual. */
export const mapCubeMove = (viewId: string, move: Move): Move => conjugate(move, v => frameToWorld(frameOf(viewId), v));
/** The inverse of `mapCubeMove`: a physical move as it is named in `viewId`'s frame. */
export const unmapCubeMove = (viewId: string, move: Move): Move => conjugate(move, v => frameToView(frameOf(viewId), v));

/** The three orthogonal mirror planes of the 3×3×3. Virtual half-turn families stay virtual and keep their direction. */
export const CUBE_3X3_MIRROR_PLANES: readonly MirrorPlane[] = Object.freeze(
  ORTHOGONAL_MIRROR_PLANES.map(({id, label, normal}) =>
    Object.freeze({
      id,
      label,
      mirrorMove: (move: Move): Move => {
        const base = move.family % FAMILY_COUNT;
        const [from, to] = GROUPS.find(([a, b]) => base >= a && base < b)!;
        const axis = reflectVec(FAMILY_AXES[base]!, normal);
        const offset = move.family - base;
        const selfInverse = offset > 0 || (move.amount * 2) % 4 === 0;
        for (const sign of [1, -1])
          for (let family = from; family < to; family++)
            if (along(axis, FAMILY_AXES[family]!) === sign)
              return {family: family + offset, amount: move.amount, reversed: selfInverse ? move.reversed : sign > 0 ? !move.reversed : move.reversed};
        throw new RangeError(`no family turns about ${axis}`);
      },
    }),
  ),
);
