// Flat view: the six faces of the shown puzzle unfolded into a cross (`U` / `L F R B` / `D`), each panel a straight-on orthographic view of
// the cube view's own live scene at one shared scale. No 2D sticker geometry is duplicated: bandaged tiles, super circles and shape-shifted
// layers come out exactly as modelled. Analytics share one 2D overlay over the whole cross: cycle arrows are drawn between the net positions
// of their stickers (so they cross from face to face), orientation marks are the puzzle's own 3D marks projected onto the face they sit on.
import * as THREE from 'three';
import {filterOverlayForSelection, type OverlayItem} from './analytics.ts';
import {itemsToSvg} from './overlay.ts';

export type FlatFace = 'U' | 'L' | 'F' | 'R' | 'B' | 'D';
type V = readonly [number, number, number];

/** Outward view direction, screen-up and screen-right of each panel, and which world axes span its width and height. */
export const FLAT_FACES: Readonly<Record<FlatFace, {readonly dir: V; readonly up: V; readonly right: V; readonly span: readonly [0 | 1 | 2, 0 | 1 | 2]}>> = {
  U: {dir: [0, 1, 0], up: [0, 0, -1], right: [1, 0, 0], span: [0, 2]},
  L: {dir: [-1, 0, 0], up: [0, 1, 0], right: [0, 0, 1], span: [2, 1]},
  F: {dir: [0, 0, 1], up: [0, 1, 0], right: [1, 0, 0], span: [0, 1]},
  R: {dir: [1, 0, 0], up: [0, 1, 0], right: [0, 0, -1], span: [2, 1]},
  B: {dir: [0, 0, -1], up: [0, 1, 0], right: [-1, 0, 0], span: [0, 1]},
  D: {dir: [0, -1, 0], up: [0, 0, 1], right: [1, 0, 0], span: [0, 2]},
};
export const FLAT_ORDER: readonly FlatFace[] = ['U', 'F', 'R', 'L', 'B', 'D'];

/** the dark seam between neighbouring panels (and around the cross), in px: thicker than the sticker grid lines inside a face */
export const FLAT_SEAM = 3;
/** empty space between neighbouring panels, in px: the seam is centred on it and overlaps each face's own outer stroke */
export const FLAT_PANEL_GAP = 1;
/** clear space outside the outer seam, in px */
export const FLAT_MARGIN = 6;
export const FLAT_SEAM_COLOR = '#1a1a2e';

export type FlatPanel = {readonly face: FlatFace; readonly x: number; readonly y: number; readonly w: number; readonly h: number};
export type FlatLayout = {
  /** pixels per puzzle unit, shared by all six panels */
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly panels: Readonly<Record<FlatFace, FlatPanel>>;
  /** stroke width (px) of the dark seam, centred on the gap around each panel so it overlaps the face's own outer stroke */
  readonly seam: number;
  /** px between neighbouring panels (and between the cross and its margin) */
  readonly gap: number;
};

/**
 * The classic compact cross for a puzzle reaching `half` along x, y and z, fitted to `width` (and at most `maxHeight`) pixels and centred
 * horizontally. Neighbouring panels sit one gap apart, with no room reserved for a layer caught mid-turn: each panel clips at its own edge.
 * Panel edges are whole pixels so sticker edges stay crisp.
 */
