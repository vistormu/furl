import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import {
  analyzeEffect, applyMove, applyMoves, compileComposerText, CUBE_3X3_FAMILIES, ORBITS, PIECES_3X3, SOLVED_3X3, type CubeState3x3, type Move, type PieceId,
} from '../../src/domain/index.ts';
import {
  activeFocusId, ALL_STICKERS, arcPath, CANONICAL_DIRECTIONS, canonicalUp, COLOR_DIM, COLOR_FOCUS, cycleAnchors, isOccluded, computeOverlay, nearestCanonicalPose, stepPose, overlayVisible, computePiecePoses, fadeOpacity, FADE_OPACITY,
  focusSet, isCycleVisible, nearestCanonical, parseSticker, slotAnchor, stepCanonical, stickerId, type CameraStep, type Pose,
} from '../../src/renderer/index.ts';
import {slotLabel, slotPosition} from '../../src/renderer/poses.ts';
import {itemsToSvg} from '../../src/renderer/overlay.ts';
import {BOX_2X3X4, CUBOID_2X2X2, POCKET_CUBE, resolveStickerColor} from '../../src/domain/index.ts';
import {createBandaged3x3VisualSpec, createBoxVisualSpec, createCuboidPuzzleVisualSpec, createMixupVisualSpec, createSuperVisualSpec} from '../../src/renderer/index.ts';
import {paintStickerColors} from '../../src/renderer/sticker-colors.ts';

test('scene sticker colors update home faces and center ticks and restore each puzzle palette', () => {
  for (const spec of [createCuboidPuzzleVisualSpec(CUBOID_2X2X2), createBoxVisualSpec(BOX_2X3X4),
    createSuperVisualSpec(), createMixupVisualSpec(), createBandaged3x3VisualSpec(POCKET_CUBE)]) {
    const disposables: {dispose(): void}[] = [];
    const {pieces} = spec.buildPieces(new THREE.Scene(), item => { disposables.push(item); return item; });
    const body = 0x1a1a2e;
    try {
      paintStickerColors(pieces.values(), spec.defaultStickerColors, body, {F: '#e5489b'});
      const readColors = (face: string) => [...pieces.values()].flatMap(piece => {
        const sticker = piece.stickers.get(face);
        return sticker ? [(sticker.material as THREE.MeshBasicMaterial).color.getHex()] : [];
      });
      expect(new Set(readColors('F'))).toEqual(new Set([0xe5489b]));
      expect(new Set(readColors('U'))).toEqual(new Set([spec.defaultStickerColors.U!]));
      for (const piece of pieces.values()) {
        for (const child of piece.group.children) {
          if (child.userData.tick !== 'F') continue;
          const tick = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
          expect(tick.material.color.getHex()).toBe(new THREE.Color(0xe5489b).lerp(new THREE.Color(body), 0.38).getHex());
        }
      }
      paintStickerColors(pieces.values(), spec.defaultStickerColors, body);
      expect(new Set(readColors('F'))).toEqual(new Set([spec.defaultStickerColors.F!]));
    } finally {
      disposables.forEach(item => item.dispose());
    }
  }
  expect(resolveStickerColor('F', '#2457d6', {F: '#e5489b'})).toBe('#e5489b');
  expect(resolveStickerColor('F', '#2457d6', {U: '#e5489b'})).toBe('#2457d6');
});

