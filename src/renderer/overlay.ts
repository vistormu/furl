// Projects overlay items to crisp SVG: white halo under every stroke, #4E6294 core dimmed, #1A1A2E core focused.
import * as THREE from 'three';
import {PIECE_BY_ID, type CubeState3x3, type PieceId} from '../domain/index.ts';
import {COLOR_DIM, COLOR_FOCUS, COLOR_HALO, currentSlot, type OverlayItem} from './analytics.ts';
import {slotLabel, slotPosition, normalOf} from './poses.ts';

type P = {x: number; y: number};
const f = (n: number) => n.toFixed(2);

export function projector(camera: THREE.Camera, width: number, height: number) {
  return (point: THREE.Vector3): P => {
    const v = point.clone().project(camera);
    return {x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height};
  };
}

/** Trims `distance` px off the end of a polyline; returns the trimmed line and the unit direction at the tip. */
function trim(points: P[], distance: number, fromStart = false): {line: P[]; tip: P; dir: P} {
  const pts = fromStart ? [...points].reverse() : [...points];
  const tip = pts[pts.length - 1]!;
  let left = distance;
  let i = pts.length - 1;
  let last = tip;
  while (i > 0 && left > 0) {
    const a = pts[i - 1]!;
    const d = Math.hypot(last.x - a.x, last.y - a.y);
    if (d >= left) { last = {x: last.x + (a.x - last.x) * left / d, y: last.y + (a.y - last.y) * left / d}; left = 0; break; }
    left -= d; last = a; i--;
  }
  const len = Math.hypot(tip.x - last.x, tip.y - last.y) || 1;
  const dir = {x: (tip.x - last.x) / len, y: (tip.y - last.y) / len};
  const line = [...pts.slice(0, Math.max(i, 1)), last];
  return {line: fromStart ? line.reverse() : line, tip, dir};
}

const poly = (points: P[]) => points.map(p => `${f(p.x)},${f(p.y)}`).join(' ');
const HEAD = 11;

function head(tip: P, dir: P, core: string) {
  const bx = tip.x - dir.x * HEAD, by = tip.y - dir.y * HEAD;
  const pts = `${f(tip.x)},${f(tip.y)} ${f(bx - dir.y * 4.6)},${f(by + dir.x * 4.6)} ${f(bx + dir.y * 4.6)},${f(by - dir.x * 4.6)}`;
  return `<polygon points="${pts}" fill="${COLOR_HALO}" stroke="${COLOR_HALO}" stroke-width="4" stroke-linejoin="miter"/><polygon points="${pts}" fill="${core}"/>`;
}

function stroke(points: P[], core: string, width = 2.6, opacity = 1) {
  const d = poly(points);
  return `<polyline points="${d}" fill="none" stroke="${COLOR_HALO}" stroke-width="${width + 3.4}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<polyline points="${d}" fill="none" stroke="${core}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
}

function arrow(points: P[], core: string, both = false) {
  let line = points, out = '';
  const end = trim(line, HEAD * 0.8);
  line = end.line;
  out += head(end.tip, end.dir, core);
  if (both) {
    const start = trim(line, HEAD * 0.8, true);
    line = start.line;
    out += head(start.tip, start.dir, core);
  }
  return stroke(line, core) + out;
}

export function itemsToSvg(items: readonly OverlayItem[], project: (p: THREE.Vector3) => P): string {
  // dimmed first so the focused item is always on top
  return [...items].sort((a, b) => Number(a.focused) - Number(b.focused)).map(item => {
    const core = item.focused ? COLOR_FOCUS : COLOR_DIM;
    const attrs = `data-kind="${item.kind}" data-focused="${item.focused}"`;
    if (item.kind === 'cycle') {
      const body = item.arcs.map(arc => {
        const pts = arc.map(project);
        const o = pts[0]!;
        return arrow(pts, core) + `<circle cx="${f(o.x)}" cy="${f(o.y)}" r="5.2" fill="${COLOR_HALO}"/><circle cx="${f(o.x)}" cy="${f(o.y)}" r="3.3" fill="${core}"/>`;
      }).join('');
      return `<g ${attrs} data-orbit="${item.orbit}" data-cycle="${item.cycle.join(',')}">${body}</g>`;
    }
    const pointers = item.pointers.map(p => {
      const a = project(p.from), b = project(p.to);
      return stroke([a, b], core, p.current ? 2.4 : 1.6, p.current ? 1 : 0.4).replace('<polyline', `<polyline data-pointer="${p.current ? 'current' : 'original'}"`);
    }).join('');
    const arcs = item.arcs.map(arc => arrow(arc.map(project), core, item.doubleHeaded)).join('');
    return `<g ${attrs} data-piece="${item.id}" data-arcs="${item.arcs.length}">${pointers}${arcs}</g>`;
  }).join('');
}

/** User-assigned display labels, drawn on each labelled piece's sticker that most faces the camera. */
export function labelsToSvg(state: CubeState3x3, labels: ReadonlyMap<PieceId, string>, camera: THREE.Vector3, project: (p: THREE.Vector3) => P): string {
  let out = '';
  for (const [id, text] of labels) {
    const info = PIECE_BY_ID.get(id);
    if (!info || !text) continue;
    const slot = currentSlot(state, id);
    const center = slotPosition(info.orbit, slot);
    let best: THREE.Vector3 | null = null, score = 1e-6;
    for (const face of slotLabel(info.orbit, slot)) {
      const n = normalOf(face);
      const p = center.clone().addScaledVector(n, 0.5);
      const s = n.dot(camera.clone().sub(p));
      if (s > score) { score = s; best = p.addScaledVector(n, 0.02); }
    }
    if (!best) continue;
    const q = project(best);
    out += `<text data-kind="label" data-piece="${id}" x="${f(q.x)}" y="${f(q.y)}" text-anchor="middle" dominant-baseline="central" font-family="Arimo, Arial, sans-serif" font-size="18" font-weight="700" fill="${COLOR_FOCUS}" stroke="${COLOR_HALO}" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${text.replace(/[<>&"]/g, c => `&#${c.charCodeAt(0)};`)}</text>`;
  }
  return out;
}