export function flatLayout(half: V, width: number, maxHeight = Infinity): FlatLayout {
  const [wx, wy, wz] = half.map(h => 2 * h) as [number, number, number];
  const S = FLAT_PANEL_GAP, M = FLAT_MARGIN;
  // 4 columns and 3 rows of panels, a seam between each and around the whole cross; panel sizes round up (a frustum never ends short of the geometry), which
  // adds under 1px per column (4) and per row (3)
  const fixedW = 5 * S + 2 * M + 4, fixedH = 4 * S + 2 * M + 3;
  const scale = Math.max(0.01, Math.min((width - fixedW) / (2 * wz + 2 * wx), (maxHeight - fixedH) / (2 * wz + wy)));
  const size = (units: number) => Math.max(1, Math.ceil(units * scale - 1e-9));
  const w = {x: size(wx), z: size(wz)}, h = {y: size(wy), z: size(wz)};
  const total = 2 * w.z + 2 * w.x + 5 * S + 2 * M;
  const ox = Math.max(0, Math.round((width - total) / 2)) + M + S;
  const cols = {L: ox, F: ox + w.z + S, R: ox + w.z + w.x + 2 * S, B: ox + 2 * w.z + w.x + 3 * S};
  const rows = {top: M + S, mid: M + 2 * S + h.z, bottom: M + 3 * S + h.z + h.y};
  const panel = (face: FlatFace, x: number, y: number, pw: number, ph: number): FlatPanel => ({face, x, y, w: pw, h: ph});
  return {
    scale,
    width,
    height: rows.bottom + h.z + S + M,
    seam: FLAT_SEAM,
    gap: S,
    panels: {
      U: panel('U', cols.F, rows.top, w.x, h.z),
      L: panel('L', cols.L, rows.mid, w.z, h.y),
      F: panel('F', cols.F, rows.mid, w.x, h.y),
      R: panel('R', cols.R, rows.mid, w.z, h.y),
      B: panel('B', cols.B, rows.mid, w.x, h.y),
      D: panel('D', cols.F, rows.bottom, w.x, h.z),
    },
  };
}

/** The seams as SVG: one rectangle centred on the gap around each panel, so the stroke covers the gap and overlaps 1px of each face's own dark outer stroke. */
export function seamsSvg(layout: FlatLayout): string {
  const s = layout.seam, o = layout.gap / 2;
  return FLAT_ORDER.map(face => {
    const p = layout.panels[face];
    return `<rect x="${p.x - o}" y="${p.y - o}" width="${p.w + 2 * o}" height="${p.h + 2 * o}" fill="none" stroke="${FLAT_SEAM_COLOR}" stroke-width="${s}" shape-rendering="crispEdges"/>`;
  }).join('');
}

const vec = (v: V) => new THREE.Vector3(v[0], v[1], v[2]);

/** The face panel a surface normal belongs to (the closest of the six axes). */
export function faceOfNormal(normal: THREE.Vector3): FlatFace {
  let best: FlatFace = 'U', score = -Infinity;
  for (const face of FLAT_ORDER) {
    const s = normal.dot(vec(FLAT_FACES[face].dir));
    if (s > score + 1e-9) { best = face; score = s; }
  }
  return best;
}

/** Where a world point appears in the cross when seen straight on from `face` (orthographic: depth along the face axis is dropped). */
export function netPoint(layout: FlatLayout, face: FlatFace, point: THREE.Vector3): {x: number; y: number} {
  const panel = layout.panels[face], f = FLAT_FACES[face];
  return {
    x: panel.x + panel.w / 2 + layout.scale * point.dot(vec(f.right)),
    y: panel.y + panel.h / 2 - layout.scale * point.dot(vec(f.up)),
  };
}

/** The orthographic camera of one panel: its rectangle exactly, so nothing draws into a neighbour. */
export function panelCamera(layout: FlatLayout, face: FlatFace, distance = 20): THREE.OrthographicCamera {
  const panel = layout.panels[face], f = FLAT_FACES[face];
  const hx = panel.w / 2 / layout.scale, hy = panel.h / 2 / layout.scale;
  const camera = new THREE.OrthographicCamera(-hx, hx, hy, -hy, 0.1, distance * 2);
  camera.position.copy(vec(f.dir)).multiplyScalar(distance);
  camera.up.copy(vec(f.up));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}

// ---- analytics on the net ----

/** One place a slot's arrows can attach: a point on the outside of the puzzle and its outward normal (`offset`: cardinal spacing in units). */
export type FlatAnchor = {readonly point: THREE.Vector3; readonly normal: THREE.Vector3; readonly offset?: number};
/** Every exposed anchor of a slot, and the piece id that focus uses for it (null for a cell no piece calls home). */
export type FlatSlot = {readonly id: string | null; readonly anchors: readonly FlatAnchor[]};
type Cycle = {readonly orbit: string; readonly cycle: readonly number[]; readonly open?: true};
type P = {x: number; y: number};

const OFFSET = 0.27;
const CARDINALS: readonly P[] = [{x: 0, y: -1}, {x: 1, y: 0}, {x: 0, y: 1}, {x: -1, y: 0}];