const moves = (text: string): Move[] => {
  const result = compileComposerText(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.moves;
};
const run = (text: string, from: CubeState3x3 = SOLVED_3X3) => applyMoves(from, moves(text));
const move = (family: string, amount = 1, reversed = false): Move => ({family: CUBE_3X3_FAMILIES.indexOf(family as never), amount, reversed});
const SCRAMBLE = run("R U2 F' L D B2 R' U F2 L' D' M E S' x y' z");

const near = (a: Pose, b: Pose, eps = 1e-5) => {
  expect(a.position.distanceTo(b.position)).toBeLessThan(eps);
  expect(Math.abs(a.quaternion.dot(b.quaternion))).toBeGreaterThan(1 - eps);
};
const expectSame = (a: Map<PieceId, Pose>, b: Map<PieceId, Pose>) => {
  expect(a.size).toBe(26);
  for (const [id, pose] of a) near(pose, b.get(id)!);
};

describe('piece poses', () => {
  test('26 stable pieces: 8 corners, 12 edges, 6 centers, sitting in the slots of the authoritative state', () => {
    expect(PIECES_3X3).toHaveLength(26);
    for (const state of [SOLVED_3X3, SCRAMBLE]) {
      const poses = computePiecePoses(state);
      expect(poses.size).toBe(26);
      for (const orbit of ORBITS)
        state[orbit].pieces.forEach((piece, slot) => expect(poses.get(`${orbit}:${piece}` as PieceId)!.position.toArray()).toEqual(slotPosition(orbit, slot).toArray()));
    }
  });

  test('all 108 transitions (18 families × amounts 1..3 × both directions): the rigid path lands exactly on the Bend endpoint', () => {
    let count = 0;
    for (const start of [SOLVED_3X3, SCRAMBLE])
      for (const family of CUBE_3X3_FAMILIES)
        for (const amount of [1, 2, 3])
          for (const reversed of [false, true]) {
            const m = move(family, amount, reversed);
            const endpoint = computePiecePoses(start, {move: m, progress: 1});
            expectSame(endpoint, computePiecePoses(applyMove(start, m)));
            expectSame(computePiecePoses(start, {move: m, progress: 1 - 1e-9}), endpoint);
            expect(computePiecePoses(start, {move: m, progress: 0})).toBeDefined();
            expectSame(computePiecePoses(start, {move: m, progress: 0}), computePiecePoses(start));
            count++;
          }
    expect(count).toBe(216);
  });

  test('progress is clamped to [0, 1] and 1 is the exact Bend endpoint', () => {
    const m = move('R');
    expectSame(computePiecePoses(SOLVED_3X3, {move: m, progress: -3}), computePiecePoses(SOLVED_3X3));
    expectSame(computePiecePoses(SOLVED_3X3, {move: m, progress: Number.NaN}), computePiecePoses(SOLVED_3X3));
    expectSame(computePiecePoses(SOLVED_3X3, {move: m, progress: 7}), computePiecePoses(applyMove(SOLVED_3X3, m)));
    const end = computePiecePoses(SOLVED_3X3, {move: m, progress: 1});
    for (const pose of end.values()) for (const v of pose.position.toArray()) expect(Number.isInteger(v)).toBe(true);
  });

  test('R at the midpoint is an exact circular 45° turn of the right layer', () => {
    const mid = computePiecePoses(SOLVED_3X3, {move: move('R'), progress: 0.5});
    const corner = mid.get('CORNERS:0')!.position; // UFR (1, 1, 1) turns clockwise seen from the right
    expect(corner.x).toBeCloseTo(1, 12);
    expect(corner.y).toBeCloseTo(Math.SQRT2, 12);
    expect(corner.z).toBeCloseTo(0, 12);
    expect(Math.hypot(corner.y, corner.z)).toBeCloseTo(Math.SQRT2, 12);
    expect(mid.get('CENTERS:3')!.position.toArray()).toEqual([1, 0, 0]); // the R center stays on the axis
    for (const id of ['CORNERS:2', 'EDGES:3', 'CENTERS:0'] as const) expect(mid.get(id)!.position.toArray()).toEqual(computePiecePoses(SOLVED_3X3).get(id)!.position.toArray());
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 4);
    expect(Math.abs(mid.get('CORNERS:0')!.quaternion.dot(computePiecePoses(SOLVED_3X3).get('CORNERS:0')!.quaternion.clone().premultiply(q)))).toBeCloseTo(1, 12);
  });

  test('Rw turns two layers (right and middle) together at the midpoint; x turns all three', () => {
    const rest = computePiecePoses(SOLVED_3X3);
    const turnedBy = (family: string) => {
      const mid = computePiecePoses(SOLVED_3X3, {move: move(family), progress: 0.5});
      return PIECES_3X3.filter(p => mid.get(p.id)!.position.distanceTo(rest.get(p.id)!.position) > 1e-9 || mid.get(p.id)!.quaternion.angleTo(rest.get(p.id)!.quaternion) > 1e-9);
    };
    const xs = (family: string) => new Set(turnedBy(family).map(p => rest.get(p.id)!.position.x));
    expect(xs('R')).toEqual(new Set([1]));
    expect(xs('Rw')).toEqual(new Set([1, 0]));
    expect(xs('x')).toEqual(new Set([1, 0, -1]));
    expect(turnedBy('x')).toHaveLength(26); // every piece turns; the two centers on the axis only spin
    const middle = computePiecePoses(SOLVED_3X3, {move: move('Rw'), progress: 0.5}).get('EDGES:0')!.position; // UF in the middle layer
    expect(Math.hypot(middle.y, middle.z)).toBeCloseTo(Math.SQRT2, 12);
  });
});

