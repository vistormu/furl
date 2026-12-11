import {describe, expect, test} from 'bun:test';
import * as THREE from 'three';
import * as D from '../../src/domain/index.ts';
import {BOX_2X3X4, BOX_3X4X5} from '../../src/domain/boxPuzzle.ts';
import {
  createBandaged3x3VisualSpec, createBoxVisualSpec, createMixupVisualSpec, createSuperVisualSpec, faceOfNormal, FLAT_FACES, FLAT_ORDER, flatLayout,
  netCycleItems, netMarkItems, sweptReserve, netPoint, panelCamera, type FlatLayout, type FlatSlot, type OverlayItem, type PuzzleVisualSpec,
} from '../../src/renderer/index.ts';
import {computeOverlay} from '../../src/renderer/analytics.ts';
import {itemsToSvg} from '../../src/renderer/overlay.ts';

const analysis = (id: string, notation: string) => {
  const puzzle = D.getPuzzle(id)!;
  const result = D.compileLibrary([D.composerSource('t', notation)], 't', {catalog: D.defaultCatalog(puzzle)});
  if (!result.ok) throw new Error(JSON.stringify(result));
  return D.analyzeMovesEffect(puzzle, D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, result.moves));
};
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const inside = (layout: FlatLayout, face: keyof FlatLayout['panels'], p: {x: number; y: number}, slack = 0.5) => {
  const r = layout.panels[face];
  return p.x >= r.x - slack && p.x <= r.x + r.w + slack && p.y >= r.y - slack && p.y <= r.y + r.h + slack;
};
const facesOf = (layout: FlatLayout, p: THREE.Vector3) => FLAT_ORDER.filter(f => inside(layout, f, p, 1));
const slotsFor = (spec: PuzzleVisualSpec, a: D.PuzzleAnalysis) => (orbit: string, slot: number) => spec.flatSlot!(a, orbit, slot);

describe('flat view cross layout', () => {
  test('U over F, L F R B in a row, D under F, all at one scale with true aspect ratios', () => {
    const layout = flatLayout([1, 2, 1.5], 800);
    const p = layout.panels, s = layout.scale;
    expect(p.U.x).toBe(p.F.x);
    expect(p.D.x).toBe(p.F.x);
    expect(p.U.y + p.U.h).toBeLessThan(p.F.y);
    expect(p.D.y).toBeGreaterThan(p.F.y + p.F.h);
    expect([p.L.y, p.R.y, p.B.y]).toEqual([p.F.y, p.F.y, p.F.y]);
    expect(p.L.x + p.L.w).toBeLessThan(p.F.x);
    expect(p.F.x + p.F.w).toBeLessThan(p.R.x);
    expect(p.R.x + p.R.w).toBeLessThan(p.B.x);
    // widths and heights follow the spanned axes: x 2, y 4, z 3 units
    for (const [face, [w, h]] of Object.entries({U: [2, 3], D: [2, 3], F: [2, 4], B: [2, 4], L: [3, 4], R: [3, 4]}))
      expect([Math.abs(p[face as 'U'].w - w! * s) <= 1, Math.abs(p[face as 'U'].h - h! * s) <= 1]).toEqual([true, true]);
    expect(p.B.x + p.B.w).toBeLessThanOrEqual(800);
    expect(p.D.y + p.D.h).toBeLessThanOrEqual(layout.height);
    for (const r of Object.values(p)) expect([r.x, r.y, r.w, r.h].every(Number.isInteger)).toBe(true);
  });

  test('a height cap shrinks the scale and centres the cross', () => {
    const free = flatLayout([1.5, 1.5, 1.5], 840), capped = flatLayout([1.5, 1.5, 1.5], 840, 300);
    expect(capped.scale).toBeLessThan(free.scale);
    expect(capped.height).toBeLessThanOrEqual(300);
    const left = capped.panels.L.x, right = 840 - (capped.panels.B.x + capped.panels.B.w);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
  });

  test('fits a phone column', () => {
    const layout = flatLayout([1.5, 1.5, 1.5], 340);
    expect(layout.panels.B.x + layout.panels.B.w).toBeLessThanOrEqual(340);
    expect(layout.bleed).toBeGreaterThan(0);
  });
});

