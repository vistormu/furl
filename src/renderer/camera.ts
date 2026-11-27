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

/** Screen-up for a canonical view: world up, except looking straight down or up where the front face stays at the bottom. */
export function canonicalUp(direction: THREE.Vector3): THREE.Vector3 {
  const d = direction.clone().normalize();
  if (Math.abs(d.y) > 0.999) return new THREE.Vector3(0, 0, -Math.sign(d.y));
  return new THREE.Vector3(0, 1, 0);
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
 * The canonical view a d-pad press moves to from a canonical view. Arrows move the cube surface the way a drag in that direction would:
 * `right` turns the cube to the right. Prefers the nearest view that moves along the pressed direction and keeps the other axis steady.
 */
export function stepCanonical(direction: THREE.Vector3, up: THREE.Vector3, step: CameraStep): THREE.Vector3 {
  const d = direction.clone().normalize();
  const u = up.clone().addScaledVector(d, -up.dot(d)).normalize(); // true screen-up: perpendicular to the view direction
  const right = new THREE.Vector3().crossVectors(d.clone().negate(), u).normalize();
  const dx = step === 'right' ? 1 : step === 'left' ? -1 : 0;
  const dy = step === 'down' ? 1 : step === 'up' ? -1 : 0;
  const wanted = right.clone().multiplyScalar(-dx).addScaledVector(u, dy).normalize();
  let best: THREE.Vector3 | null = null, cost = Infinity;
  for (const c of CANONICAL_DIRECTIONS) {
    const angle = Math.acos(Math.min(1, Math.max(-1, c.dot(d))));
    if (angle < 1e-3) continue;
    const disp = c.clone().sub(d);
    const along = disp.dot(wanted) / disp.length();
    if (along < 0.5) continue;
    const across = dx !== 0 ? Math.abs(disp.dot(u)) : Math.abs(disp.dot(right));
    const value = angle * (1 + 1.5 * across / disp.length());
    if (value < cost) { best = c; cost = value; }
  }
  return (best ?? d).clone();
}
