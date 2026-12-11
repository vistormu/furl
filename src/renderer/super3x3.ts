// Visual spec of the Super 3×3×3: a 3×3×3 whose U and D faces carry a circular cut of radius 1 (0-type circles).
// Every split corner and edge is an outer piece (the cubie minus the cylinder) plus an inner piece (the cubie inside the
// cylinder: a wedge or a petal). Pieces are built mathematically from the exact cylinder/cubie intersection, never from meshes.
import * as THREE from 'three';
import {CUBOID_STICKER_COLORS} from '../domain/cuboid.ts';
import {
  applyMoveSuper, describeStickerSuper, isInnerOrbit, PIECE_BY_ID_SUPER, PIECES_SUPER, SOLVED_SUPER, SPLIT_EDGE_COUNT, stickerFaces, SUPER_FAMILIES,
  SUPER_ORBITS, SUPER_SLOTS, slotInfo, turnedSlots, type SuperOrbit,
} from '../domain/puzzleSuper3x3.ts';
import type {GenericPieceInfo} from '../domain/cuboid.ts';
import type {Move, PuzzleState} from '../domain/index.ts';
import {centerUp, clampProgress, normalOf, type Pose} from './poses.ts';
import {boxArcPath, createCuboidVisualSpec, facing, isBoxOccluded, sweep, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';
import type {OverlayItem} from './analytics.ts';
import type {FlatSlot} from './flat.ts';

/** Radius of the circular cut on the U and D faces, in cubie units. */
export const CIRCLE_RADIUS = 1.0;
const BODY_COLOR = 0x1a1a2e;
const GRID_COLOR = 0x1a1a2e;
const STICKER_INSET = 0.025;
const ARC_STEPS = 24;

type P2 = [number, number];

// ---- exact 2D cut of a cubie square by the circle ----

/** Cubie square [-.5,.5]² (x, z of the piece's home frame) split by the circle of radius `r` centred at (cx, cz). */
export function splitSquare(cx: number, cz: number, r = CIRCLE_RADIUS): {inner: P2[]; outer: P2[]} {
  const corners: P2[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const inside = (p: P2) => (p[0] - cx) ** 2 + (p[1] - cz) ** 2 < r * r - 1e-9;
  type Node = {p: P2; tag: 'in' | 'out' | 'x'};
  const ring: Node[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4]!;
    ring.push({p: a, tag: inside(a) ? 'in' : 'out'});
    const d: P2 = [b[0] - a[0], b[1] - a[1]];
    const f: P2 = [a[0] - cx, a[1] - cz];
    const A = d[0] ** 2 + d[1] ** 2, B = 2 * (f[0] * d[0] + f[1] * d[1]), C = f[0] ** 2 + f[1] ** 2 - r * r;
    const disc = B * B - 4 * A * C;
    if (disc <= 0) return;
    for (const t of [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)])
      if (t > 1e-9 && t < 1 - 1e-9) ring.push({p: [a[0] + t * d[0], a[1] + t * d[1]], tag: 'x'});
  });
  const crossings = ring.flatMap((n, i) => (n.tag === 'x' ? [i] : []));
  if (crossings.length !== 2) throw new Error(`circle cut ${cx},${cz} crosses the cubie ${crossings.length} times`);
  const [x0, x1] = crossings as [number, number];
  const span = (from: number, to: number) => {
    const out: Node[] = [];
    for (let i = from; ; i = (i + 1) % ring.length) { out.push(ring[i]!); if (i === to) break; }
    return out;
  };
  const a = span(x0, x1), b = span(x1, x0);
  const arc = (from: P2, to: P2): P2[] => {
    const a0 = Math.atan2(from[1] - cz, from[0] - cx);
    let delta = Math.atan2(to[1] - cz, to[0] - cx) - a0;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    return Array.from({length: ARC_STEPS - 1}, (_, i) => {
      const angle = a0 + (delta * (i + 1)) / ARC_STEPS;
      return [cx + r * Math.cos(angle), cz + r * Math.sin(angle)] as P2;
    });
  };
  const close = (chain: Node[]): P2[] => [...chain.map(n => n.p), ...arc(chain[chain.length - 1]!.p, chain[0]!.p)];
  const aInner = a.some(n => n.tag === 'in');
  return {inner: close(aInner ? a : b), outer: close(aInner ? b : a)};
}

