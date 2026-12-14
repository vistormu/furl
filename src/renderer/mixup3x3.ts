// Visual spec of the Mixup 3×3×3: authentic proportions, and true shape-shifting. Every piece is modelled once, in the frame of its
// home slot, and posed by a rigid rotation about the cube centre; so a centre turned into an edge slot lies as a 45° bevel and an
// edge turned into a centre slot stands up as a protruding ridge, with no special cases.
//
// Proportions: half-extent H = 1.5, middle half-width c = H(√2 − 1), outer thickness H − c. The numbers make the bevel plane of a
// centre in an edge slot pass exactly through the inner corners (c, H) and (H, c) of that slot's box, and the ridge of an edge in
// a centre slot rise exactly c above the face.
import * as THREE from 'three';
import {CUBOID_STICKER_COLORS, type GenericPieceInfo} from '../domain/cuboid.ts';
import type {Move, PuzzleAnalysis, PuzzleState} from '../domain/index.ts';
import {
  applyMoveMixup, CENTER_COUNT, describeStickerMixup, MIDDLE_FRAMES, MIXUP_FAMILIES, MIXUP_ORBITS, MIXUP_SLOTS, mixupSlotInfo, PIECE_BY_ID_MIXUP,
  PIECES_MIXUP, ridgeDirection, SOLVED_MIXUP, turnedSlots, type MixupOrbit,
} from '../domain/puzzleMixup3x3.ts';
import type {OverlayItem} from './analytics.ts';
import type {FlatSlot} from './flat.ts';
import {clampProgress, normalOf, type Pose} from './poses.ts';
import {boxArcPath, facing, sweep, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';

/** Half-extent of the cube. */
export const MIXUP_H = 1.5;
/** Half-width of the middle layer: the middle pieces span [-c, c] along their ridge. */
export const MIXUP_C = MIXUP_H * (Math.SQRT2 - 1);
/** Thickness of the outer layer. */
export const MIXUP_OUTER = MIXUP_H - MIXUP_C;
/** How deep a centre's body reaches below its sticker. */
export const CENTER_DEPTH = 0.55;
const BODY_COLOR = 0x1a1a2e;
const GRID_COLOR = 0x1a1a2e;
const STICKER_INSET = 0.03;
const STICKER_LIFT = 0.002;

const HALF: [number, number, number] = [MIXUP_H, MIXUP_H, MIXUP_H];
const v3 = (a: readonly [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2]);
const abs3 = (v: THREE.Vector3) => new THREE.Vector3(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
const basis = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));

/** The tangent of a centre slot (the marker "up"), reused for every sticker on a centre. */
const centerTangent = (face: string): THREE.Vector3 => v3(MIDDLE_FRAMES[MIXUP_SLOTS.MIDDLES.indexOf(face)]!.tangent);

export type StickerShape = {
  readonly face: string;
  /** centre of the sticker in the piece's home frame */
  readonly position: THREE.Vector3;
  readonly normal: THREE.Vector3;
  /** in-plane axes, `u × v = normal`, and the sticker's size along them */
  readonly u: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly width: number;
  readonly height: number;
};
export type PieceShape = {
  /** the box that is the piece's body, in its home frame (centre and full size along X, Y, Z) */
  readonly center: THREE.Vector3;
  readonly size: THREE.Vector3;
  readonly stickers: readonly StickerShape[];
};