/** A gentle 2D arc from `a` to `b` (net px), bowed to the left of the direction of travel. */
export function netArc(a: P, b: P, samples = 24): THREE.Vector3[] {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  // a short hop (a block shifting by half a cubie) bows out further, so the shaft between its 11px arrowheads stays visible
  const bow = Math.min(Math.max(0.22 * len, 36 - len), 60);
  const c = {x: (a.x + b.x) / 2 + (len ? (dy / len) * bow : 0), y: (a.y + b.y) / 2 - (len ? (dx / len) * bow : 0)};
  return Array.from({length: samples + 1}, (_, i) => {
    const t = i / samples, s = 1 - t;
    return new THREE.Vector3(s * s * a.x + 2 * s * t * c.x + t * t * b.x, s * s * a.y + 2 * s * t * c.y + t * t * b.y, 0);
  });
}

/**
 * Cycle arrows in net pixels. Each slot is drawn on one of its stickers: the face most of the cycle shares, so a cycle on one face stays on
 * that face and a cycle around a slice runs panel to panel. A 2-cycle is one double-headed arc; longer cycles and open paths leave and enter
 * each sticker at different cardinal offsets (toward the next and previous slot), as in cube view.
 */
export function netCycleItems(
  cycles: readonly Cycle[],
  slotOf: (orbit: string, slot: number) => FlatSlot | null,
  focus: ReadonlySet<string>,
  layout: FlatLayout,
): OverlayItem[] {
  const items: OverlayItem[] = [];
  for (const {orbit, cycle, open} of cycles) {
    if (cycle.length < 2) continue;
    const slots = cycle.map(s => slotOf(orbit, s));
    if (slots.some(s => !s || s.anchors.length === 0)) continue;
    const count = new Map<FlatFace, number>();
    for (const slot of slots) for (const face of new Set(slot!.anchors.map(a => faceOfNormal(a.normal)))) count.set(face, (count.get(face) ?? 0) + 1);
    // every candidate with its panel, net point and depth along its face; one that another anchor of the cycle covers straight on (same
    // face, same spot, further out) is hidden in that panel: an exposed inner face, or a footprint lying under another
    const candidates = slots.map(slot => slot!.anchors.map(anchor => {
      const face = faceOfNormal(anchor.normal);
      return {anchor, face, p: netPoint(layout, face, anchor.point), depth: anchor.point.dot(vec(FLAT_FACES[face].dir))};
    }));
    const all = candidates.flat();
    const near = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y) < 0.15 * layout.scale;
    const rank = (c: (typeof all)[number]) => [
      all.some(o => o !== c && o.face === c.face && near(o.p, c.p) && o.depth > c.depth + 1e-3) ? 1 : 0,
      -count.get(c.face)!,
      FLAT_ORDER.indexOf(c.face),
    ];
    const order = (a: (typeof all)[number], b: (typeof all)[number]) => {
      const ra = rank(a), rb = rank(b);
      return ra[0]! - rb[0]! || ra[1]! - rb[1]! || ra[2]! - rb[2]!;
    };
    // each slot takes its best candidate that does not land on a point already taken (a piece turned in place, or a block whose new
    // footprint shares a face centre with its old one, would otherwise give a zero-length arrow); slots with the fewest candidates choose
    // first, so a slot whose only anchor lies under another's is not left without a spot of its own
    const taken: P[] = [];
    const centers: {p: P; offset: number}[] = new Array(candidates.length);
    for (const i of candidates.map((_, i) => i).sort((a, b) => candidates[a]!.length - candidates[b]!.length || a - b)) {
      const sorted = [...candidates[i]!].sort(order);
      const pick = sorted.find(c => !taken.some(t => near(t, c.p))) ?? sorted[0]!;
      taken.push(pick.p);
      centers[i] = {p: pick.p, offset: (pick.anchor.offset ?? OFFSET) * layout.scale};
    }
    const n = cycle.length, closed = !open, swap = closed && n === 2;
    let arcs: THREE.Vector3[][];
    // the last resort when two stickers still share a spot: a short hop across it, so no arrow ever collapses to nothing
    const route = (from: P, to: P): THREE.Vector3[] => {
      if (!near(from, to)) return netArc(from, to);
      const o = OFFSET * layout.scale;
      return netArc({x: from.x - o, y: from.y}, {x: from.x + o, y: from.y});
    };
    if (swap) arcs = [route(centers[0]!.p, centers[1]!.p)];
    else {
      const ends = centers.map((c, i) => {
        const pick = (to: P, not?: P) => {
          const v = {x: to.x - c.p.x, y: to.y - c.p.y};
          let best = CARDINALS[0]!, score = -Infinity;
          for (const d of CARDINALS) {
            if (not && d.x === not.x && d.y === not.y) continue;
            const s = d.x * v.x + d.y * v.y;
            if (s > score) { best = d; score = s; }
          }
          return best;
        };
        const hasNext = closed || i < n - 1, hasPrev = closed || i > 0;
        const out = hasNext ? pick(centers[(i + 1) % n]!.p) : undefined;
        const into = hasPrev ? pick(centers[(i - 1 + n) % n]!.p, out) : undefined;
        const at = (d: P | undefined) => (d ? {x: c.p.x + d.x * c.offset, y: c.p.y + d.y * c.offset} : c.p);
        return {out: at(out), into: at(into)};
      });
      // the cardinal offsets can bring two distinct stickers' endpoints onto one spot (neighbours exactly two offsets apart): such an arrow
      // runs between the sticker centres instead, which the slot choice above keeps apart
      arcs = Array.from({length: closed ? n : n - 1}, (_, i) => {
        const from = ends[i]!.out, to = ends[(i + 1) % n]!.into;
        return near(from, to) ? route(centers[i]!.p, centers[(i + 1) % n]!.p) : netArc(from, to);
      });
    }
    const ids = slots.flatMap(s => (s!.id ? [s!.id] : []));
    items.push({kind: 'cycle', orbit: orbit as never, cycle, ids: ids as never, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap});
  }
  return items;
}