describe('orthographic panel cameras', () => {
  const layout = flatLayout([1.5, 1.5, 1.5], 900);
  test('standard unfolded up vectors: U up -Z, L F R B up +Y, D up +Z', () => {
    expect(FLAT_FACES.U.up).toEqual([0, 0, -1]);
    expect(FLAT_FACES.D.up).toEqual([0, 0, 1]);
    for (const f of ['L', 'F', 'R', 'B'] as const) expect(FLAT_FACES[f].up).toEqual([0, 1, 0]);
  });

  test('each camera looks straight at its face and agrees with netPoint', () => {
    for (const face of FLAT_ORDER) {
      const camera = panelCamera(layout, face);
      const f = FLAT_FACES[face];
      expect(camera.position.clone().normalize().toArray().map(Math.round)).toEqual([...f.dir]);
      const panel = layout.panels[face];
      // a point on the face projects to the same pixel through the camera (inside the bled viewport) and through netPoint
      const p = v(...f.dir).multiplyScalar(1.5).add(v(...f.right).multiplyScalar(0.7)).add(v(...f.up).multiplyScalar(-0.4));
      const ndc = p.clone().project(camera);
      const vx = panel.x - layout.bleed, vy = panel.y - layout.bleed, vw = panel.w + 2 * layout.bleed, vh = panel.h + 2 * layout.bleed;
      const viaCamera = {x: vx + (ndc.x * 0.5 + 0.5) * vw, y: vy + (-ndc.y * 0.5 + 0.5) * vh};
      const viaNet = netPoint(layout, face, p);
      expect(Math.abs(viaCamera.x - viaNet.x)).toBeLessThan(0.01);
      expect(Math.abs(viaCamera.y - viaNet.y)).toBeLessThan(0.01);
    }
  });

  test('neighbouring panels share their seams: F right edge meets R left edge, U bottom meets F top', () => {
    // the cubie at the URF corner shows on U at the bottom right, on F at the top right and on R at the top left
    const corner = v(1, 1, 1);
    const onU = netPoint(layout, 'U', corner), onF = netPoint(layout, 'F', corner), onR = netPoint(layout, 'R', corner);
    const {U, F, R} = layout.panels;
    expect(onU.x - U.x).toBeGreaterThan(U.w / 2);
    expect(onU.y - U.y).toBeGreaterThan(U.h / 2);
    expect(onF.x - F.x).toBeGreaterThan(F.w / 2);
    expect(onF.y - F.y).toBeLessThan(F.h / 2);
    expect(onR.x - R.x).toBeLessThan(R.w / 2);
    expect(onR.y - R.y).toBeLessThan(R.h / 2);
  });

  test('faceOfNormal picks the closest axis', () => {
    expect(faceOfNormal(v(0, 1, 0))).toBe('U');
    expect(faceOfNormal(v(-0.2, 0.1, -1))).toBe('B');
    expect(faceOfNormal(v(-1, 0.3, 0))).toBe('L');
  });
});

