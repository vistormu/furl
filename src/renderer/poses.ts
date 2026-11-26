// Pure piece poses for the 3×3×3. Poses are derived only from the authoritative CubeState3x3; meshes never feed back into puzzle state.
import * as THREE from 'three';
import {applyMove, CUBE_3X3_FAMILIES, ORBITS, PIECE_BY_ID, type CubeState3x3, type Move, type Orbit, type PieceId} from '../domain/index.ts';

export type Pose = {position: THREE.Vector3; quaternion: THREE.Quaternion};
/** A turn in progress from the state passed alongside it; `progress` is clamped to [0, 1]. */
export type TurnPose = {readonly move: Move; readonly progress: number};

export const FACE_NORMAL: Readonly<Record<string, THREE.Vector3>> = {
  U: new THREE.Vector3(0, 1, 0), D: new THREE.Vector3(0, -1, 0), R: new THREE.Vector3(1, 0, 0),
  L: new THREE.Vector3(-1, 0, 0), F: new THREE.Vector3(0, 0, 1), B: new THREE.Vector3(0, 0, -1),
};
export const normalOf = (face: string) => FACE_NORMAL[face]!.clone();
/** the direction a center's orientation marker points at orientation 0 */
export const centerUp = (face: string) => (face === 'U' ? new THREE.Vector3(0, 0, -1) : face === 'D' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
/** slot label such as `UFR` for the slot at `index` of an orbit */
export const slotLabel = (orbit: Orbit, index: number) => PIECE_BY_ID.get(`${orbit}:${index}` as PieceId)!.faces;
export const slotPosition = (orbit: Orbit, index: number) => new THREE.Vector3(...PIECE_BY_ID.get(`${orbit}:${index}` as PieceId)!.coordinates);

const basis = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));

/** Exact resting poses of all 26 pieces for a state, keyed by stable piece id. */
export function restingPoses(state: CubeState3x3): Map<PieceId, Pose> {
  const result = new Map<PieceId, Pose>();
  for (const orbit of ORBITS)
    for (let at = 0; at < state[orbit].pieces.length; at++) {
      const id = state[orbit].pieces[at]!;
      const orientation = state[orbit].orientation[at]!;
      const source = slotLabel(orbit, id);
      const destination = slotLabel(orbit, at);
      let a: THREE.Vector3, b: THREE.Vector3, ta: THREE.Vector3, tb: THREE.Vector3;
      if (orbit === 'CENTERS') {
        a = normalOf(source); b = centerUp(source);
        ta = normalOf(destination); tb = centerUp(destination).applyAxisAngle(ta, -Math.PI / 2 * orientation);
      } else {
        a = normalOf(source[0]!); b = normalOf(source[1]!);
        const width = destination.length;
        const offset = (width - orientation) % width;
        ta = normalOf(destination[offset]!); tb = normalOf(destination[(offset + 1) % width]!);
      }
      const matrix = basis(ta, tb).multiply(basis(a, b).transpose());
      result.set(`${orbit}:${id}` as PieceId, {position: slotPosition(orbit, at), quaternion: new THREE.Quaternion().setFromRotationMatrix(matrix).normalize()});
    }
  return result;
}

/** rotation axis, affected layers along it, and the sign of a clockwise quarter turn, per family */
export const TURN_GEOMETRY: Readonly<Record<string, {axis: THREE.Vector3; layers: readonly number[]; sign: number}>> = Object.fromEntries(
  ([
    ['R', 'R', [1], -1], ['L', 'R', [-1], 1], ['U', 'U', [1], -1], ['D', 'U', [-1], 1], ['F', 'F', [1], -1], ['B', 'F', [-1], 1],
    ['Rw', 'R', [0, 1], -1], ['Lw', 'R', [-1, 0], 1], ['Uw', 'U', [0, 1], -1], ['Dw', 'U', [-1, 0], 1], ['Fw', 'F', [0, 1], -1], ['Bw', 'F', [-1, 0], 1],
    ['M', 'R', [0], 1], ['E', 'U', [0], 1], ['S', 'F', [0], -1], ['x', 'R', [-1, 0, 1], -1], ['y', 'U', [-1, 0, 1], -1], ['z', 'F', [-1, 0, 1], -1],
  ] as const).map(([name, axis, layers, sign]) => [name, {axis: FACE_NORMAL[axis]!, layers, sign}]),
);

export const clampProgress = (progress: number) => (Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : progress > 0 ? 1 : 0);

/**
 * Poses for `state`, or for a turn applied to `state` at `turn.progress`. Progress is clamped to [0, 1] (Firefox may report
 * rAF timestamps before the animation start). At progress 1 the poses are the exact Bend endpoint `applyMove(state, move)`;
 * before that the affected layers rotate rigidly about the turn axis.
 */
export function computePiecePoses(state: CubeState3x3, turn?: TurnPose): Map<PieceId, Pose> {
  if (!turn) return restingPoses(state);
  const progress = clampProgress(turn.progress);
  if (progress >= 1) return restingPoses(applyMove(state, turn.move));
  const result = restingPoses(state);
  const family = CUBE_3X3_FAMILIES[turn.move.family];
  const geometry = family === undefined ? undefined : TURN_GEOMETRY[family];
  if (!geometry) throw new RangeError(`unknown family index ${turn.move.family}`);
  if (progress === 0) return result;
  const angle = geometry.sign * (turn.move.reversed ? -1 : 1) * turn.move.amount * Math.PI / 2 * progress;
  const q = new THREE.Quaternion().setFromAxisAngle(geometry.axis, angle);
  for (const pose of result.values())
    if (geometry.layers.includes(Math.round(pose.position.dot(geometry.axis)))) {
      pose.position.applyQuaternion(q);
      pose.quaternion.premultiply(q);
    }
  return result;
}
