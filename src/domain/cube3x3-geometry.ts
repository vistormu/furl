import {CUBE_3X3_FAMILIES} from "./catalog.ts";
import {FACE_NORMALS, type Vec3} from "./rigid.ts";
import type {SymmetryFamily} from "./symmetry.ts";

// ---- families: the 18 3×3×3 families in `CUBE_3X3_FAMILIES` order, so a family index is the bend family index ----

export type Cube3x3Family = SymmetryFamily & {
  readonly name: string;
  readonly description: string;
  readonly axisIndex: 0 | 1 | 2;
  /** +1 or -1: sign of a right-handed rotation about `axisVec` for one clockwise quarter turn */
  readonly sign: 1 | -1;
  readonly order: 4;
};

export const CUBE_AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  U: 'top face', R: 'right face', F: 'front face', D: 'bottom face', L: 'left face', B: 'back face',
  Uw: 'top 2 layers', Rw: 'right 2 layers', Fw: 'front 2 layers', Dw: 'bottom 2 layers', Lw: 'left 2 layers', Bw: 'back 2 layers',
  M: 'middle slice', E: 'equator slice', S: 'standing slice', x: 'whole puzzle, X', y: 'whole puzzle, Y', z: 'whole puzzle, Z',
};
/** axis, turned layers along it, clockwise sign and the face it follows (`M` follows `L`, `E` follows `D`, `S` follows `F`) */
const GEOMETRY: Readonly<Record<string, readonly [0 | 1 | 2, readonly number[], 1 | -1, string, string]>> = {
  U: [1, [1], -1, 'U', 'face'], R: [0, [1], -1, 'R', 'face'], F: [2, [1], -1, 'F', 'face'],
  D: [1, [-1], 1, 'D', 'face'], L: [0, [-1], 1, 'L', 'face'], B: [2, [-1], 1, 'B', 'face'],
  Uw: [1, [0, 1], -1, 'U', 'wide'], Rw: [0, [0, 1], -1, 'R', 'wide'], Fw: [2, [0, 1], -1, 'F', 'wide'],
  Dw: [1, [-1, 0], 1, 'D', 'wide'], Lw: [0, [-1, 0], 1, 'L', 'wide'], Bw: [2, [-1, 0], 1, 'B', 'wide'],
  M: [0, [0], 1, 'L', 'slice'], E: [1, [0], 1, 'D', 'slice'], S: [2, [0], -1, 'F', 'slice'],
  x: [0, [-1, 0, 1], -1, 'R', 'rotation'], y: [1, [-1, 0, 1], -1, 'U', 'rotation'], z: [2, [-1, 0, 1], -1, 'F', 'rotation'],
};

export const CUBE_3X3_GEOMETRY: readonly Cube3x3Family[] = Object.freeze(
  CUBE_3X3_FAMILIES.map(name => {
    const [axisIndex, layers, sign, follows, group] = GEOMETRY[name]!;
    return Object.freeze({name, description: DESCRIPTIONS[name]!, axisIndex, axisVec: CUBE_AXES[axisIndex]!, orientVec: FACE_NORMALS[follows]!, group, layers, sign, order: 4 as const});
  }),
);