describe('cross-face analytics overlay', () => {
  const layout = flatLayout([1.5, 1.5, 1.5], 900);
  const cube = (orbit: string, slot: number): FlatSlot | null => {
    const info = D.PIECE_BY_ID.get(`${orbit}:${slot}` as D.PieceId);
    if (!info) return null;
    const c = v(...info.coordinates);
    const normal = (f: string) => v(...({U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1]} as const)[f as 'U']);
    return {id: info.id, anchors: [...info.faces].map(f => ({point: c.clone().addScaledVector(normal(f), 0.5), normal: normal(f)}))};
  };

  test('an E slice draws its centre 4-cycle panel to panel across L F R B', () => {
    const a = analysis('3x3x3', 'E');
    const items = netCycleItems(a.cycles, cube, new Set(), layout);
    const centres = items.find(i => i.kind === 'cycle' && i.orbit === 'CENTERS')!;
    expect(centres.arcs.length).toBe(4);
    expect(centres.doubleHeaded).toBe(false);
    const ends = centres.arcs.map(arc => facesOf(layout, arc[0]!)[0]);
    expect(new Set(ends)).toEqual(new Set(['F', 'R', 'B', 'L']));
    // every arc leaves one panel and arrives on another
    for (const arc of centres.arcs) expect(facesOf(layout, arc[0]!)[0]).not.toBe(facesOf(layout, arc[arc.length - 1]!)[0]);
  });

  test('a U turn keeps every cycle on the U panel (the face the whole cycle shares)', () => {
    const items = netCycleItems(analysis('3x3x3', 'U').cycles, cube, new Set(), layout);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) for (const arc of item.arcs) for (const p of [arc[0]!, arc[arc.length - 1]!]) expect(inside(layout, 'U', p)).toBe(true);
  });

  test('a 2-cycle is one double-headed arc; focus follows the ids', () => {
    const a = analysis('3x3x3', 'U2');
    const items = netCycleItems(a.cycles, cube, new Set(['CORNERS:0']), layout);
    const swaps = items.filter(i => i.kind === 'cycle' && i.cycle.length === 2);
    expect(swaps.length).toBeGreaterThan(0);
    for (const s of swaps) { expect(s.arcs.length).toBe(1); expect(s.doubleHeaded).toBe(true); }
    expect(items.filter(i => i.focused).length).toBeGreaterThan(0);
    const svg = itemsToSvg(items, p => ({x: p.x, y: p.y}));
    expect(svg).toContain('#1A1A2E');
    expect(svg).toContain('#4E6294');
  });

  test('an open path has one arrow fewer than its length', () => {
    const slot = (_: string, s: number): FlatSlot => ({id: s < 2 ? `P:${s}` : null, anchors: [{point: v(s - 1, 1.5, 0), normal: v(0, 1, 0)}]});
    const [item] = netCycleItems([{orbit: 'P', cycle: [0, 1, 2], open: true}], slot, new Set(), layout);
    expect(item!.arcs.length).toBe(2);
    expect(item!.kind === 'cycle' && [...item!.ids] as string[]).toEqual(['P:0', 'P:1']);
  });

  test('orientation marks are drawn once, on the face they point at, corner twists inside their sticker', () => {
    const a = analysis('3x3x3', "R U R' U'");
    const focus = new Set<string>();
    const marks = netMarkItems(camera => computeOverlay({...(a as never as Parameters<typeof computeOverlay>[0]), cycles: [], corners: [], edges: [], centers: []}, focus as never, camera), layout);
    const twists = marks.filter(m => m.kind === 'twist');
    expect(twists.length).toBe(a.orientationChanges.filter(e => e.change.startsWith('twist')).length);
    expect(new Set(marks.map(m => m.kind !== 'cycle' && m.id)).size).toBe(marks.length);
    for (const twist of twists) expect(twist.arcs[0]!.every(p => facesOf(layout, p).length === 1)).toBe(true);
  });
});

describe('every puzzle family gives camera-free anchors', () => {
  const cases: [string, PuzzleVisualSpec, string][] = [
    ['pocket-cube', createBandaged3x3VisualSpec(D.POCKET_CUBE), "D L' F'"],
    ['super-3x3x3', createSuperVisualSpec(), "U R2 U' R2"],
    ['mixup-3x3x3', createMixupVisualSpec(), "m'"],
    ['2x3x4', createBoxVisualSpec(BOX_2X3X4 as never), 'L'],
  ];
  for (const [id, spec, notation] of cases)
    test(`${id}: every cycle of "${notation}" gets an arrow on the net`, () => {
      const a = analysis(id, notation);
      const cycles = a.cycles.filter(c => c.cycle.length >= 2);
      expect(cycles.length).toBeGreaterThan(0);
      const layout = flatLayout([2.2, 2.2, 2.2], 900);
      const items: OverlayItem[] = netCycleItems(a.cycles, slotsFor(spec, a), new Set(), layout);
      expect(items.length).toBe(cycles.length);
      for (const item of items) for (const arc of item.arcs) for (const p of arc) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    });
});