/**
 * A corner twist seen straight on lands on the panel's corner, half outside it: redraw it as a 250° arc around the corner sticker (the
 * nearest point half a unit inside the panel), turning the same way as the projected mark.
 */
function twistOnPanel(points: readonly P[], panel: FlatPanel, scale: number): THREE.Vector3[] {
  const mean = points.reduce((m, p) => ({x: m.x + p.x / points.length, y: m.y + p.y / points.length}), {x: 0, y: 0});
  const inset = Math.min(0.5 * scale, panel.w / 2, panel.h / 2);
  const c = {x: Math.min(Math.max(mean.x, panel.x + inset), panel.x + panel.w - inset), y: Math.min(Math.max(mean.y, panel.y + inset), panel.y + panel.h - inset)};
  let area = 0;
  // winding of the closed polygon (the open arc plus its closing chord), so the sign does not depend on where the panel sits
  for (let i = 0; i < points.length; i++) { const a = points[i]!, b = points[(i + 1) % points.length]!; area += a.x * b.y - b.x * a.y; }
  const r = 0.28 * scale, [from, to] = area > 0 ? [-200, 50] : [230, -20];
  return Array.from({length: 31}, (_, i) => {
    const a = ((from + ((to - from) * i) / 30) * Math.PI) / 180;
    return new THREE.Vector3(c.x + r * Math.cos(a), c.y + r * Math.sin(a), 0);
  });
}

/**
 * Orientation marks on the net: the puzzle's own marks as seen straight on from each face, each kept once on the face it points at most,
 * and flattened onto that panel (corner twists are re-centred on their sticker).
 */
export function netMarkItems(marks: (camera: THREE.Vector3) => readonly OverlayItem[], layout: FlatLayout): OverlayItem[] {
  const best = new Map<string, {score: number; face: FlatFace; item: OverlayItem}>();
  for (const face of FLAT_ORDER) {
    const dir = vec(FLAT_FACES[face].dir);
    for (const item of marks(dir.clone().multiplyScalar(1000))) {
      if (item.kind === 'cycle') continue;
      const mean = new THREE.Vector3();
      let k = 0;
      for (const arc of item.arcs) for (const p of arc) { mean.add(p); k++; }
      const score = k && mean.lengthSq() > 1e-12 ? mean.normalize().dot(dir) : 0;
      const key = `${item.kind}:${item.id}`;
      const prev = best.get(key);
      if (!prev || score > prev.score + 1e-6) best.set(key, {score, face, item});
    }
  }
  return [...best.values()].map(({face, item}) => {
    const arcs = item.arcs.map(arc => arc.map(p => netPoint(layout, face, p)));
    return {
      ...item,
      arcs: item.kind === 'twist' ? arcs.map(arc => twistOnPanel(arc, layout.panels[face], layout.scale)) : arcs.map(arc => arc.map(q => new THREE.Vector3(q.x, q.y, 0))),
    };
  });
}