describe('analytics fade, focus and camera culling', () => {
  const analysis = analyzeEffect(run('U'));
  test('focus fades every other piece (stickers and plastic share one opacity) to exactly 0.26', () => {
    expect(FADE_OPACITY).toBe(0.26);
    const focus = focusSet(analysis, 'CORNERS:0');
    expect([...focus].sort()).toEqual(['CORNERS:0', 'CORNERS:1', 'CORNERS:2', 'CORNERS:3']);
    for (const piece of PIECES_3X3) expect(fadeOpacity(piece.id, focus)).toBe(focus.has(piece.id) ? 1 : 0.26);
    for (const piece of PIECES_3X3) expect(fadeOpacity(piece.id, focusSet(analysis, null))).toBe(1);
  });

  test('an unaffected piece focuses only itself', () => {
    expect([...focusSet(analysis, 'CORNERS:5')]).toEqual(['CORNERS:5']);
  });

  const top = new THREE.Vector3(0, 12, 0.01);
  const bottom = new THREE.Vector3(0, -12, 0.01);
  const normalView = new THREE.Vector3(6.2, 5.2, 7.4);

  test('a slot is visible only while one of its outward faces faces the camera', () => {
    expect(slotAnchor('CORNERS', 0, normalView)).not.toBeNull(); // UFR
    expect(slotAnchor('CORNERS', 6, normalView)).toBeNull(); // DLB
    expect(slotAnchor('CORNERS', 4, normalView)).not.toBeNull(); // DRF shows its F and R stickers
    expect(slotAnchor('CORNERS', 4, top)).toBeNull();
    expect(slotAnchor('CENTERS', 5, top)).toBeNull();
    expect(slotAnchor('CENTERS', 0, top)!.normal.toArray()).toEqual([0, 1, 0]);
    expect(slotLabel('CORNERS', 4)).toBe('DRF');
  });

  test('a cycle is drawn only while its whole path is visible, so arcs appear and vanish with the camera', () => {
    expect(isCycleVisible('CORNERS', [0, 1, 2, 3], top)).toBe(true);
    expect(isCycleVisible('CORNERS', [0, 1, 2, 3], bottom)).toBe(false);
    expect(isCycleVisible('CORNERS', [0, 4], normalView)).toBe(true);
    expect(isCycleVisible('CORNERS', [0, 6], normalView)).toBe(false);
    const cycles = (cam: THREE.Vector3) => computeOverlay(analysis, new Set(), cam).filter(i => i.kind === 'cycle').length;
    expect(cycles(top)).toBe(2); // one corner 4-cycle and one edge 4-cycle
    expect(cycles(bottom)).toBe(0);
  });

  test('overlay items are dimmed by default and focused only for the focused cycle; one arc per cycle step', () => {
    const items = computeOverlay(analysis, new Set(), top);
    expect(items.every(i => !i.focused)).toBe(true);
    const focused = computeOverlay(analysis, focusSet(analysis, 'EDGES:0'), top);
    const cyc = focused.filter(i => i.kind === 'cycle');
    expect(cyc.map(i => i.focused).sort()).toEqual([false, true]);
    for (const item of cyc) if (item.kind === 'cycle') expect(item.arcs).toHaveLength(item.cycle.length);
    expect(COLOR_DIM).toBe('#4E6294');
    expect(COLOR_FOCUS).toBe('#1A1A2E');
  });

  test('centers turned in place: one 90° arc for quarter turns (either way), twin arcs for half turns, hidden from behind', () => {
    const rotationArcs = (alg: string, id: PieceId, cam = top) => {
      const item = computeOverlay(analyzeEffect(run(alg)), new Set(), cam).find(i => i.kind === 'rotation' && i.id === id);
      return item && item.kind === 'rotation' ? item : undefined;
    };
    expect(rotationArcs('U', 'CENTERS:0')!.arcs).toHaveLength(1);
    expect(rotationArcs("U'", 'CENTERS:0')!.arcs).toHaveLength(1);
    expect(rotationArcs('U2', 'CENTERS:0')!.arcs).toHaveLength(2);
    expect(rotationArcs('U', 'CENTERS:0', bottom)).toBeUndefined();
    const half = rotationArcs('U2', 'CENTERS:0')!;
    expect('pointers' in half).toBe(false); // the old straight pointers are gone
    // the two half-turn arcs are point-symmetric about the center sticker
    const [a, b] = half.arcs;
    const c = new THREE.Vector3(0, 1.51, 0);
    for (let i = 0; i < a!.length; i++) expect(a![i]!.clone().add(b![i]!).multiplyScalar(0.5).distanceTo(c)).toBeLessThan(1e-9);
    const cw = rotationArcs('U', 'CENTERS:0')!.arcs[0]!, ccw = rotationArcs("U'", 'CENTERS:0')!.arcs[0]!;
    const turn = (arc: THREE.Vector3[]) => new THREE.Vector3().crossVectors(arc[0]!.clone().sub(c), arc.at(-1)!.clone().sub(c)).y;
    expect(Math.sign(turn(cw))).toBe(-Math.sign(turn(ccw)));
  });

  test('twisted corners and flipped edges carry marks, even when the piece does not move', () => {
    const effect = analyzeEffect(run("R U R' U' R U R' U'"));
    expect(effect.orientationChanges.length).toBeGreaterThan(0);
    const kinds = new Set(computeOverlay(effect, new Set(), normalView).map(i => i.kind));
    expect(kinds.has('twist') || kinds.has('flip') || kinds.has('rotation')).toBe(true);
    const flip = computeOverlay(analyzeEffect(run('M2 U M2 U2 M2 U M2')), new Set(), top);
    expect(flip.some(i => i.kind === 'flip' || i.kind === 'cycle')).toBe(true);
  });

  test('arcs never pass through the cube and occluded mid-paths are culled', () => {
    const cams = [new THREE.Vector3(6.2, 5.2, 7.4), new THREE.Vector3(-7, 4, 5), new THREE.Vector3(0.5, 12, 3), new THREE.Vector3(5, -6, -7), new THREE.Vector3(0, 0, 12)];
    for (const alg of ['x y', 'x', 'y', 'z', 'x2', 'U R2 F', "M E S'"]) {
      const effect = analyzeEffect(run(alg));
      for (const cam of cams)
        for (const item of computeOverlay(effect, new Set(), cam))
          if (item.kind === 'cycle')
            for (const arc of item.arcs)
              for (const p of arc) {
                expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeGreaterThanOrEqual(1.5 - 1e-9);
                expect(isOccluded(p, cam)).toBe(false);
              }
    }
    const xy = analyzeEffect(run('x y'));
    expect(xy.centers.length).toBeGreaterThan(0);
    // clearance mid-arc
    const a = slotAnchor('CENTERS', 0, new THREE.Vector3(0, 12, 3))!, b = slotAnchor('CENTERS', 2, new THREE.Vector3(0, 3, 12))!;
    const mid = arcPath(a, b)[14]!;
    expect(Math.max(Math.abs(mid.x), Math.abs(mid.y), Math.abs(mid.z))).toBeGreaterThanOrEqual(1.58 - 1e-9);
    // a point behind the cube is occluded; opposite-face cycles are never drawn
    expect(isOccluded(new THREE.Vector3(0, 0, -1.6), new THREE.Vector3(0, 0, 10))).toBe(true);
    expect(isOccluded(new THREE.Vector3(0, 0, 1.6), new THREE.Vector3(0, 0, 10))).toBe(false);
    for (const cam of cams) expect(computeOverlay(analyzeEffect(run('x2')), new Set(), cam).filter(i => i.kind === 'cycle' && i.cycle.length === 2 && i.orbit === 'CENTERS')).toHaveLength(0);
  });

  test('a locked selection stays focused while another piece is hovered', () => {
    expect(activeFocusId('CORNERS:0', 'CORNERS:5')).toBe('CORNERS:0');
    expect(activeFocusId(null, 'CORNERS:5')).toBe('CORNERS:5');
    expect(activeFocusId(null, null)).toBeNull();
  });
});