describe('turns never clip', () => {
  test('a 3×3×3 panel can draw a whole quarter turn: the corner reaches 1.5·√2 mid-turn', () => {
    expect(sweptReserve([1.5, 1.5, 1.5])).toBeCloseTo(1.5 * Math.SQRT2 - 1.5, 6);
    for (const width of [340, 840]) {
      const layout = flatLayout([1.5, 1.5, 1.5], width, 420);
      for (const face of FLAT_ORDER) {
        const camera = panelCamera(layout, face);
        expect(Math.min(camera.right, camera.top)).toBeGreaterThanOrEqual(1.5 * Math.SQRT2);
      }
      // bled viewports stay inside the canvas and never overlap a neighbour's face
      const {panels, bleed} = layout;
      expect(panels.L.x - bleed).toBeGreaterThanOrEqual(0);
      expect(panels.U.y - bleed).toBeGreaterThanOrEqual(0);
      expect(panels.B.x + panels.B.w + bleed).toBeLessThanOrEqual(width);
      expect(panels.D.y + panels.D.h + bleed).toBeLessThanOrEqual(layout.height);
      expect(panels.F.x + panels.F.w + bleed).toBeLessThanOrEqual(panels.R.x);
      expect(panels.U.y + panels.U.h + bleed).toBeLessThanOrEqual(panels.F.y);
    }
  });
  // after pixel snapping, every panel's bled frustum still holds the swept bound, and bled viewports stay inside the canvas and off
  // their neighbours' faces
  const holds = (half: [number, number, number], width: number, maxHeight = 420) => {
    const layout = flatLayout(half, width, maxHeight);
    // along axis b a turn about the third axis swings a piece out to hypot(h_b, h_c)
    const reach = (b: number) => Math.max(...[0, 1, 2].filter(c => c !== b).map(c => Math.hypot(half[b]!, half[c]!)));
    for (const face of FLAT_ORDER) {
      const camera = panelCamera(layout, face);
      const [a, b] = FLAT_FACES[face].span;
      expect(camera.right).toBeGreaterThanOrEqual(reach(a) - 1e-9);
      expect(camera.top).toBeGreaterThanOrEqual(reach(b) - 1e-9);
    }
    const {panels: p, bleed} = layout;
    expect(p.L.x - bleed).toBeGreaterThanOrEqual(0);
    expect(p.U.y - bleed).toBeGreaterThanOrEqual(0);
    expect(p.B.x + p.B.w + bleed).toBeLessThanOrEqual(width);
    expect(p.D.y + p.D.h + bleed).toBeLessThanOrEqual(layout.height);
    for (const [left, right] of [['L', 'F'], ['F', 'R'], ['R', 'B']] as const) expect(p[left].x + p[left].w + bleed).toBeLessThanOrEqual(p[right].x - bleed);
    expect(p.U.y + p.U.h + bleed).toBeLessThanOrEqual(p.F.y - bleed);
    expect(p.F.y + p.F.h + bleed).toBeLessThanOrEqual(p.D.y - bleed);
  };
  test('9×9×9 in a 322px phone well: a turn reaching 4.5·√2 ≈ 6.36 never clips after pixel rounding', () => {
    expect(Math.hypot(4.5, 4.5)).toBeCloseTo(6.364, 3);
    holds([4.5, 4.5, 4.5], 322);
  });
  test('every catalogue shape at every width from 200 to 900px', () => {
    const shapes: [number, number, number][] = [[1, 1, 1], [1.5, 1.5, 1.5], [2, 2, 2], [4.5, 4.5, 4.5], [1.5, 1, 1.5], [1, 1.5, 1], [1.5, 2, 1.5], [1.5, 2, 1], [1.5, 2.5, 2], [2.13, 2.13, 2.13]];
    for (const half of shapes) for (let width = 200; width <= 900; width += 7) holds(half, width);
  });

  test('a 2×3×4 quarter L reserves its longer swing', () => {
    expect(sweptReserve([1.5, 2, 1])).toBeCloseTo(Math.hypot(1, 2) - 1, 6);
  });
});

