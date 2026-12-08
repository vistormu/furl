// Pure analytics geometry: focus sets, uniform fade, camera visibility culling and 3D paths for cycle arcs and orientation marks.
// The renderer projects these to an SVG overlay; nothing here touches WebGL or the DOM.
import * as THREE from 'three';
import {PIECE_BY_ID, type CubeState3x3, type CycleAnalysis, type Orbit, type PieceId} from '../domain/index.ts';
import {centerUp, normalOf, slotLabel, slotPosition} from './poses.ts';

export const FADE_OPACITY = 0.26;
export const COLOR_DIM = '#4E6294';
export const COLOR_FOCUS = '#1A1A2E';
export const COLOR_HALO = '#FFFFFF';

/** What the workspace hands the renderer while analytics is on: the cumulative-effect analysis of the sequence prefix up to the current step. */
export type AnalyticsOverlayState = {readonly analysis: CycleAnalysis};

const cyclesOf = (analysis: CycleAnalysis): ReadonlyArray<readonly [Orbit, readonly number[]]> => [
  ...analysis.corners.map(c => ['CORNERS', c] as const),
  ...analysis.edges.map(c => ['EDGES', c] as const),
  ...analysis.centers.map(c => ['CENTERS', c] as const),
];

/** Pieces kept at full strength when `id` is focused: its whole permutation cycle, or just itself. Only one cycle is focused. */
export function focusSet(analysis: CycleAnalysis | null, id: PieceId | null): ReadonlySet<PieceId> {
  if (!id) return new Set();
  const set = new Set<PieceId>([id]);
  const info = PIECE_BY_ID.get(id);
  if (analysis && info)
    for (const [orbit, cycle] of cyclesOf(analysis))
      if (orbit === info.orbit && cycle.includes(info.index)) for (const index of cycle) set.add(`${orbit}:${index}` as PieceId);
  return set;
}

/** 1 for every piece when nothing is focused; otherwise 1 for focused pieces and 0.26 for all others (stickers and plastic alike). */
export const fadeOpacity = (id: PieceId, focus: ReadonlySet<PieceId>) => (focus.size === 0 || focus.has(id) ? 1 : FADE_OPACITY);

const FACE_LETTERS = ['U', 'D', 'R', 'L', 'F', 'B'] as const;
const facing = (normal: THREE.Vector3, point: THREE.Vector3, camera: THREE.Vector3) => normal.dot(new THREE.Vector3().subVectors(camera, point));

export type SlotAnchor = {readonly point: THREE.Vector3; readonly normal: THREE.Vector3};
/** The sticker of a slot most facing the camera, or null when none of the slot's outward faces can be seen. */
export function slotAnchor(orbit: Orbit, slot: number, camera: THREE.Vector3): SlotAnchor | null {
  const center = slotPosition(orbit, slot);
  let best: SlotAnchor | null = null, bestScore = 1e-6;
  for (const face of slotLabel(orbit, slot)) {
    const normal = normalOf(face);
    const point = center.clone().addScaledVector(normal, 0.5);
    const score = facing(normal, point, camera);
    if (score > bestScore) { best = {point, normal}; bestScore = score; }
  }
  return best;
}

const OFFSET = 0.27;
export type CycleAnchor = {
  readonly slot: number;
  /** the sticker this slot is drawn on and its center on the surface */
  readonly center: SlotAnchor;
  /** where the arrow leaving this slot starts: a cardinal offset from the sticker center */
  readonly out: SlotAnchor;
  /** where the arrow arriving at this slot ends: a different cardinal offset */
  readonly into: SlotAnchor;
};

/** The sticker's local axes on its face plane: up (as for center marks) and its clockwise tangent. */
export function stickerAxes(normal: THREE.Vector3): {u: THREE.Vector3; t: THREE.Vector3} {
  const face = FACE_LETTERS.find(f => normalOf(f).dot(normal) > 0.99)!;
  const u = centerUp(face);
  return {u, t: new THREE.Vector3().crossVectors(u, normal)};
}

/**
 * Per-slot anchors for a cycle: the arrow out of a slot and the arrow into it attach to different ones of the four cardinal
 * offsets around the sticker center (toward the next and previous slot respectively), so they never meet. Null when a slot is hidden.
 */
