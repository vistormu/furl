// Three.js 26-piece cube: rigid layer-turn animation, independent camera orbit, piece picking and the analytics overlay.
import * as THREE from 'three';
import {applyMove, PIECES_3X3, SOLVED_3X3, type CubeState3x3, type Move, type PieceId} from '../domain/index.ts';
import {activeFocusId, computeOverlay, fadeOpacity, focusSet, type AnalyticsOverlayState} from './analytics.ts';
import {itemsToSvg, labelsToSvg, projector} from './overlay.ts';
import {centerUp, clampProgress, computePiecePoses, normalOf, slotPosition, type TurnPose} from './poses.ts';

/** Sticker colors: yellow up, blue front, red right, white down, green back, orange left. */
export const STICKER_COLORS: Readonly<Record<string, number>> = {U: 0xf4cf1e, F: 0x2d6fd0, R: 0xcc3d36, D: 0xf4f2ea, B: 0x2a9a57, L: 0xec8b2a};
const BODY_COLOR = 0x1b1d23, GRID_COLOR = 0x08090b;

/** A turn applied to `from`, shown at `progress` in [0, 1] (clamped). */
export type TurnAnimation = {readonly from: CubeState3x3; readonly move: Move; readonly progress: number};

export type CubeRendererOptions = {
  /** element the renderer fills; it is made `position: relative` when static */
  readonly container: HTMLElement;
  readonly state?: CubeState3x3;
  /** pointer is over a piece (mouse) or null when it leaves; never changes puzzle state */
  readonly onHoverPiece?: (id: PieceId | null) => void;
  /** a tap or click selected a piece, or null when it cleared the selection */
  readonly onSelectPiece?: (id: PieceId | null) => void;
  readonly pixelRatio?: number;
};

type PieceView = {
  readonly id: PieceId;
  readonly group: THREE.Group;
  readonly body: THREE.Mesh;
  readonly outline: THREE.LineSegments;
  readonly materials: readonly THREE.Material[];
};

const DRAG_THRESHOLD = 5;
const INITIAL_CAMERA = new THREE.Vector3(6.2, 5.2, 7.4);