describe('no zero-length arrows', () => {
  const cases: [string, PuzzleVisualSpec, string][] = [
    ['3x4x5', createBoxVisualSpec(BOX_3X4X5 as never), 'E'],
    ['pocket-cube', createBandaged3x3VisualSpec(D.POCKET_CUBE), 'Dw'],
  ];
  for (const [id, spec, notation] of cases)
    for (const width of [340, 840])
      test(`${id} "${notation}" at ${width}px: every arrow has length and every cycle is drawn`, () => {
        const a = analysis(id, notation);
        const layout = flatLayout([2.5, 2.5, 2.5], width, 420);
        const items = netCycleItems(a.cycles, slotsFor(spec, a), new Set(), layout);
        expect(items.length).toBe(a.cycles.filter(c => c.cycle.length >= 2).length);
        for (const item of items) for (const arc of item.arcs) expect(arc[0]!.distanceTo(arc[arc.length - 1]!)).toBeGreaterThan(0.1 * layout.scale);
      });

  test("pocket-cube D L' F' on a phone: even a half-cubie hop is long enough to show a shaft between its heads", () => {
    const a = analysis('pocket-cube', "D L' F'");
    const spec = createBandaged3x3VisualSpec(D.POCKET_CUBE);
    const layout = flatLayout([1.5, 1.5, 1.5], 340, 420);
    const items = netCycleItems(a.cycles, slotsFor(spec, a), new Set(), layout);
    expect(items.some(i => i.kind === 'cycle' && i.arcs.length === i.cycle.length - 1)).toBe(true);
    for (const item of items) for (const arc of item.arcs) {
      let length = 0;
      for (let i = 1; i < arc.length; i++) length += arc[i]!.distanceTo(arc[i - 1]!);
      expect(length).toBeGreaterThan(24);
    }
  });

  test("3x4x5 Rw F Rw: offset endpoints never meet, even where two stickers sit two offsets apart", () => {
    const a = analysis('3x4x5', 'Rw F Rw');
    const spec = createBoxVisualSpec(BOX_3X4X5 as never);
    for (const width of [322, 340, 840]) {
      const layout = flatLayout([2.5, 2.5, 2.5], width, 420);
      const items = netCycleItems(a.cycles, slotsFor(spec, a), new Set(), layout);
      expect(items.length).toBe(a.cycles.filter(c => c.cycle.length >= 2).length);
      expect(items.some(i => i.kind === 'cycle' && i.cycle.join(',') === '18,40,25')).toBe(true);
      for (const item of items) for (const arc of item.arcs) {
        expect(arc[0]!.distanceTo(arc[arc.length - 1]!)).toBeGreaterThan(0.1 * layout.scale);
        let length = 0;
        for (let i = 1; i < arc.length; i++) length += arc[i]!.distanceTo(arc[i - 1]!);
        expect(length).toBeGreaterThan(24);
      }
    }
  });

  test('3x4x5 E: the swap of the two side middles runs L panel to R panel, not from an inner face', () => {
    const a = analysis('3x4x5', 'E');
    const layout = flatLayout([2.5, 2.5, 2.5], 840);
    const spec = createBoxVisualSpec(BOX_3X4X5 as never);
    const items = netCycleItems(a.cycles, slotsFor(spec, a), new Set(), layout);
    const sides = items.find(i => i.kind === 'cycle' && i.ids.length === 2 && i.ids.every(id => /^ES[LR]$/.test(id)))!;
    const arc = sides.arcs[0]!;
    expect(new Set([facesOf(layout, arc[0]!)[0], facesOf(layout, arc[arc.length - 1]!)[0]])).toEqual(new Set(['L', 'R']));
  });
});

describe('corner twist direction', () => {
  // winding of a closed 2D polygon in y-down screen coordinates: positive is clockwise on screen
  const winding = (pts: readonly {x: number; y: number}[]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0);
  const seen = new Map<string, Set<number>>();
  for (const notation of ["L U L' U'", "U L U' L'"]) test(`${notation}: each twist on the net turns the way its 3D mark turns about the corner, as seen from outside`, () => {
    const a = analysis('3x3x3', notation);
    const layout = flatLayout([1.5, 1.5, 1.5], 840);
    const raw = new Map<string, THREE.Vector3[]>();
    const marks = (camera: THREE.Vector3) => {
      const items = computeOverlay({...(a as never as Parameters<typeof computeOverlay>[0]), cycles: [], corners: [], edges: [], centers: []}, new Set() as never, camera);
      for (const item of items) if (item.kind === 'twist') raw.set(item.id, item.arcs[0]!);
      return items;
    };
    const twists = netMarkItems(marks, layout).filter(m => m.kind === 'twist');
    const changes = new Map(a.orientationChanges.map(e => [e.id, e.change]));
    expect(twists.length).toBeGreaterThanOrEqual(2);
    for (const twist of twists) {
      if (twist.kind === 'cycle') continue;
      const arc3 = raw.get(twist.id)!;
      const c = arc3.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(arc3.length);
      const turn = new THREE.Vector3();
      for (let i = 0; i + 1 < arc3.length; i++) turn.add(arc3[i]!.clone().sub(c).cross(arc3[i + 1]!.clone().sub(c)));
      // counterclockwise about the outward corner direction reads counterclockwise on screen: negative winding with y down
      const expected = turn.dot(c) > 0 ? -1 : 1;
      expect(Math.sign(winding(twist.arcs[0]!))).toBe(expected);
    }
    // and one change always reads one way
    for (const t of twists) if (t.kind !== 'cycle') seen.set(changes.get(t.id)!, (seen.get(changes.get(t.id)!) ?? new Set()).add(Math.sign(winding(t.arcs[0]!))));
  });
  test('across both sequences: twist-cw and twist-ccw each always read one way, and opposite ways', () => {
    expect([...seen.keys()].sort()).toEqual(['twist-ccw', 'twist-cw']);
    const cw = [...seen.get('twist-cw')!], ccw = [...seen.get('twist-ccw')!];
    expect([cw.length, ccw.length]).toEqual([1, 1]);
    expect(cw[0]).toBe(-ccw[0]!);
  });
});
