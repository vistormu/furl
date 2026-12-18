/** A camera snapshot (position, up, zoom) is usable when position and up are finite, non-zero and not parallel. */
export function validCameraPose(snapshot: readonly number[]): boolean {
  if (snapshot.length < 6 || !snapshot.slice(0, 6).every(Number.isFinite)) return false;
  const [px, py, pz, ux, uy, uz] = snapshot as [number, number, number, number, number, number];
  const p = Math.hypot(px, py, pz), u = Math.hypot(ux, uy, uz);
  if (p < 1e-6 || u < 1e-6) return false;
  const cross = Math.hypot(py * uz - pz * uy, pz * ux - px * uz, px * uy - py * ux);
  return cross / (p * u) > 1e-3;
}
