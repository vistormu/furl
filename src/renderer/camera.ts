// Canonical camera angles: the eight isometric corner views and the six face views. Pure math, no WebGL.
import * as THREE from 'three';

export const CAMERA_DISTANCE = 9.3;
export type CameraStep = 'up' | 'down' | 'left' | 'right';

const unit = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** Unit view directions (cube center toward camera): 8 isometric corners then 6 faces. */
export const CANONICAL_DIRECTIONS: readonly THREE.Vector3[] = Object.freeze([
  ...[1, -1].flatMap(x => [1, -1].flatMap(y => [1, -1].map(z => unit(x, y, z)))),
  unit(1, 0, 0), unit(-1, 0, 0), unit(0, 1, 0), unit(0, -1, 0), unit(0, 0, 1), unit(0, 0, -1),
]);

/** Default screen-up for a canonical view: world up, except looking straight down or up where the front face stays at the bottom. */
export function canonicalUp(direction: THREE.Vector3): THREE.Vector3 {
  const d = direction.clone().normalize();
  if (Math.abs(d.y) > 0.999) return new THREE.Vector3(0, 0, -Math.sign(d.y));
  return new THREE.Vector3(0, 1, 0);
}

/** A camera frame: view direction (cube center toward camera) and screen-up, always orthonormal. */
export type CameraPose = {readonly direction: THREE.Vector3; readonly up: THREE.Vector3};

const AXES: readonly THREE.Vector3[] = Object.freeze([unit(1, 0, 0), unit(-1, 0, 0), unit(0, 1, 0), unit(0, -1, 0), unit(0, 0, 1), unit(0, 0, -1)]);

/**
 * The canonical pose closest to a free camera: the nearest of the 14 directions, with `up` snapped to the nearest cardinal axis
 * orthogonalised against that direction (exactly one of the four in-plane cardinals on a face view).
 */
export function nearestCanonicalPose(direction: THREE.Vector3, up: THREE.Vector3): CameraPose {
  const d = nearestCanonical(direction);
  const wanted = up.clone().addScaledVector(d, -up.dot(d));
  let best = new THREE.Vector3(), score = -Infinity;
  for (const axis of AXES) {
    const a = axis.clone().addScaledVector(d, -axis.dot(d));
    if (a.length() < 1e-3) continue;
    a.normalize();
    const s = a.dot(wanted.lengthSq() > 1e-12 ? wanted.clone().normalize() : canonicalUp(d));
    if (s > score + 1e-9) { best = a; score = s; } // earlier axis wins exact ties (diagonal rolls)
  }
  return {direction: d, up: best};
}

/** The canonical direction closest in angle to `direction`. */
export function nearestCanonical(direction: THREE.Vector3): THREE.Vector3 {
  const d = direction.clone().normalize();
  let best = CANONICAL_DIRECTIONS[0]!, score = -Infinity;
  for (const c of CANONICAL_DIRECTIONS) {
    const s = c.dot(d);
    if (s > score) { best = c; score = s; }
  }
  return best.clone();
}

/**
 * The canonical pose a d-pad press moves to. Arrows move the cube surface the way a drag in that direction would: `right` turns
 * the cube to the right. `up`/`down` rotate the whole frame about the camera's screen-right axis and `left`/`right` about its
 * screen-up axis (its nearest world axis on isometric views), to the next canonical direction on that circle, so repeating a press circles the cube without ever turning back.
 */
export function stepPose(direction: THREE.Vector3, up: THREE.Vector3, step: CameraStep): CameraPose {
  const d = direction.clone().normalize();
  const u = up.clone().addScaledVector(d, -up.dot(d)).normalize(); // true screen-up: perpendicular to the view direction
  const right = new THREE.Vector3().crossVectors(u, d);
  // on an isometric view the screen-up is a tilted cardinal, so left/right turn about that cardinal world axis (the screen-up itself on a face view)
  const spin = AXES.reduce((a, b) => (b.dot(u) > a.dot(u) + 1e-9 ? b : a));
  const axis = step === 'up' ? right : step === 'down' ? right.clone().negate() : step === 'left' ? spin.clone() : spin.clone().negate();
  let best: THREE.Vector3 | null = null, bestAngle = Infinity;
  for (const c of CANONICAL_DIRECTIONS) {
    const lift = d.dot(axis);
    if (Math.abs(c.dot(axis) - lift) > 1e-6) continue; // same height about the axis: stay on the turning circle
    let angle = Math.atan2(axis.dot(new THREE.Vector3().crossVectors(d, c)), d.dot(c) - lift * c.dot(axis));
    if (angle < 1e-6) angle += 2 * Math.PI;
    if (angle < bestAngle) { best = c; bestAngle = angle; }
  }
  if (!best) return {direction: d, up: u};
  return nearestCanonicalPose(best, u.clone().applyAxisAngle(axis, bestAngle));
}

/** The canonical direction a d-pad press moves to (see `stepPose`). */
export function stepCanonical(direction: THREE.Vector3, up: THREE.Vector3, step: CameraStep): THREE.Vector3 {
  return stepPose(direction, up, step).direction;
}