/** The polygon moved inwards by `d` (mitered); works for either winding. */
export function insetPolygon(pts: readonly P2[], d: number): P2[] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!; area += p[0] * q[1] - q[0] * p[1]; }
  const s = area >= 0 ? 1 : -1;
  const unit = (from: P2, to: P2): P2 => {
    const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  };
  return pts.map((p, i) => {
    const e1 = unit(pts[(i - 1 + n) % n]!, p), e2 = unit(p, pts[(i + 1) % n]!);
    const n1: P2 = [-e1[1] * s, e1[0] * s], n2: P2 = [-e2[1] * s, e2[0] * s];
    const k = Math.max(1 + n1[0] * n2[0] + n1[1] * n2[1], 0.25);
    return [p[0] + ((n1[0] + n2[0]) * d) / k, p[1] + ((n1[1] + n2[1]) * d) / k] as P2;
  });
}

/** An extruded prism of an (x, z) polygon spanning the cubie height (y from -.5 to .5), with outward-facing triangles. */
function prism(polygon: readonly P2[]): THREE.BufferGeometry {
  const shape = new THREE.Shape(polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geometry = new THREE.ExtrudeGeometry(shape, {depth: 1, bevelEnabled: false, curveSegments: 1, steps: 1});
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -0.5, 0);
  return geometry;
}

const polygonArea = (pts: readonly P2[]) => {
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!, q = pts[(i + 1) % pts.length]!;
    const w = p[0] * q[1] - q[0] * p[1];
    area += w; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w;
  }
  return {area: area / 2, centroid: (area === 0 ? [0, 0] : [cx / (3 * area), cy / (3 * area)]) as P2};
};

/** Axes of a sticker plane whose normal is `n`, exactly as `mesh.quaternion.setFromUnitVectors(+Z, n)` places them. */
function planeAxes(n: THREE.Vector3) {
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  return {quaternion, u: new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion), v: new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion)};
}

/** The four corners (as 3D points on the plane) of the full face square of the cubie with outward normal `n`. */
function faceSquare(n: THREE.Vector3): THREE.Vector3[] {
  const {u, v} = planeAxes(n);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => n.clone().multiplyScalar(0.5).addScaledVector(u, a * 0.5).addScaledVector(v, b * 0.5));
}