// ---- the live view ----

/** What cube view hands the flat view on every frame it draws. */
export type FlatFrame = {
  readonly scene: THREE.Scene;
  /** selection helpers drawn without depth (they would show through the puzzle from the far side): hidden while the net is drawn */
  readonly helpers: readonly THREE.Object3D[];
  readonly turning: boolean;
  readonly stale: boolean;
  /** the furthest the puzzle can reach along each axis in any resting state, when that exceeds the solved shape (a shape-shifting puzzle): the net is sized for it from the first frame */
  readonly maxHalf?: V;
  /** null unless the analytics overlay is showing in cube view */
  readonly analytics: null | {
    readonly cycles: readonly Cycle[];
    readonly focus: ReadonlySet<string>;
    readonly selected: string | null;
    /** the cube view's orientation marks (no cycles) seen from `camera` */
    readonly marks: (camera: THREE.Vector3) => readonly OverlayItem[];
    readonly slot?: (orbit: string, slot: number) => FlatSlot | null;
    /** changes whenever the analysis does */
    readonly key: object;
  };
};
export type FlatSource = {setFlatListener(listener: ((frame: FlatFrame) => void) | null): void};

export const isFlatSource = (value: unknown): value is FlatSource =>
  typeof value === 'object' && value !== null && typeof (value as FlatSource).setFlatListener === 'function';

/** Largest height of the cross; on wide columns it is centred instead of growing further. */
const MAX_HEIGHT = 420;

/** a reach rounded up to 1e-4, the same way for measured and declared bounds, so a declared bound never loses to the measurement of the same shape */
const quantize = (reach: number) => Math.ceil(reach * 1e4 - 1e-6) / 1e4;

export class FlatView {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: SVGSVGElement;
  private readonly seams: SVGSVGElement;
  private readonly container: HTMLElement;
  private readonly source: FlatSource;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly resizeObserver: ResizeObserver | undefined;
  /** the furthest the puzzle has reached along each axis at rest: panels only grow, so the cross never jitters */
  private half: [number, number, number] = [0, 0, 0];
  private layout: FlatLayout | null = null;
  private cameras = new Map<FlatFace, THREE.OrthographicCamera>();
  private last: FlatFrame | null = null;
  private overlayCache: {key: object; focus: string; selected: string | null; layout: FlatLayout; svg: string} | null = null;
  private width = 0;
  private disposed = false;
  /** a redraw the resize observer asked for, run on the next frame so the observer never resizes its own target inside its callback */
  private resizeFrame = 0;