/** Exact shape of a piece in the frame of its home slot. */
export function mixupPieceShape(info: GenericPieceInfo): PieceShape {
  const ins = 2 * STICKER_INSET;
  if (info.orbit === 'CORNERS') {
    const center = v3(info.coordinates).multiplyScalar((MIXUP_H + MIXUP_C) / 2);
    return {
      center, size: new THREE.Vector3(MIXUP_OUTER, MIXUP_OUTER, MIXUP_OUTER),
      stickers: [...info.faces].map(face => {
        const normal = normalOf(face);
        const u = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(0, 0, -normal.y) : new THREE.Vector3(0, 1, 0);
        return {
          face, normal, u, v: new THREE.Vector3().crossVectors(normal, u), width: MIXUP_OUTER - ins, height: MIXUP_OUTER - ins,
          position: center.clone().addScaledVector(normal, MIXUP_OUTER / 2 + STICKER_LIFT),
        };
      }),
    };
  }
  if (info.index < CENTER_COUNT) {
    const normal = normalOf(info.faces);
    const size = new THREE.Vector3(1, 1, 1).multiplyScalar(2 * MIXUP_C).add(abs3(normal).multiplyScalar(CENTER_DEPTH - 2 * MIXUP_C));
    const u = centerTangent(info.faces);
    return {
      center: normal.clone().multiplyScalar(MIXUP_H - CENTER_DEPTH / 2), size,
      stickers: [{
        face: info.faces, normal, u, v: new THREE.Vector3().crossVectors(normal, u), width: 2 * MIXUP_C - ins, height: 2 * MIXUP_C - ins,
        position: normal.clone().multiplyScalar(MIXUP_H + STICKER_LIFT),
      }],
    };
  }
  // an edge: a box spanning [-c, c] along its ridge and [c, H] along each of its two faces
  const n1 = normalOf(info.faces[0]!), n2 = normalOf(info.faces[1]!);
  const ridge = abs3(new THREE.Vector3().crossVectors(n1, n2));
  const mid = (MIXUP_C + MIXUP_H) / 2;
  const size = ridge.clone().multiplyScalar(2 * MIXUP_C).add(abs3(n1).add(abs3(n2)).multiplyScalar(MIXUP_OUTER));
  const stickers = [[info.faces[0]!, n1, n2], [info.faces[1]!, n2, n1]].map(([face, normal, other]) => {
    const n = normal as THREE.Vector3;
    return {
      face: face as string, normal: n, u: ridge.clone(), v: new THREE.Vector3().crossVectors(n, ridge), width: 2 * MIXUP_C - ins, height: MIXUP_OUTER - ins,
      position: n.clone().multiplyScalar(MIXUP_H + STICKER_LIFT).addScaledVector(other as THREE.Vector3, mid),
    } satisfies StickerShape;
  });
  return {center: n1.clone().add(n2).multiplyScalar(mid), size, stickers};
}

/** A 45° middle-slice turn swings the slice's corners to H·√2 along the two axes across its own, and m, e and s together reach it along all three. */
const MIXUP_REACH = MIXUP_H * Math.SQRT2;