export function cycleAnchors(orbit: Orbit, cycle: readonly number[], camera: THREE.Vector3): CycleAnchor[] | null {
  const centers = cycle.map(slot => slotAnchor(orbit, slot, camera));
  if (centers.some(c => c === null)) return null;
  const n = cycle.length;
  return cycle.map((slot, i) => {
    const center = centers[i]!;
    const {u, t} = stickerAxes(center.normal);
    const cardinals = [u, t, u.clone().negate(), t.clone().negate()];
    const pick = (target: SlotAnchor, not?: THREE.Vector3) => {
      const v = target.point.clone().sub(center.point);
      v.addScaledVector(center.normal, -v.dot(center.normal));
      if (v.lengthSq() < 1e-9) v.copy(u);
      let best = cardinals[0]!, score = -Infinity;
      for (const c of cardinals) {
        if (not && c.dot(not) > 0.99) continue;
        const s = c.dot(v);
        if (s > score) { best = c; score = s; }
      }
      return best;
    };
    const outDir = pick(centers[(i + 1) % n]!);
    const inDir = pick(centers[(i - 1 + n) % n]!, outDir);
    const at = (dir: THREE.Vector3): SlotAnchor => ({point: center.point.clone().addScaledVector(dir, OFFSET), normal: center.normal});
    return {slot, center, out: at(outDir), into: at(inDir)};
  });
}

/** A cycle is drawn only while every slot on its path is visible to the camera. */
export const isCycleVisible = (orbit: Orbit, cycle: readonly number[], camera: THREE.Vector3) => cycle.every(slot => slotAnchor(orbit, slot, camera) !== null);

const SURFACE = 1.5;
const CLEARANCE = 0.08;
const chebyshev = (v: THREE.Vector3) => Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));

/** Smooth elevated arc between two surface points; every sample stays on or outside the cube [-1.5, 1.5]^3 (>= 0.08 clear mid-arc). */
export function arcPath(a: SlotAnchor, b: SlotAnchor, samples = 28): THREE.Vector3[] {
  const lift = a.normal.clone().add(b.normal);
  if (lift.lengthSq() < 0.01) lift.copy(a.normal);
  lift.normalize();
  const height = 0.3 + 0.17 * a.point.distanceTo(b.point);
  return Array.from({length: samples + 1}, (_, i) => {
    const t = i / samples;
    const p = new THREE.Vector3().lerpVectors(a.point, b.point, t).addScaledVector(lift, height * Math.sin(Math.PI * t));
    const need = SURFACE + CLEARANCE * Math.min(1, 4 * Math.sin(Math.PI * t));
    const have = chebyshev(p);
    if (have < 1e-6) return lift.clone().multiplyScalar(need);
    return have < need ? p.multiplyScalar(need / have) : p; // radial lift out of the cube
  });
}

/** True when the straight line from the camera to `point` passes through the solid cube before reaching it. */
export function isOccluded(point: THREE.Vector3, camera: THREE.Vector3): boolean {
  const d = new THREE.Vector3().subVectors(point, camera);
  let enter = 0, exit = 1;
  const h = SURFACE - 1e-6;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(d[axis]) < 1e-12) { if (Math.abs(camera[axis]) > h) return false; continue; }
    const t1 = (-h - camera[axis]) / d[axis], t2 = (h - camera[axis]) / d[axis];
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
  }
  return enter < exit && enter < 1 - 1e-6;
}

/** The overlay is drawn only for a settled cube: not mid-turn, and not during continuous playback (where `turn` is briefly null between consecutive turns). */
export const overlayVisible = (analytics: unknown, turning: boolean, playing: boolean) => !!analytics && !turning && !playing;

/** The piece that drives focus: a locked selection stays focused while the pointer hovers elsewhere. */
export const activeFocusId = (selected: PieceId | null, hovered: PieceId | null) => selected ?? hovered;

export type OverlayItem =
  | {readonly kind: 'cycle'; readonly orbit: Orbit; readonly cycle: readonly number[]; readonly ids: readonly PieceId[]; readonly focused: boolean; readonly arcs: readonly THREE.Vector3[][]; /** a 2-cycle: one arc between the two stickers with a head at each end and no origin dot */ readonly doubleHeaded: boolean}
  | {readonly kind: 'rotation' | 'twist' | 'flip'; readonly id: PieceId; readonly focused: boolean; readonly arcs: readonly THREE.Vector3[][]; readonly doubleHeaded: boolean};

/** A locked piece isolates its effect. Hover keeps the other paths dimmed. */
export function filterOverlayForSelection(
  items: readonly OverlayItem[],
  selected: string | null,
  focus: ReadonlySet<string>,
): readonly OverlayItem[] {
  return selected && focus.size ? items.filter(item => item.focused) : items;
}

const sweep = (center: THREE.Vector3, u: THREE.Vector3, t: THREE.Vector3, radius: number, from: number, to: number, samples = 20) =>
  Array.from({length: samples + 1}, (_, i) => {
    const angle = (from + (to - from) * i / samples) * Math.PI / 180;
    return center.clone().addScaledVector(u, radius * Math.cos(angle)).addScaledVector(t, radius * Math.sin(angle));
  });