  constructor(container: HTMLElement, source: FlatSource, options: {pixelRatio?: number} = {}) {
    this.container = container;
    this.source = source;
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    this.canvas = document.createElement('canvas');
    this.canvas.dataset.furl = 'flat';
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
    this.seams = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.seams.dataset.furl = 'flat-seams';
    this.seams.setAttribute('aria-hidden', 'true');
    this.seams.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
    this.overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.overlay.dataset.furl = 'flat-overlay';
    this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
    // the canvas joins the page only once its WebGL context exists: a failed allocation leaves the container untouched
    this.renderer = new THREE.WebGLRenderer({canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true});
    container.append(this.canvas, this.seams, this.overlay);
    this.renderer.setPixelRatio(options.pixelRatio ?? Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeFrame || this.disposed) return;
        this.resizeFrame = requestAnimationFrame(() => {
          this.resizeFrame = 0;
          if (this.container.clientWidth !== this.width && this.last) this.draw(this.last);
        });
      });
      this.resizeObserver.observe(container);
    }
    source.setFlatListener(frame => this.draw(frame));
  }

  getLayout(): FlatLayout | null { return this.layout; }

  /** Grows the reach to cover every piece body of the scene (bodies carry their piece id). */
  private grow(scene: THREE.Scene) {
    const box = new THREE.Box3();
    scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.userData.id !== undefined) box.expandByObject(o); });
    if (box.isEmpty()) return;
    for (let a = 0; a < 3; a++) {
      const reach = quantize(Math.max(-box.min.getComponent(a), box.max.getComponent(a)));
      if (reach > this.half[a]! + 1e-9) this.half[a] = reach;
    }
  }

  private relayout() {
    const width = Math.max(1, this.container.clientWidth);
    const layout = flatLayout(this.half, width, MAX_HEIGHT);
    const prev = this.layout;
    if (prev && prev.width === layout.width && prev.height === layout.height && prev.scale === layout.scale
      && FLAT_ORDER.every(f => ['x', 'y', 'w', 'h'].every(k => prev.panels[f][k as 'x'] === layout.panels[f][k as 'x']))) return;
    this.layout = layout;
    this.width = width;
    this.container.style.height = `${layout.height}px`;
    // panel rectangles in CSS px, for inspection by tests and assistive tooling (never read by the app)
    this.container.dataset.panels = JSON.stringify(layout.panels);
    this.renderer.setSize(layout.width, layout.height, false);
    this.overlay.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    this.seams.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    this.seams.innerHTML = seamsSvg(layout);
    this.cameras = new Map(FLAT_ORDER.map(face => [face, panelCamera(layout, face)]));
    this.overlayCache = null;
  }

  private draw(frame: FlatFrame) {
    if (this.disposed) return;
    this.last = frame;
    if (frame.maxHalf) for (let a = 0; a < 3; a++) this.half[a] = Math.max(this.half[a]!, quantize(frame.maxHalf[a]!));
    if (!frame.turning || this.half[0] === 0) this.grow(frame.scene);
    this.relayout();
    const layout = this.layout!;
    const r = this.renderer;
    r.setScissorTest(false);
    r.clear(true, true, true);
    r.setScissorTest(true);
    const shown = frame.helpers.map(h => h.visible);
    for (const h of frame.helpers) h.visible = false;
    for (const face of FLAT_ORDER) {
      const p = layout.panels[face], y = layout.height - p.y - p.h;
      r.setViewport(p.x, y, p.w, p.h);
      r.setScissor(p.x, y, p.w, p.h);
      r.clearDepth();
      r.render(frame.scene, this.cameras.get(face)!);
    }
    frame.helpers.forEach((h, i) => { h.visible = shown[i]!; });
    r.setScissorTest(false);
    this.container.dataset.stale = String(frame.stale);
    this.container.dataset.turning = String(frame.turning);
    this.canvas.style.opacity = this.seams.style.opacity = this.overlay.style.opacity = frame.stale ? '0.38' : '';
    this.drawOverlay(frame, layout);
  }

  private drawOverlay(frame: FlatFrame, layout: FlatLayout) {
    const a = frame.analytics;
    if (!a) { this.overlay.innerHTML = ''; this.overlayCache = null; return; }
    const focus = [...a.focus].sort().join(',');
    const c = this.overlayCache;
    if (c && c.key === a.key && c.focus === focus && c.selected === a.selected && c.layout === layout) return;
    const cycles = a.slot ? netCycleItems(a.cycles, a.slot, a.focus, layout) : [];
    const items = filterOverlayForSelection([...cycles, ...netMarkItems(a.marks, layout)], a.selected, a.focus);
    const svg = itemsToSvg(items, p => ({x: p.x, y: p.y}));
    this.overlay.innerHTML = svg;
    this.overlayCache = {key: a.key, focus, selected: a.selected, layout, svg};
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.source.setFlatListener(null);
    this.resizeObserver?.disconnect();
    if (this.resizeFrame) cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = 0;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.seams.remove();
    this.overlay.remove();
  }
}

/**
 * A flat view of `renderer`'s scene in `container`, or null when that renderer cannot share its scene or WebGL refuses a second context.
 * Never throws: the flat view is an extra, cube view and the composer must keep working without it.
 */
export function createFlatView(container: HTMLElement, renderer: unknown): FlatView | null {
  if (!isFlatSource(renderer)) return null;
  try {
    return new FlatView(container, renderer);
  } catch {
    container.dataset.unavailable = 'true';
    return null;
  }
}