export class CubeRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: SVGSVGElement;
  private readonly container: HTMLElement;
  private readonly options: CubeRendererOptions;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  private readonly pieces = new Map<PieceId, PieceView>();
  private readonly solvedOutline: THREE.LineSegments;
  private readonly disposables: {dispose(): void}[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver | undefined;
  private state: CubeState3x3;
  private turn: TurnAnimation | null = null;
  private analytics: AnalyticsOverlayState | null = null;
  private labels = new Map<PieceId, string>();
  private hovered: PieceId | null = null;
  private selected: PieceId | null = null;
  private stale = false;
  private width = 1;
  private height = 1;
  private frame = 0;
  private disposed = false;
  private animation: {start: number; duration: number; move: Move; from: CubeState3x3; done: (completed: boolean) => void} | null = null;
  private pointer: {id: number; x: number; y: number; lastX: number; lastY: number; dragged: boolean} | null = null;
  private readonly cleanup: (() => void)[] = [];

  constructor(options: CubeRendererOptions) {
    this.options = options;
    this.container = options.container;
    this.state = options.state ?? SOLVED_3X3;
    if (getComputedStyle(this.container).position === 'static') this.container.style.position = 'relative';

    this.canvas = document.createElement('canvas');
    this.canvas.dataset.furl = 'cube';
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
    this.overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.overlay.dataset.furl = 'overlay';
    this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
    this.container.append(this.canvas, this.overlay);

    this.renderer = new THREE.WebGLRenderer({canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true});
    this.renderer.setPixelRatio(options.pixelRatio ?? Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);

    this.camera.position.copy(INITIAL_CAMERA);
    this.camera.lookAt(0, 0, 0);

    const box = this.track(new THREE.BoxGeometry(1, 1, 1));
    const gridEdges = this.track(new THREE.EdgesGeometry(box));
    const outlineEdges = this.track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)));
    const sticker = this.track(new THREE.PlaneGeometry(0.86, 0.86));
    for (const info of PIECES_3X3) {
      const group = new THREE.Group();
      const materials: THREE.Material[] = [];
      // premultiplied output + replace blending when faded, so overlapping plastic and stickers read as one uniform 0.26 layer
      const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(this.track(m)); return m; };
      const body = new THREE.Mesh(box, material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})));
      body.userData.id = info.id;
      group.add(body, new THREE.LineSegments(gridEdges, material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));
      for (const face of info.faces) {
        const n = normalOf(face);
        const plane = new THREE.Mesh(sticker, material(new THREE.MeshBasicMaterial({color: STICKER_COLORS[face]!, side: THREE.FrontSide})));
        plane.position.copy(n).multiplyScalar(0.502);
        plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        group.add(plane);
        if (info.kind === 'center') {
          // subtle orientation marker: an arrow pointing along the center's up direction
          const up = centerUp(face), right = new THREE.Vector3().crossVectors(up, n), o = n.clone().multiplyScalar(0.506);
          const tip = o.clone().addScaledVector(up, 0.24);
          const points = [o.clone().addScaledVector(up, -0.14), tip, tip, o.clone().addScaledVector(up, 0.11).addScaledVector(right, 0.09), tip, o.clone().addScaledVector(up, 0.11).addScaledVector(right, -0.09)];
          group.add(new THREE.LineSegments(this.track(new THREE.BufferGeometry().setFromPoints(points)), material(new THREE.LineBasicMaterial({color: 0x15171c}))));
        }
      }
      const outline = new THREE.LineSegments(outlineEdges, this.track(new THREE.LineBasicMaterial({color: 0xffffff})));
      outline.visible = false;
      group.add(outline);
      this.scene.add(group);
      this.pieces.set(info.id, {id: info.id, group, body, outline, materials});
    }
    this.solvedOutline = new THREE.LineSegments(outlineEdges, this.track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
    this.solvedOutline.visible = false;
    this.scene.add(this.solvedOutline);

    this.listen(this.canvas, 'pointerdown', e => this.onPointerDown(e as PointerEvent));
    this.listen(this.canvas, 'pointermove', e => this.onPointerMove(e as PointerEvent));
    this.listen(this.canvas, 'pointerup', e => this.onPointerUp(e as PointerEvent));
    this.listen(this.canvas, 'pointercancel', e => this.onPointerCancel(e as PointerEvent));
    this.listen(this.canvas, 'pointerleave', () => { if (!this.pointer) this.setHover(null); });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }
    this.resize();
  }

  // ---- state and animation ------------------------------------------------

  /** Shows `state` at rest, cancelling any running animation. The state is authoritative; meshes are only a view of it. */
  setState(state: CubeState3x3): void {
    this.endAnimation(false);
    this.state = state;
    this.turn = null;
    this.invalidate();
  }
  getState(): CubeState3x3 { return this.state; }

  /** Shows a turn frozen at `turn.progress` (clamped), or clears it with null. Use for scrubbing. */
  setTurn(turn: TurnAnimation | null): void {
    this.endAnimation(false);
    this.turn = turn;
    this.invalidate();
  }

  /** Plays one rigid layer turn from `from` and settles on the exact Bend endpoint. Resolves true when it completed, false if cancelled. */
  animateTurn(from: CubeState3x3, move: Move, durationMs = 300): Promise<boolean> {
    this.endAnimation(false);
    this.state = from;
    return new Promise(resolve => {
      this.animation = {start: performance.now(), duration: Math.max(0, durationMs), move, from, done: resolve};
      this.turn = {from, move, progress: 0};
      this.invalidate();
    });
  }

  private endAnimation(completed: boolean) {
    const a = this.animation;
    if (!a) return;
    this.animation = null;
    a.done(completed);
  }

  // ---- analytics, labels, selection --------------------------------------

  setAnalytics(overlay: AnalyticsOverlayState | null): void { this.analytics = overlay; this.invalidate(); }
  setPieceLabels(labels: ReadonlyMap<PieceId, string> | Readonly<Record<string, string>>): void {
    this.labels = labels instanceof Map ? new Map(labels) : new Map(Object.entries(labels) as [PieceId, string][]);
    this.invalidate();
  }
  setSelectedPiece(id: PieceId | null): void { this.selected = id; this.invalidate(); }
  getSelectedPiece(): PieceId | null { return this.selected; }
  /** dims the cube well in place (no layout shift) while the shown notation is out of date */
  setStale(stale: boolean): void {
    this.stale = stale;
    this.container.dataset.stale = String(stale);
    this.canvas.style.opacity = this.overlay.style.opacity = stale ? '0.38' : '';
  }
  /** pieces drawn at full strength: the hovered piece's cycle, else the selected piece's cycle; empty when nothing is focused */
  getFocusSet(): ReadonlySet<PieceId> {
    return this.analytics ? focusSet(this.analytics.analysis, activeFocusId(this.selected, this.hovered)) : new Set();
  }
  getPieceOpacity(id: PieceId): number { return fadeOpacity(id, this.getFocusSet()); }

  // ---- camera and picking -------------------------------------------------

  getCameraPosition(): THREE.Vector3 { return this.camera.position.clone(); }
  setCameraPosition(position: THREE.Vector3): void {
    this.camera.position.copy(position);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.invalidate();
  }
  resetCamera(): void { this.setCameraPosition(INITIAL_CAMERA); }
  /** orbits the camera by screen-space pixels; puzzle state is untouched */
  orbit(dx: number, dy: number): void {
    const scale = 0.009;
    const p = this.camera.position;
    const yaw = new THREE.Quaternion().setFromAxisAngle(this.camera.up.clone().normalize(), -dx * scale);
    p.applyQuaternion(yaw);
    const right = new THREE.Vector3().crossVectors(this.camera.up, p).normalize();
    const pitch = new THREE.Quaternion().setFromAxisAngle(right, -dy * scale);
    p.applyQuaternion(pitch);
    this.camera.up.applyQuaternion(pitch).normalize();
    this.camera.lookAt(0, 0, 0);
    this.invalidate();
  }

  /** Stable id of the piece under a client coordinate, or null. */
  pickPiece(clientX: number, clientY: number): PieceId | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.syncScene();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects([...this.pieces.values()].map(p => p.body), false)[0];
    return (hit?.object.userData.id as PieceId | undefined) ?? null;
  }

  /** current rendered transform of a piece, for inspection */
  getPieceTransform(id: PieceId): {position: [number, number, number]; quaternion: [number, number, number, number]} {
    this.syncScene();
    const g = this.pieces.get(id)!.group;
    return {position: g.position.toArray(), quaternion: g.quaternion.toArray() as [number, number, number, number]};
  }

  // ---- rendering ---------------------------------------------------------

  resize(): void {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the whole cube in view on narrow viewports
    this.camera.fov = w >= h ? 34 : (2 * Math.atan(Math.tan(17 * Math.PI / 180) * h / w) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.invalidate();
  }

  private invalidate() {
    if (this.disposed || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.tick(); });
  }

  private tick() {
    const a = this.animation;
    if (a) {
      const raw = a.duration === 0 ? 1 : (performance.now() - a.start) / a.duration;
      const progress = clampProgress(raw);
      if (progress >= 1) {
        this.animation = null;
        this.state = applyMove(a.from, a.move);
        this.turn = null;
        this.renderNow();
        a.done(true);
        return;
      }
      this.turn = {from: a.from, move: a.move, progress: progress * progress * (3 - 2 * progress)};
      this.renderNow();
      this.invalidate();
      return;
    }
    this.renderNow();
  }

  private syncScene() {
    const turn: TurnPose | undefined = this.turn ?? undefined;
    const poses = computePiecePoses(this.turn ? this.turn.from : this.state, turn);
    for (const [id, pose] of poses) {
      const view = this.pieces.get(id)!;
      view.group.position.copy(pose.position);
      view.group.quaternion.copy(pose.quaternion);
    }
    this.scene.updateMatrixWorld(true);
  }

  /** Draws one frame synchronously (also refreshes the SVG overlay). */
  renderNow(): void {
    if (this.disposed) return;
    this.syncScene();
    const focus = this.getFocusSet();
    for (const view of this.pieces.values()) {
      const opacity = fadeOpacity(view.id, focus);
      for (const material of view.materials) {
        const faded = opacity < 1;
        material.transparent = faded;
        material.opacity = opacity;
        material.depthWrite = !faded;
        material.blending = faded ? THREE.CustomBlending : THREE.NormalBlending;
        material.blendEquation = THREE.AddEquation;
        material.blendSrc = material.blendSrcAlpha = THREE.OneFactor;
        material.blendDst = material.blendDstAlpha = THREE.ZeroFactor;
      }
      view.outline.visible = view.id === this.selected;
    }
    const selected = this.selected ? this.pieces.get(this.selected) : undefined;
    this.solvedOutline.visible = !!selected;
    if (this.selected) {
      const info = PIECES_3X3.find(p => p.id === this.selected)!;
      this.solvedOutline.position.copy(slotPosition(info.orbit, info.index));
    }
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(focus);
  }

  private drawOverlay(focus: ReadonlySet<PieceId>) {
    const project = projector(this.camera, this.width, this.height);
    const camera = this.camera.position;
    const shown: CubeState3x3 = this.turn && this.turn.progress >= 1 ? applyMove(this.turn.from, this.turn.move) : this.turn ? this.turn.from : this.state;
    let svg = '';
    if (this.analytics && !this.turn) svg += itemsToSvg(computeOverlay(this.analytics.analysis, focus, camera), project);
    if (this.labels.size > 0) svg += labelsToSvg(shown, this.labels, camera, project);
    this.overlay.innerHTML = svg;
  }

  // ---- pointer input -----------------------------------------------------

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler);
    this.cleanup.push(() => target.removeEventListener(type, handler));
  }

  private setHover(id: PieceId | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.options.onHoverPiece?.(id);
    this.invalidate();
  }

  private onPointerDown(e: PointerEvent) {
    if (this.pointer || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointer = {id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, dragged: false};
    this.canvas.setPointerCapture?.(e.pointerId);
  }

  private onPointerMove(e: PointerEvent) {
    const p = this.pointer;
    if (!p) {
      if (e.pointerType === 'mouse') this.setHover(this.pickPiece(e.clientX, e.clientY));
      return;
    }
    if (e.pointerId !== p.id) return;
    if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD) {
      p.dragged = true;
      this.canvas.style.cursor = 'grabbing';
      this.setHover(null);
    }
    if (p.dragged) this.orbit(e.clientX - p.lastX, e.clientY - p.lastY);
    p.lastX = e.clientX; p.lastY = e.clientY;
  }

  private onPointerUp(e: PointerEvent) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.pointer = null;
    this.canvas.style.cursor = 'grab';
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (p.dragged) return;
    const hit = this.pickPiece(e.clientX, e.clientY);
    // tapping the selected piece or empty space clears the selection
    this.selected = hit === this.selected ? null : hit;
    this.options.onSelectPiece?.(this.selected);
    this.invalidate();
  }

  private onPointerCancel(e: PointerEvent) {
    if (this.pointer?.id !== e.pointerId) return;
    this.pointer = null;
    this.canvas.style.cursor = 'grab';
  }

  // ---- lifecycle ---------------------------------------------------------

  /** Releases the WebGL context, geometries, materials, DOM nodes and listeners. */
  dispose(): void {
    if (this.disposed) return;
    this.endAnimation(false);
    this.disposed = true;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    for (const undo of this.cleanup) undo();
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.overlay.remove();
  }

  private track<T extends {dispose(): void}>(item: T): T { this.disposables.push(item); return item; }
}

export function createCubeRenderer(options: CubeRendererOptions): CubeRenderer { return new CubeRenderer(options); }