describe('cycle anchors', () => {
  const analysis = analyzeEffect(run("R U R' U'"));
  const cameras = [new THREE.Vector3(1, 1, 1).multiplyScalar(9.3), new THREE.Vector3(0, 12, 0.01), new THREE.Vector3(9.3, 0.01, 0.01), new THREE.Vector3(-5, 6, 5)];

  test('start and end attach to distinct cardinal offsets of each sticker center, on the sticker plane', () => {
    let checked = 0;
    for (const cam of cameras)
      for (const [orbit, cycle] of [...analysis.corners.map(c => ['CORNERS', c] as const), ...analysis.edges.map(c => ['EDGES', c] as const), ...analyzeEffect(run('x y')).centers.map(c => ['CENTERS', c] as const)]) {
        const anchors = cycleAnchors(orbit, cycle, cam);
        if (!anchors) continue;
        for (const a of anchors) {
          const out = a.out.point.clone().sub(a.center.point), into = a.into.point.clone().sub(a.center.point);
          expect(out.dot(a.center.normal)).toBeCloseTo(0, 9);
          expect(into.dot(a.center.normal)).toBeCloseTo(0, 9);
          expect(out.length()).toBeCloseTo(0.27, 9);
          expect(into.length()).toBeCloseTo(0.27, 9);
          expect(out.dot(into)).toBeLessThan(0.27 * 0.27 - 1e-9); // never the same cardinal direction
          expect(a.out.point.distanceTo(a.into.point)).toBeGreaterThan(0.3);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(8);
  });

  test('a 2-cycle is one double-headed arc between the two stickers; longer cycles keep offset single-headed arcs', () => {
    const swap = analyzeEffect(run('R2 U2 R2 U2 R2 U2'));
    let twoCycles = 0;
    for (const cam of cameras)
      for (const item of computeOverlay(swap, new Set(), cam))
        if (item.kind === 'cycle' && item.cycle.length === 2) {
          twoCycles++;
          expect(item.arcs).toHaveLength(1);
          expect(item.doubleHeaded).toBe(true);
          const [a, b] = cycleAnchors(item.orbit, item.cycle, cam)!;
          expect(item.arcs[0]![0]!.distanceTo(a!.center.point)).toBeLessThan(1e-9);
          expect(item.arcs[0]!.at(-1)!.distanceTo(b!.center.point)).toBeLessThan(1e-9);
          const svg = itemsToSvg([item], p => ({x: p.x * 10, y: p.y * 10}));
          expect(svg).not.toContain('<circle');
          expect(svg.match(/<polygon/g)!.length).toBe(4); // two heads, each halo + core
        }
    expect(twoCycles).toBeGreaterThan(0);
    const three = analyzeEffect(run("R U R' U R U2 R'")); // corner 3-cycle
    let threeCycles = 0;
    for (const cam of cameras)
      for (const item of computeOverlay(three, new Set(), cam))
        if (item.kind === 'cycle' && item.cycle.length === 3) {
          threeCycles++;
          expect(item.arcs).toHaveLength(3);
          expect(item.doubleHeaded).toBe(false);
          const anchors = cycleAnchors(item.orbit, item.cycle, cam)!;
          item.arcs.forEach((arc, i) => {
            expect(arc[0]!.distanceTo(anchors[i]!.out.point)).toBeLessThan(1e-9);
            expect(arc.at(-1)!.distanceTo(anchors[(i + 1) % 3]!.into.point)).toBeLessThan(1e-9);
          });
          expect(itemsToSvg([item], p => ({x: p.x, y: p.y})).match(/<circle/g)!.length).toBe(6);
        }
    expect(threeCycles).toBeGreaterThan(0);
  });
});

describe('canonical camera', () => {
  const step = (dir: THREE.Vector3, s: CameraStep) => stepCanonical(dir, canonicalUp(dir), s);
  const isCanonical = (v: THREE.Vector3) => CANONICAL_DIRECTIONS.some(c => c.distanceTo(v.clone().normalize()) < 1e-9);

  test('eight isometric corners and six faces', () => {
    expect(CANONICAL_DIRECTIONS).toHaveLength(14);
    expect(CANONICAL_DIRECTIONS.filter(d => Math.abs(Math.abs(d.x) - Math.abs(d.y)) < 1e-9 && Math.abs(Math.abs(d.y) - Math.abs(d.z)) < 1e-9)).toHaveLength(8);
  });

  test('releasing a drag snaps to the nearest canonical angle', () => {
    expect(nearestCanonical(new THREE.Vector3(5.3, 4.4, 6.2)).toArray()).toEqual(new THREE.Vector3(1, 1, 1).normalize().toArray());
    expect(nearestCanonical(new THREE.Vector3(0.2, 0.1, 9)).toArray()).toEqual([0, 0, 1]);
    expect(nearestCanonical(new THREE.Vector3(-1, 8, 0.5)).toArray()).toEqual([0, 1, 0]);
    expect(canonicalUp(new THREE.Vector3(0, 1, 0)).toArray()).toEqual([0, 0, -1]);
    expect(canonicalUp(new THREE.Vector3(1, 1, 1)).toArray()).toEqual([0, 1, 0]);
  });

  test('every d-pad step from every canonical view lands on another canonical view', () => {
    for (const d of CANONICAL_DIRECTIONS)
      for (const s of ['up', 'down', 'left', 'right'] as const) {
        const next = step(d, s);
        expect(isCanonical(next)).toBe(true);
        expect(next.distanceTo(d)).toBeGreaterThan(1e-6);
      }
  });

  test('left and right circle the cube horizontally and return after four quarter views', () => {
    let d = new THREE.Vector3(0, 0, 1);
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) { d = step(d, 'right'); seen.add(d.toArray().map(v => v.toFixed(3)).join()); }
    expect(seen.size).toBeLessThanOrEqual(8);
    expect(seen.size).toBeGreaterThanOrEqual(4);
    // right then left from a face view comes back
    const f = new THREE.Vector3(0, 0, 1);
    expect(step(step(f, 'right'), 'left').distanceTo(f)).toBeLessThan(1e-9);
    const iso = new THREE.Vector3(1, 1, 1).normalize();
    expect(step(step(iso, 'up'), 'down').distanceTo(iso)).toBeLessThan(1e-9);
  });
});

describe('d-pad frame', () => {
  const key = (v: THREE.Vector3) => v.toArray().map(x => x.toFixed(3)).join();
  const orbit = (d: THREE.Vector3, u: THREE.Vector3, s: CameraStep, n: number) => {
    const poses = [{direction: d, up: u}];
    for (let i = 0; i < n; i++) { const p = poses.at(-1)!; poses.push(stepPose(p.direction, p.up, s)); }
    return poses;
  };
  const starts = CANONICAL_DIRECTIONS.flatMap(d => {
    const base = nearestCanonicalPose(d, canonicalUp(d));
    return [base];
  });

  test('repeated up or down circles the cube and never turns back on itself', () => {
    for (const s of ['up', 'down'] as const)
      for (const start of starts) {
        const poses = orbit(start.direction, start.up, s, 24);
        for (let i = 2; i < poses.length; i++) expect(poses[i]!.direction.distanceTo(poses[i - 2]!.direction)).toBeGreaterThan(1e-6);
        for (const p of poses) {
          expect(Math.abs(p.up.dot(p.direction))).toBeLessThan(1e-9);
          expect(p.up.length()).toBeCloseTo(1, 9);
        }
        // a full loop: the orbit keeps visiting at least four distinct views and, once on the faces, comes round to the start
        expect(new Set(poses.map(p => key(p.direction))).size).toBeGreaterThanOrEqual(4);
        if (start.direction.toArray().filter(x => Math.abs(x) > 1e-9).length === 1) {
          const back = poses.findIndex((p, i) => i > 0 && p.direction.distanceTo(start.direction) < 1e-6);
          expect(back).toBe(4);
          expect(poses[back]!.up.distanceTo(start.up)).toBeLessThan(1e-9);
        }
      }
  });

  test('repeated left or right circles the cube and never turns back on itself', () => {
    for (const s of ['left', 'right'] as const)
      for (const start of starts) {
        const poses = orbit(start.direction, start.up, s, 24);
        for (let i = 2; i < poses.length; i++) expect(poses[i]!.direction.distanceTo(poses[i - 2]!.direction)).toBeGreaterThan(1e-6);
        const back = poses.findIndex((p, i) => i > 0 && p.direction.distanceTo(start.direction) < 1e-6);
        expect(back).toBe(4);
        expect(poses[back]!.up.distanceTo(start.up)).toBeLessThan(1e-9);
      }
  });

  test('the front view orbits through the top and bottom poles in a four-view loop', () => {
    const front = new THREE.Vector3(0, 0, 1), y = new THREE.Vector3(0, 1, 0);
    const poses = orbit(front, y, 'down', 4);
    expect(poses.map(p => p.direction.toArray().map(Math.round).join('|'))).toEqual(['0|0|1', '0|1|0', '0|0|-1', '0|-1|0', '0|0|1']);
    expect(new Set(poses.slice(0, 4).map(p => key(p.direction))).size).toBe(4);
    expect(poses[4]!.direction.distanceTo(front)).toBeLessThan(1e-9);
    expect(poses[4]!.up.distanceTo(y)).toBeLessThan(1e-9);
    // the top view reached from the front keeps the rolled up, so the front face sits at the bottom
    const top = poses.find(p => p.direction.distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-9)!;
    expect(top.up.toArray().map(Math.round)).toEqual([0, 0, -1]);
  });

  test('the top face is reachable in all four orientations by d-pad and by drag snap', () => {
    const topUps = new Set<string>();
    for (const from of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]].map(v => new THREE.Vector3(...v))) {
      const pose = stepPose(from, new THREE.Vector3(0, 1, 0), 'down');
      expect(pose.direction.toArray()).toEqual([0, 1, 0]);
      topUps.add(key(pose.up));
    }
    expect(topUps.size).toBe(4);
    const snapped = new Set<string>();
    for (const u of [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0]].map(v => new THREE.Vector3(...v))) {
      const pose = nearestCanonicalPose(new THREE.Vector3(0.3, 9, -0.2), u.clone().add(new THREE.Vector3(0.1, 0.05, 0.1)));
      expect(pose.direction.toArray()).toEqual([0, 1, 0]);
      expect(pose.up.toArray()).toEqual(u.toArray());
      snapped.add(key(pose.up));
    }
    expect(snapped.size).toBe(4);
    const bottom = new Set([[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0]].map(v => key(nearestCanonicalPose(new THREE.Vector3(0, -9, 0.1), new THREE.Vector3(...v)).up)));
    expect(bottom.size).toBe(4);
  });

  test('snapping an isometric pose keeps the nearest orthogonalised cardinal up', () => {
    const p = nearestCanonicalPose(new THREE.Vector3(5, 5.2, 4.8), new THREE.Vector3(0.1, 1, 0));
    expect(p.direction.distanceTo(new THREE.Vector3(1, 1, 1).normalize())).toBeLessThan(1e-9);
    expect(Math.abs(p.up.dot(p.direction))).toBeLessThan(1e-9);
    expect(p.up.y).toBeGreaterThan(0.8);
  });
});

describe('analytics overlay during playback', () => {
  test('hidden while playing so it cannot flash between turns, shown when paused or stopped', () => {
    const analytics = {analysis: analyzeEffect(run('R'))};
    expect(overlayVisible(analytics, false, false)).toBe(true);
    expect(overlayVisible(analytics, false, true)).toBe(false); // the single frame where `turn` is null between consecutive animations
    expect(overlayVisible(analytics, true, true)).toBe(false);
    expect(overlayVisible(analytics, true, false)).toBe(false); // mid-turn
    expect(overlayVisible(null, false, false)).toBe(false);
  });
});

describe('sticker identity', () => {
  test('54 stable ids, piece + home face, independent of state', () => {
    expect(ALL_STICKERS).toHaveLength(54);
    expect(new Set(ALL_STICKERS).size).toBe(54);
    expect(stickerId('CORNERS:0', 'U')).toBe('CORNERS:0/U');
    expect(parseSticker('CORNERS:0/U')).toEqual({piece: 'CORNERS:0', face: 'U'});
    expect(parseSticker('CORNERS:0/D')).toBeNull(); // UFR has no D sticker
    expect(parseSticker('CORNERS:0')).toBeNull();
  });
});