export function createSuperVisualSpec(): PuzzleVisualSpec {
  // every slot of every orbit (inner edges have 12 slots but 8 pieces) so the shared analytics geometry can anchor any slot
  const slotById = new Map<string, GenericPieceInfo>(
    SUPER_ORBITS.flatMap(orbit => SUPER_SLOTS[orbit].map((_, slot) => [`${orbit}:${slot}`, slotInfo(orbit, slot)] as const)),
  );
  const base = createCuboidVisualSpec({
    pieces: PIECES_SUPER,
    pieceById: slotById,
    colors: CUBOID_STICKER_COLORS,
    halfExtents: [1.5, 1.5, 1.5],
    solvedState: () => SOLVED_SUPER,
    applyMove: applyMoveSuper,
    turnDef: () => undefined,
    viewHalf: 2.75,
  });

  const basis = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));

  const restingPoses = (state: PuzzleState): Map<string, {pose: Pose; orbit: SuperOrbit; slot: number}> => {
    const result = new Map<string, {pose: Pose; orbit: SuperOrbit; slot: number}>();
    for (const orbit of SUPER_ORBITS) {
      const data = state[orbit]!;
      for (let at = 0; at < data.pieces.length; at++) {
        const id = data.pieces[at]!;
        if (id < 0) continue;
        const orientation = data.orientation[at]!;
        const src = slotInfo(orbit, id);
        const dst = slotInfo(orbit, at);
        let a: THREE.Vector3, b: THREE.Vector3, ta: THREE.Vector3, tb: THREE.Vector3;
        if (src.faces.length === 1) {
          a = normalOf(src.faces);
          b = centerUp(src.faces);
          ta = normalOf(dst.faces);
          tb = centerUp(dst.faces).applyAxisAngle(ta, (-Math.PI / 2) * orientation);
        } else {
          a = normalOf(src.faces[0]!);
          b = normalOf(src.faces[1]!);
          const width = dst.faces.length;
          const offset = (width - (orientation % width)) % width;
          ta = normalOf(dst.faces[offset]!);
          tb = normalOf(dst.faces[(offset + 1) % width]!);
        }
        const matrix = basis(ta, tb).multiply(basis(a, b).transpose());
        result.set(`${orbit}:${id}`, {
          pose: {position: new THREE.Vector3(...(dst.coordinates as [number, number, number])), quaternion: new THREE.Quaternion().setFromRotationMatrix(matrix).normalize()},
          orbit,
          slot: at,
        });
      }
    }
    return result;
  };

  const computePoses = (state: PuzzleState, turn?: {readonly move: Move; readonly progress: number}): Map<string, Pose> => {
    const strip = (m: Map<string, {pose: Pose}>) => new Map([...m].map(([id, v]) => [id, v.pose] as const));
    if (!turn) return strip(restingPoses(state));
    const progress = clampProgress(turn.progress);
    if (progress >= 1) return strip(restingPoses(applyMoveSuper(state, turn.move)));
    const spec = SUPER_FAMILIES[turn.move.family];
    if (!spec) throw new RangeError(`unknown family index ${turn.move.family}`);
    const resting = restingPoses(state);
    if (progress > 0) {
      const angle = spec.sign * (turn.move.reversed ? -1 : 1) * turn.move.amount * ((2 * Math.PI) / spec.order) * progress;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...spec.axisVec), angle);
      // only what the turn carries rotates: U/D turn their outer ring, E turns both 0-type circles with the middle slice
      for (const {pose, orbit, slot} of resting.values())
        if (turnedSlots(state, turn.move.family, orbit)[slot]) {
          pose.position.applyQuaternion(q);
          pose.quaternion.premultiply(q);
        }
    }
    return strip(resting);
  };

  // ---- analytics for the inner wedges and petals: anchored on their own (small) stickers, never on the full cubie face ----

  const HALF: [number, number, number] = [1.5, 1.5, 1.5];
  const centroidCache = new Map<string, P2>();
  /** Centroid (cubie-local x, z) of the inner wedge/petal's circle-face sticker, as drawn (inset like the mesh). */
  const innerCentroid = (cx: number, cz: number): P2 => {
    const key = `${cx},${cz}`;
    let c = centroidCache.get(key);
    if (!c) {
      c = polygonArea(insetPolygon(splitSquare(-cx, -cz).inner, STICKER_INSET)).centroid;
      centroidCache.set(key, c);
    }
    return c;
  };

  type Anchor = {point: THREE.Vector3; normal: THREE.Vector3; onSticker: boolean};
  const innerAnchor = (orbit: SuperOrbit, slot: number, camera: THREE.Vector3): Anchor | null => {
    const info = slotInfo(orbit, slot);
    const [cx, cy, cz] = info.coordinates as [number, number, number];
    const center = new THREE.Vector3(cx, cy, cz);
    const circleFace = info.faces[0]!;
    const splitSlot = info.kind === 'corner' || slot < SPLIT_EDGE_COUNT;
    if ((circleFace === 'U' || circleFace === 'D') && splitSlot) {
      const n = normalOf(circleFace);
      const [px, pz] = innerCentroid(cx, cz);
      const point = center.clone().addScaledVector(n, 0.5).add(new THREE.Vector3(px, 0, pz));
      if (facing(n, point, camera) > 1e-6) return {point, normal: n, onSticker: true};
    }
    // the sticker faces away from this camera: stand in on the nearest visible outer face, pulled towards the cube centre
    let best: Anchor | null = null;
    let bestScore = 1e-6;
    for (const face of info.faces) {
      const n = normalOf(face);
      const point = center.clone().addScaledVector(n, 0.5);
      const score = facing(n, point, camera);
      if (score <= bestScore) continue;
      const inward = new THREE.Vector3(-cx, -cy, -cz);
      inward.addScaledVector(n, -inward.dot(n));
      if (inward.lengthSq() > 1e-9) point.addScaledVector(inward.normalize(), 0.2);
      best = {point, normal: n, onSticker: false};
      bestScore = score;
    }
    return best;
  };

  /** Camera-free anchors of an inner slot for the flat view: the wedge/petal sticker on U/D when it has one, else its outer faces. */
  const innerFlatSlot = (orbit: SuperOrbit, slot: number): FlatSlot => {
    const info = slotInfo(orbit, slot);
    const [cx, cy, cz] = info.coordinates as [number, number, number];
    const center = new THREE.Vector3(cx, cy, cz);
    const circleFace = info.faces[0]!;
    const id = `${orbit}:${slot}`;
    if ((circleFace === 'U' || circleFace === 'D') && (info.kind === 'corner' || slot < SPLIT_EDGE_COUNT)) {
      const n = normalOf(circleFace);
      const [px, pz] = innerCentroid(cx, cz);
      return {id, anchors: [{point: center.clone().addScaledVector(n, 0.5).add(new THREE.Vector3(px, 0, pz)), normal: n, offset: 0.11}]};
    }
    return {id, anchors: [...info.faces].map(face => {
      const n = normalOf(face);
      const point = center.clone().addScaledVector(n, 0.5);
      const inward = new THREE.Vector3(-cx, -cy, -cz);
      inward.addScaledVector(n, -inward.dot(n));
      if (inward.lengthSq() > 1e-9) point.addScaledVector(inward.normalize(), 0.2);
      return {point, normal: n, offset: 0.11};
    })};
  };

  const innerCycle = (orbit: SuperOrbit, cycle: readonly number[], focus: ReadonlySet<string>, camera: THREE.Vector3): OverlayItem | null => {
    const anchors = cycle.map(slot => innerAnchor(orbit, slot, camera));
    if (anchors.some(a => a === null)) return null;
    const n = cycle.length;
    const ids = cycle.map(index => `${orbit}:${index}` as never);
    const swap = n === 2;
    let arcs: THREE.Vector3[][];
    if (swap) arcs = [boxArcPath(anchors[0]!, anchors[1]!, HALF)];
    else {
      const OFFSET = 0.11; // proportional to the wedge/petal, much smaller than the 0.27 of a whole cubie face
      const ends = anchors.map((a, i) => {
        const towards = (to: Anchor) => {
          const v = to.point.clone().sub(a!.point);
          v.addScaledVector(a!.normal, -v.dot(a!.normal));
          return v.lengthSq() < 1e-9 ? new THREE.Vector3() : v.normalize();
        };
        return {
          out: {point: a!.point.clone().addScaledVector(towards(anchors[(i + 1) % n]!), OFFSET), normal: a!.normal},
          into: {point: a!.point.clone().addScaledVector(towards(anchors[(i - 1 + n) % n]!), OFFSET), normal: a!.normal},
        };
      });
      arcs = ends.map((e, i) => boxArcPath(e.out, ends[(i + 1) % n]!.into, HALF));
    }
    if (arcs.some(arc => arc.some(point => isBoxOccluded(point, camera, HALF)))) return null;
    return {kind: 'cycle', orbit: orbit as never, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap};
  };

  type Change = {readonly orbit: string; readonly slot: number; readonly id: string; readonly change: string};
  const innerMark = (effect: Change, focus: ReadonlySet<string>, camera: THREE.Vector3): OverlayItem | null => {
    const orbit = effect.orbit as SuperOrbit;
    const anchor = innerAnchor(orbit, effect.slot, camera);
    if (!anchor) return null;
    const n = anchor.normal;
    const focused = focus.has(effect.id);
    const lifted = anchor.point.clone().addScaledVector(n, 0.03);
    if (slotInfo(orbit, effect.slot).kind === 'corner') {
      const e1 = new THREE.Vector3().crossVectors(n, new THREE.Vector3(1, 0, 0)).normalize();
      const e2 = new THREE.Vector3().crossVectors(n, e1);
      const R = 0.17;
      const arc = effect.change === 'twist-cw' ? sweep(lifted, e1, e2, R, 20, -230, 30) : sweep(lifted, e1, e2, R, -20, 230, 30);
      return {kind: 'twist', id: effect.id as never, focused, arcs: [arc], doubleHeaded: false};
    }
    // a petal flips across its sticker, along the circle's tangent
    const radial = new THREE.Vector3(anchor.point.x, 0, anchor.point.z);
    const tangent = new THREE.Vector3().crossVectors(n, radial);
    if (tangent.lengthSq() < 1e-9) tangent.set(1, 0, 0).addScaledVector(n, -n.x);
    tangent.normalize();
    const s1 = lifted.clone().addScaledVector(tangent, -0.14), s2 = lifted.clone().addScaledVector(tangent, 0.14);
    const arc = Array.from({length: 17}, (_, i) => {
      const t = i / 16;
      return new THREE.Vector3().lerpVectors(s1, s2, t).addScaledVector(n, 0.1 * Math.sin(Math.PI * t) + 0.02);
    });
    return {kind: 'flip', id: effect.id as never, focused, arcs: [arc], doubleHeaded: true};
  };

  const computeOverlay: PuzzleVisualSpec['computeOverlay'] = (analysis, focus, camera) => {
    const outer = base.computeOverlay(
      {...analysis, cycles: analysis.cycles.filter(c => !isInnerOrbit(c.orbit)), orientationChanges: analysis.orientationChanges.filter(c => !isInnerOrbit(c.orbit))},
      focus,
      camera,
    );
    const inner: OverlayItem[] = [];
    for (const {orbit, cycle} of analysis.cycles) {
      if (!isInnerOrbit(orbit) || cycle.length < 2) continue;
      const item = innerCycle(orbit as SuperOrbit, cycle, focus, camera);
      if (item) inner.push(item);
    }
    for (const effect of analysis.orientationChanges) {
      if (!isInnerOrbit(effect.orbit)) continue;
      const item = innerMark(effect as Change, focus, camera);
      if (item) inner.push(item);
    }
    return [...outer, ...inner];
  };

  const parseSticker = (id: string) => {
    const meta = describeStickerSuper(id);
    return meta ? {piece: meta.pieceId, face: meta.face} : null;
  };

  const buildPieces: PuzzleVisualSpec['buildPieces'] = (scene, track) => {
    const map = new Map<string, PieceVisual>();
    const box = track(new THREE.BoxGeometry(1, 1, 1));
    const boxEdges = track(new THREE.EdgesGeometry(box));
    const outlineEdges = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)));
    const tickGeo = track(new THREE.PlaneGeometry(0.06, 0.2));
    const squareCache = new Map<string, THREE.BufferGeometry>();

    for (const info of PIECES_SUPER) {
      const group = new THREE.Group();
      const materials: THREE.Material[] = [];
      const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(track(m)); return m; };
      const stickers = new Map<string, THREE.Mesh>();
      const patchScale = new Map<string, number>();
      const inner = isInnerOrbit(info.orbit);
      const split = info.kind === 'corner' || (info.kind === 'edge' && (info.orbit === 'INNER_EDGES' || info.index < SPLIT_EDGE_COUNT));
      const primary = info.faces[0]!;

      // the piece's own cut of the cubie: outer = cubie minus cylinder, inner = cubie inside the cylinder, else the plain cubie
      let primaryPolygon: P2[] | null = null;
      let bodyGeometry: THREE.BufferGeometry;
      if (split) {
        const cut = splitSquare(-info.coordinates[0], -info.coordinates[2]);
        primaryPolygon = inner ? cut.inner : cut.outer;
        bodyGeometry = track(prism(primaryPolygon));
      } else bodyGeometry = box;

      const body = new THREE.Mesh(bodyGeometry, material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})));
      body.userData.id = info.id;
      group.add(body, new THREE.LineSegments(split ? track(new THREE.EdgesGeometry(bodyGeometry, 25)) : boxEdges, material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));

      for (const face of stickerFaces(info)) {
        const n = normalOf(face);
        const {quaternion, u, v} = planeAxes(n);
        const points3 =
          split && face === primary
            ? primaryPolygon!.map(([x, z]) => new THREE.Vector3(x, n.y * 0.5, z))
            : faceSquare(n);
        const flat = insetPolygon(points3.map(p => [p.dot(u), p.dot(v)] as P2), STICKER_INSET);
        const {centroid} = polygonArea(flat);
        const key = `${face}:${flat.map(p => `${(p[0] - centroid[0]).toFixed(4)},${(p[1] - centroid[1]).toFixed(4)}`).join(';')}`;
        let geometry = squareCache.get(key);
        if (!geometry) {
          geometry = track(new THREE.ShapeGeometry(new THREE.Shape(flat.map(p => new THREE.Vector2(p[0] - centroid[0], p[1] - centroid[1])))));
          squareCache.set(key, geometry);
        }
        const plane = new THREE.Mesh(geometry, material(new THREE.MeshBasicMaterial({color: CUBOID_STICKER_COLORS[face] ?? 0xcccccc, side: THREE.FrontSide})));
        plane.position.copy(n).multiplyScalar(0.502).addScaledVector(u, centroid[0]).addScaledVector(v, centroid[1]);
        plane.quaternion.copy(quaternion);
        // small arc-bounded stickers get a smaller paper label and selection frame
        const size = Math.sqrt(Math.abs(polygonArea(flat).area));
        const scale = Math.min(1, Math.max(0.35, size / 0.95));
        patchScale.set(face, scale);
        plane.userData.outlineScale = scale;
        group.add(plane);
        stickers.set(face, plane);
        if (info.kind === 'center') {
          const up = centerUp(face);
          const right = new THREE.Vector3().crossVectors(up, n);
          const color = new THREE.Color(CUBOID_STICKER_COLORS[face] ?? 0xcccccc).lerp(new THREE.Color(BODY_COLOR), 0.38);
          const tick = new THREE.Mesh(tickGeo, material(new THREE.MeshBasicMaterial({color, side: THREE.FrontSide})));
          tick.position.copy(n).multiplyScalar(0.504).addScaledVector(up, 0.3);
          tick.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n));
          tick.userData.tick = face;
          group.add(tick);
        }
      }
      const outline = new THREE.LineSegments(outlineEdges, track(new THREE.LineBasicMaterial({color: 0xffffff})));
      outline.visible = false;
      group.add(outline);
      scene.add(group);
      map.set(info.id, {id: info.id, group, body, outline, materials, stickers, stickerNormal: normalOf, patches: [], patchScale});
    }

    const solvedOutline = new THREE.LineSegments(outlineEdges, track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
    solvedOutline.visible = false;
    scene.add(solvedOutline);
    const ring = track(new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x! * 0.47, y! * 0.47, 0))));
    const stickerOutline = new THREE.LineLoop(ring, track(new THREE.LineBasicMaterial({color: 0xffffff, depthTest: false})));
    stickerOutline.renderOrder = 5;
    stickerOutline.visible = false;
    scene.add(stickerOutline);
    return {pieces: map, solvedOutline, stickerOutline};
  };

  return {
    ...base,
    parseSticker,
    solvedOutlinePosition: pieceId => {
      const info = PIECE_BY_ID_SUPER.get(pieceId);
      return info ? new THREE.Vector3(...(info.coordinates as [number, number, number])) : null;
    },
    buildPieces,
    computePoses,
    computeOverlay,
    flatSlot: (analysis, orbit, slot) => (isInnerOrbit(orbit) ? innerFlatSlot(orbit as SuperOrbit, slot) : base.flatSlot!(analysis, orbit, slot)),
  };
}