export function createMixupVisualSpec(): PuzzleVisualSpec {
  const info = (orbit: MixupOrbit, slot: number) => mixupSlotInfo(orbit, slot);
  const origin = () => new THREE.Vector3();

  // ---- poses: exact rotations about the cube centre ----

  /** The rotation that carries a piece from its home frame to the frame it has in slot `at` with `orientation`. */
  const restingQuaternion = (orbit: MixupOrbit, id: number, at: number, orientation: number): THREE.Quaternion => {
    let a: THREE.Vector3, b: THREE.Vector3, ta: THREE.Vector3, tb: THREE.Vector3;
    if (orbit === 'MIDDLES') {
      const home = MIDDLE_FRAMES[id]!, dst = MIDDLE_FRAMES[at]!;
      a = v3(home.normal); b = v3(home.tangent);
      ta = v3(dst.normal); tb = v3(ridgeDirection(at, orientation));
    } else {
      const src = info(orbit, id), dst = info(orbit, at);
      a = normalOf(src.faces[0]!); b = normalOf(src.faces[1]!);
      const offset = (3 - (orientation % 3)) % 3;
      ta = normalOf(dst.faces[offset]!); tb = normalOf(dst.faces[(offset + 1) % 3]!);
    }
    return new THREE.Quaternion().setFromRotationMatrix(basis(ta, tb).multiply(basis(a, b).transpose())).normalize();
  };

  const restingPoses = (state: PuzzleState): Map<string, {pose: Pose; orbit: MixupOrbit; slot: number}> => {
    const result = new Map<string, {pose: Pose; orbit: MixupOrbit; slot: number}>();
    for (const orbit of MIXUP_ORBITS) {
      const data = state[orbit]!;
      for (let at = 0; at < data.pieces.length; at++) {
        const id = data.pieces[at]!;
        result.set(`${orbit}:${id}`, {pose: {position: origin(), quaternion: restingQuaternion(orbit, id, at, data.orientation[at]!)}, orbit, slot: at});
      }
    }
    return result;
  };

  const computePoses = (state: PuzzleState, turn?: {readonly move: Move; readonly progress: number}): Map<string, Pose> => {
    const strip = (m: Map<string, {pose: Pose}>) => new Map([...m].map(([id, v]) => [id, v.pose] as const));
    if (!turn) return strip(restingPoses(state));
    const progress = clampProgress(turn.progress);
    if (progress >= 1) return strip(restingPoses(applyMoveMixup(state, turn.move)));
    const spec = MIXUP_FAMILIES[turn.move.family];
    if (!spec) throw new RangeError(`unknown family index ${turn.move.family}`);
    const resting = restingPoses(state);
    if (progress > 0) {
      const angle = spec.sign * (turn.move.reversed ? -1 : 1) * turn.move.amount * ((2 * Math.PI) / spec.order) * progress;
      const q = new THREE.Quaternion().setFromAxisAngle(v3(spec.axisVec), angle);
      for (const {pose, orbit, slot} of resting.values())
        if (turnedSlots(turn.move.family, orbit)[slot]) pose.quaternion.premultiply(q);
    }
    return strip(resting);
  };

  // ---- the current shape of the puzzle, read from the analysis: where every piece body really is ----

  type Occupant = {readonly index: number; readonly orientation: number};
  type Body = {readonly center: THREE.Vector3; readonly half: THREE.Vector3; readonly inverse: THREE.Quaternion};
  type Shape = {readonly occupant: (orbit: MixupOrbit, slot: number) => Occupant; readonly bodies: readonly Body[]};

  /** Unmoved, unreoriented pieces are absent from the analysis and sit in their home slot. */
  const shapeOf = (analysis: PuzzleAnalysis): Shape => {
    const table = new Map<string, Occupant>();
    for (const e of analysis.affected) table.set(`${e.orbit}:${e.slot}`, {index: e.index, orientation: e.orientation});
    const occupant = (orbit: MixupOrbit, slot: number): Occupant => table.get(`${orbit}:${slot}`) ?? {index: slot, orientation: 0};
    const bodies: Body[] = [];
    for (const orbit of MIXUP_ORBITS) {
      const count = orbit === 'CORNERS' ? 8 : 18;
      for (let slot = 0; slot < count; slot++) {
        const {index, orientation} = occupant(orbit, slot);
        const shape = mixupPieceShape(info(orbit, index));
        const q = restingQuaternion(orbit, index, slot, orientation);
        bodies.push({center: shape.center.clone().applyQuaternion(q), half: shape.size.clone().multiplyScalar(0.5), inverse: q.clone().invert()});
      }
    }
    return {occupant, bodies};
  };
  const insideBody = (p: THREE.Vector3, body: Body, margin: number): boolean => {
    const l = p.clone().sub(body.center).applyQuaternion(body.inverse);
    return Math.abs(l.x) < body.half.x + margin && Math.abs(l.y) < body.half.y + margin && Math.abs(l.z) < body.half.z + margin;
  };
  const insideAny = (p: THREE.Vector3, shape: Shape, margin: number) => shape.bodies.some(b => insideBody(p, b, margin));
  /** Does the straight sight line from the camera to `p` pass through a piece body before reaching `p`? */
  const hidden = (p: THREE.Vector3, camera: THREE.Vector3, shape: Shape): boolean => {
    const steps = 48;
    const q = new THREE.Vector3();
    for (let i = 1; i < steps; i++) if (insideAny(q.lerpVectors(camera, p, i / steps), shape, -0.02)) return true;
    return false;
  };
  const CLEARANCE = 0.06;
  /** Push a point radially outward until it is clear of every body. */
  const lifted = (p: THREE.Vector3, shape: Shape): THREE.Vector3 => {
    const q = p.clone();
    for (let i = 0; i < 80 && insideAny(q, shape, CLEARANCE); i++) q.multiplyScalar(1.03);
    return q;
  };

  // ---- analytics anchors ----

  type Anchor = {
    /** a point on (or just above) the surface where this slot's arrows attach, and its outward normal */
    readonly point: THREE.Vector3;
    readonly normal: THREE.Vector3;
    /** in-plane cardinals: arrows leave and arrive at a distance from the point along these */
    readonly axes: readonly [THREE.Vector3, THREE.Vector3];
    readonly offset: number;
  };
  const CORNER_OFFSET = 0.22;
  const MIDDLE_OFFSET = 0.42;
  const ANCHOR_LIFT = 0.04;

  /** The slot's anchor most facing the camera, or null when none of the slot can be seen. */
  const slotAnchor = (orbit: MixupOrbit, slot: number, camera: THREE.Vector3, shape: Shape): Anchor | null => {
    const slotInfo = info(orbit, slot);
    if (orbit === 'CORNERS') {
      const shape = mixupPieceShape(slotInfo);
      let best: Anchor | null = null, bestScore = 1e-6;
      for (const s of shape.stickers) {
        const point = s.position.clone().addScaledVector(s.normal, -STICKER_LIFT);
        const score = facing(s.normal, point, camera);
        if (score > bestScore) { best = {point, normal: s.normal, axes: [s.u, s.v], offset: CORNER_OFFSET}; bestScore = score; }
      }
      return best;
    }
    const frame = MIDDLE_FRAMES[slot]!;
    const normal = v3(frame.normal);
    if (slot < CENTER_COUNT) {
      // an edge standing in a centre slot is a ridge: the anchor rides on its crest, not on the (empty) face level
      const ridge = shape.occupant('MIDDLES', slot).index >= CENTER_COUNT;
      const point = normal.clone().multiplyScalar(MIXUP_H + (ridge ? MIXUP_C : 0) + ANCHOR_LIFT);
      return facing(normal, point, camera) > 1e-6 ? {point, normal, axes: [v3(frame.tangent), v3(frame.bitangent)], offset: MIDDLE_OFFSET} : null;
    }
    // an edge slot is anchored on its crease, the line where the two faces meet: it lies on an edge and above a centre's bevel
    // a centre lying in an edge slot is a bevel at radius H: the anchor sits just above it
    const bevel = shape.occupant('MIDDLES', slot).index < CENTER_COUNT;
    const crease = normal.clone().multiplyScalar(bevel ? MIXUP_H + ANCHOR_LIFT : MIXUP_H * Math.SQRT2);
    const seen = [...slotInfo.faces].some(f => facing(normalOf(f), crease, camera) > 1e-6) || facing(normal, crease, camera) > 1e-6;
    return seen ? {point: crease, normal, axes: [v3(frame.tangent), v3(frame.bitangent)], offset: MIDDLE_OFFSET} : null;
  };

  /** Camera-free anchors of a slot for the flat view: every corner sticker, a centre slot's face (or ridge crest), an edge slot's crease on both faces. */
  const flatSlot = (orbit: MixupOrbit, slot: number, shape: Shape): FlatSlot => {
    const id = `${orbit}:${slot}`;
    if (orbit === 'CORNERS')
      return {id, anchors: mixupPieceShape(info(orbit, slot)).stickers.map(s => ({point: s.position.clone().addScaledVector(s.normal, -STICKER_LIFT), normal: s.normal, offset: CORNER_OFFSET}))};
    const frame = MIDDLE_FRAMES[slot]!;
    const normal = v3(frame.normal);
    if (slot < CENTER_COUNT) {
      const ridge = shape.occupant('MIDDLES', slot).index >= CENTER_COUNT;
      return {id, anchors: [{point: normal.clone().multiplyScalar(MIXUP_H + (ridge ? MIXUP_C : 0) + ANCHOR_LIFT), normal, offset: MIDDLE_OFFSET}]};
    }
    const bevel = shape.occupant('MIDDLES', slot).index < CENTER_COUNT;
    const crease = normal.clone().multiplyScalar(bevel ? MIXUP_H + ANCHOR_LIFT : MIXUP_H * Math.SQRT2);
    return {id, anchors: [...info(orbit, slot).faces].map(face => ({point: crease, normal: normalOf(face), offset: MIDDLE_OFFSET}))};
  };

  const cycleItem = (orbit: MixupOrbit, cycle: readonly number[], focus: ReadonlySet<string>, camera: THREE.Vector3, shape: Shape): OverlayItem | null => {
    const centers = cycle.map(slot => slotAnchor(orbit, slot, camera, shape));
    if (centers.some(c => c === null)) return null;
    const n = cycle.length;
    const ids = cycle.map(index => `${orbit}:${index}` as never);
    const swap = n === 2;
    let arcs: THREE.Vector3[][];
    if (swap) arcs = [boxArcPath(centers[0]!, centers[1]!, HALF)];
    else {
      const anchors = cycle.map((_, i) => {
        const center = centers[i]!;
        const [a, b] = center.axes;
        const cardinals = [a, b, a.clone().negate(), b.clone().negate()];
        const pick = (target: Anchor, not?: THREE.Vector3) => {
          const v = target.point.clone().sub(center.point);
          v.addScaledVector(center.normal, -v.dot(center.normal));
          if (v.lengthSq() < 1e-9) v.copy(a);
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
        const at = (dir: THREE.Vector3) => ({point: center.point.clone().addScaledVector(dir, center.offset), normal: center.normal});
        return {out: at(outDir), into: at(inDir)};
      });
      arcs = anchors.map((anchor, i) => boxArcPath(anchor.out, anchors[(i + 1) % n]!.into, HALF));
    }
    // clear the current envelope (ridges stand above the faces), then drop the arrow when any sample is behind a piece
    arcs = arcs.map(arc => arc.map(point => lifted(point, shape)));
    if (arcs.some(arc => arc.some(point => hidden(point, camera, shape)))) return null;
    return {kind: 'cycle', orbit: orbit as never, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap};
  };

  type Change = {readonly orbit: string; readonly index: number; readonly slot: number; readonly id: string; readonly orientation: number; readonly change: string};
  const markItem = (effect: Change, focus: ReadonlySet<string>, camera: THREE.Vector3): OverlayItem | null => {
    const orbit = effect.orbit as MixupOrbit;
    const focused = focus.has(effect.id);
    if (orbit === 'CORNERS') {
      const dir = v3(info('CORNERS', effect.slot).coordinates).normalize();
      const vertex = v3(info('CORNERS', effect.slot).coordinates).multiplyScalar(MIXUP_H).addScaledVector(dir, 0.12);
      if (facing(dir, vertex, camera) <= 1e-6) return null;
      const e1 = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
      const e2 = new THREE.Vector3().crossVectors(dir, e1);
      const R = 0.4;
      const arc = effect.change === 'twist-cw' ? sweep(vertex, e1, e2, R, 20, -230, 30) : sweep(vertex, e1, e2, R, -20, 230, 30);
      return {kind: 'twist', id: effect.id as never, focused, arcs: [arc], doubleHeaded: false};
    }
    const frame = MIDDLE_FRAMES[effect.slot]!;
    const n = v3(frame.normal);
    const edgeInEdge = effect.index >= CENTER_COUNT && effect.slot >= CENTER_COUNT;
    if (edgeInEdge && effect.orientation === 2) {
      // a flipped edge: an arrow over its crease from one sticker to the other
      const faces = [...info('MIDDLES', effect.slot).faces].map(normalOf);
      const mid = (MIXUP_C + MIXUP_H) / 2;
      const s1 = faces[0]!.clone().multiplyScalar(MIXUP_H).addScaledVector(faces[1]!, mid);
      const s2 = faces[1]!.clone().multiplyScalar(MIXUP_H).addScaledVector(faces[0]!, mid);
      if (facing(n, s1.clone().add(s2).multiplyScalar(0.5), camera) <= 1e-6) return null;
      const arc = Array.from({length: 17}, (_, i) => {
        const t = i / 16;
        return new THREE.Vector3().lerpVectors(s1, s2, t).addScaledVector(n, 0.3 * Math.sin(Math.PI * t) + 0.04);
      });
      return {kind: 'flip', id: effect.id as never, focused, arcs: [arc], doubleHeaded: true};
    }
    // every other middle mark turns about the slot's normal, on the sticker of a centre, the bevel of a centre in an edge slot or the crest of a ridge
    const height = MIXUP_H + (effect.index >= CENTER_COUNT && effect.slot < CENTER_COUNT ? MIXUP_C : 0) + 0.01;
    const c = n.clone().multiplyScalar(height);
    if (facing(n, c, camera) <= 1e-6) return null;
    const u = v3(frame.tangent);
    const t = new THREE.Vector3().crossVectors(u, n); // clockwise seen from outside
    const arcs =
      effect.orientation === 2
        ? [sweep(c, u, t, 0.3, 8, 90), sweep(c, u, t, 0.3, 188, 270)]
        : effect.orientation === 1
          ? [sweep(c, u, t, 0.3, 6, 90)]
          : [sweep(c, u, t, 0.3, -6, -90)];
    return {kind: 'rotation', id: effect.id as never, focused, arcs, doubleHeaded: false};
  };

  const computeOverlay: PuzzleVisualSpec['computeOverlay'] = (analysis, focus, camera) => {
    const items: OverlayItem[] = [];
    const shape = shapeOf(analysis);
    for (const {orbit, cycle} of analysis.cycles) {
      if (cycle.length < 2) continue;
      const item = cycleItem(orbit as MixupOrbit, cycle, focus, camera, shape);
      if (item) items.push(item);
    }
    for (const effect of analysis.orientationChanges) {
      const item = markItem(effect as Change, focus, camera);
      if (item) items.push(item);
    }
    return items;
  };

  const parseSticker = (id: string) => {
    const meta = describeStickerMixup(id);
    return meta ? {piece: meta.pieceId, face: meta.face} : null;
  };

  // ---- meshes ----

  const buildPieces: PuzzleVisualSpec['buildPieces'] = (scene, track) => {
    const map = new Map<string, PieceVisual>();
    const tickGeo = track(new THREE.PlaneGeometry(0.07, 0.24));
    const outlineOf = (shape: PieceShape) => {
      const geometry = new THREE.BoxGeometry(shape.size.x + 0.07, shape.size.y + 0.07, shape.size.z + 0.07);
      geometry.translate(shape.center.x, shape.center.y, shape.center.z);
      const edges = new THREE.EdgesGeometry(geometry);
      geometry.dispose();
      return track(edges);
    };

    for (const piece of PIECES_MIXUP) {
      const shape = mixupPieceShape(piece);
      const group = new THREE.Group();
      const materials: THREE.Material[] = [];
      const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(track(m)); return m; };
      const stickers = new Map<string, THREE.Mesh>();

      const bodyGeometry = track(new THREE.BoxGeometry(shape.size.x, shape.size.y, shape.size.z));
      bodyGeometry.translate(shape.center.x, shape.center.y, shape.center.z);
      const body = new THREE.Mesh(bodyGeometry, material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})));
      body.userData.id = piece.id;
      group.add(body, new THREE.LineSegments(track(new THREE.EdgesGeometry(bodyGeometry)), material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));

      for (const s of shape.stickers) {
        const geometry = track(new THREE.PlaneGeometry(s.width, s.height));
        const plane = new THREE.Mesh(geometry, material(new THREE.MeshBasicMaterial({color: CUBOID_STICKER_COLORS[s.face] ?? 0xcccccc, side: THREE.FrontSide})));
        plane.position.copy(s.position);
        plane.quaternion.setFromRotationMatrix(basis(s.u, s.v));
        plane.userData.outlineScale = Math.min(s.width, s.height) / 0.94;
        group.add(plane);
        stickers.set(s.face, plane);
        if (piece.index < CENTER_COUNT && piece.orbit === 'MIDDLES') {
          // the centre's orientation marker: a short tick toward the slot "up", as on the 3×3×3
          const up = s.u;
          const right = new THREE.Vector3().crossVectors(up, s.normal);
          const color = new THREE.Color(CUBOID_STICKER_COLORS[s.face] ?? 0xcccccc).lerp(new THREE.Color(BODY_COLOR), 0.38);
          const tick = new THREE.Mesh(tickGeo, material(new THREE.MeshBasicMaterial({color, side: THREE.FrontSide})));
          tick.position.copy(s.position).addScaledVector(s.normal, 0.002).addScaledVector(up, 0.34);
          tick.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, s.normal));
          tick.userData.tick = s.face;
          group.add(tick);
        }
      }
      const outline = new THREE.LineSegments(outlineOf(shape), track(new THREE.LineBasicMaterial({color: 0xffffff})));
      outline.visible = false;
      group.add(outline);
      scene.add(group);
      map.set(piece.id, {id: piece.id, group, body, outline, materials, stickers, stickerNormal: normalOf, patches: []});
    }

    const unit = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)));
    const solvedOutline = new THREE.LineSegments(unit, track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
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
    defaultStickerColors: CUBOID_STICKER_COLORS,
    solvedState: () => SOLVED_MIXUP,
    applyMove: applyMoveMixup,
    viewHalf: 2.75,
    maxHalf: [MIXUP_REACH, MIXUP_REACH, MIXUP_REACH],
    parseSticker,
    // where the piece's own home slot sits: the middle of its box
    solvedOutlinePosition: pieceId => {
      const piece = PIECE_BY_ID_MIXUP.get(pieceId);
      return piece ? mixupPieceShape(piece).center : null;
    },
    buildPieces,
    computePoses,
    focusSet(analysis, pieceId) {
      if (!pieceId) return new Set();
      const set = new Set<string>([pieceId]);
      const piece = PIECE_BY_ID_MIXUP.get(pieceId);
      if (analysis && piece)
        for (const {orbit, cycle} of analysis.cycles)
          if (orbit === piece.orbit && cycle.includes(piece.index)) for (const index of cycle) set.add(`${orbit}:${index}`);
      return set;
    },
    computeOverlay,
    flatSlot: (analysis, orbit, slot) => flatSlot(orbit as MixupOrbit, slot, shapeOf(analysis)),
  };
}