function centerRotation(slot: number, delta: number, id: PieceId, focused: boolean, camera: THREE.Vector3): OverlayItem | null {
  const face = slotLabel('CENTERS', slot);
  const n = normalOf(face);
  const c = n.clone().multiplyScalar(1.51);
  if (facing(n, c, camera) <= 1e-6) return null;
  const u = centerUp(face);
  const t = new THREE.Vector3().crossVectors(u, n); // clockwise seen from outside
  const arcs = delta === 2
    ? [sweep(c, u, t, 0.34, 8, 90), sweep(c, u, t, 0.34, 188, 270)]
    : delta === 1 ? [sweep(c, u, t, 0.34, 6, 90)] : [sweep(c, u, t, 0.34, -6, -90)];
  return {kind: 'rotation', id, focused, arcs, doubleHeaded: false};
}

function cornerTwist(slot: number, clockwise: boolean, id: PieceId, focused: boolean, camera: THREE.Vector3): OverlayItem | null {
  const dir = slotPosition('CORNERS', slot).normalize();
  const vertex = slotPosition('CORNERS', slot).multiplyScalar(1.5).addScaledVector(dir, 0.12);
  if (facing(dir, vertex, camera) <= 1e-6) return null;
  const e1 = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const e2 = new THREE.Vector3().crossVectors(dir, e1);
  const arc = clockwise ? sweep(vertex, e1, e2, 0.42, 20, -230, 30) : sweep(vertex, e1, e2, 0.42, -20, 230, 30);
  return {kind: 'twist', id, focused, arcs: [arc], doubleHeaded: false};
}

function edgeFlip(slot: number, id: PieceId, focused: boolean, camera: THREE.Vector3): OverlayItem | null {
  const faces = slotLabel('EDGES', slot);
  const n1 = normalOf(faces[0]!), n2 = normalOf(faces[1]!);
  const e = slotPosition('EDGES', slot);
  const out = n1.clone().add(n2).normalize();
  const mid = e.clone().addScaledVector(n1, 0.5).addScaledVector(n2, 0.5);
  if (facing(out, mid, camera) <= 1e-6) return null;
  const s1 = e.clone().addScaledVector(n1, 0.5), s2 = e.clone().addScaledVector(n2, 0.5);
  const arc = Array.from({length: 17}, (_, i) => {
    const t = i / 16;
    return new THREE.Vector3().lerpVectors(s1, s2, t).addScaledVector(out, 0.3 * Math.sin(Math.PI * t) + 0.04);
  });
  return {kind: 'flip', id, focused, arcs: [arc], doubleHeaded: true};
}

/**
 * Everything analytics draws for the current camera: permutation cycles (only while their whole path is visible) and an
 * orientation mark for every piece whose orientation changed. `focus` is the focused piece set (empty: all dimmed).
 */
export function computeOverlay(analysis: CycleAnalysis, focus: ReadonlySet<PieceId>, camera: THREE.Vector3): OverlayItem[] {
  const items: OverlayItem[] = [];
  for (const [orbit, cycle] of cyclesOf(analysis)) {
    if (cycle.length < 2 || !isCycleVisible(orbit, cycle, camera)) continue;
    const ids = cycle.map(index => `${orbit}:${index}` as PieceId);
    const anchors = cycleAnchors(orbit, cycle, camera)!;
    const swap = cycle.length === 2;
    const arcs = swap ? [arcPath(anchors[0]!.center, anchors[1]!.center)] : anchors.map((anchor, i) => arcPath(anchor.out, anchors[(i + 1) % anchors.length]!.into));
    if (arcs.some(arc => arc.some(point => isOccluded(point, camera)))) continue; // the whole path must be unobstructed
    items.push({kind: 'cycle', orbit, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap});
  }
  for (const effect of analysis.orientationChanges) {
    const focused = focus.has(effect.id);
    const item = effect.orbit === 'CENTERS' ? centerRotation(effect.slot, effect.orientation, effect.id, focused, camera)
      : effect.orbit === 'CORNERS' ? cornerTwist(effect.slot, effect.change === 'twist-cw', effect.id, focused, camera)
      : edgeFlip(effect.slot, effect.id, focused, camera);
    if (item) items.push(item);
  }
  return items;
}

/** The slot where a piece currently sits in `state`. */
export function currentSlot(state: CubeState3x3, id: PieceId): number {
  const info = PIECE_BY_ID.get(id)!;
  return state[info.orbit].pieces.indexOf(info.index);
}
