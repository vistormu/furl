// Three.js 26-piece cube: rigid layer-turn animation, independent camera orbit, piece picking and the analytics overlay.
import {validCameraPose} from './camera-pose.ts';
import * as THREE from 'three';
import {applyMove, PIECES_3X3, SOLVED_3X3, type CubeState3x3, type Move, type PieceId} from '../domain/index.ts';
import {CUBOID_STICKER_COLORS, type StickerColors} from '../domain/cuboid.ts';
import {activeFocusId, filterOverlayForSelection, computeOverlay, overlayVisible, fadeOpacity, focusSet, type AnalyticsOverlayState} from './analytics.ts';
import {CAMERA_DISTANCE, canonicalUp, nearestCanonicalPose, stepPose, type CameraPose, type CameraStep} from './camera.ts';
import type {FlatFrame, FlatSlot} from './flat.ts';
import {itemsToSvg, projector} from './overlay.ts';
import {centerUp, clampProgress, computePiecePoses, normalOf, slotLabel, slotPosition, type TurnPose} from './poses.ts';
import {parseSticker, stickerId, type StickerId} from './stickers.ts';
import {paintStickerColors} from './sticker-colors.ts';
import {onPaletteChanged} from '../domain/palette.ts';

/** Sticker colors: yellow up, blue front, red right, white down, green back, orange left. */
export const STICKER_COLORS = CUBOID_STICKER_COLORS;
const BODY_COLOR = 0x1a1a2e, GRID_COLOR = 0x1a1a2e;

/** A turn applied to `from`, shown at `progress` in [0, 1] (clamped). */
export type TurnAnimation = {readonly from: CubeState3x3; readonly move: Move; readonly progress: number};

export type CubeRendererOptions = {
  /** element the renderer fills; it is made `position: relative` when static */
  readonly container: HTMLElement;
  readonly state?: CubeState3x3;
  readonly stickerColors?: StickerColors;
  /** pointer is over a piece (mouse) or null when it leaves; never changes puzzle state */
  readonly onHoverPiece?: (id: PieceId | null) => void;
  /** a tap or click selected a piece, or null when it cleared the selection */
  readonly onSelectPiece?: (id: PieceId | null) => void;
  /** a tap or click selected a sticker (piece + face), or null when it cleared the selection */
  readonly onSelectSticker?: (id: StickerId | null) => void;
  readonly pixelRatio?: number;
};

type PieceView = {
  readonly id: PieceId;
  readonly group: THREE.Group;
  readonly body: THREE.Mesh;
  readonly outline: THREE.LineSegments;
  readonly materials: THREE.Material[];
  /** home face letter -> its sticker mesh */
  readonly stickers: Map<string, THREE.Mesh>;
  patches: THREE.Mesh[];
};

/** Physical paper label for a sticker: warm paper, dark border, Cousine ink glyph. */
const PATCH_PAPER = '#F7F2E4', PATCH_INK = '#1A1A2E';
function patchTexture(text: string): THREE.CanvasTexture {
  const size = 128, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PATCH_PAPER;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = PATCH_INK;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  const px = Math.max(30, Math.min(84, Math.floor(90 / Math.max(1, [...text].length * 0.62))));
  ctx.fillStyle = PATCH_INK;
  ctx.font = `700 ${px}px Cousine, "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const DRAG_THRESHOLD = 5;
const INITIAL_DIRECTION = new THREE.Vector3(1, 1, 1).normalize();
/** half the visible world height (landscape) or width (portrait) at the cube; parallel projection keeps faces untapered like the Figma frames */
const VIEW_HALF = 2.75;
const INITIAL_CAMERA = INITIAL_DIRECTION.clone().multiplyScalar(CAMERA_DISTANCE);
const SNAP_MS = 160;

export class CubeRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: SVGSVGElement;
  private readonly container: HTMLElement;
  private readonly options: CubeRendererOptions;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-VIEW_HALF, VIEW_HALF, VIEW_HALF, -VIEW_HALF, 0.1, 100);
  private readonly pieces = new Map<PieceId, PieceView>();
  private readonly solvedOutline: THREE.LineSegments;
  private readonly patchGeometry: THREE.PlaneGeometry;
  private readonly disposables: {dispose(): void}[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver | undefined;
  private state: CubeState3x3;
  private turn: TurnAnimation | null = null;
  private analytics: AnalyticsOverlayState | null = null;
  private playing = false;
  private labels = new Map<StickerId, string>();
  private hovered: PieceId | null = null;
  private selected: PieceId | null = null;
  private selectedSticker: StickerId | null = null;
  private readonly stickerOutline: THREE.LineLoop;
  private readonly patchTextures = new Map<string, THREE.CanvasTexture>();
  private cameraTween: {start: number; from: THREE.Quaternion; to: THREE.Quaternion; toPose: CameraPose} | null = null;
  private stale = false;
  private zoom = 1;
  private width = 1;
  private height = 1;
  private frame = 0;
  private disposed = false;
  /** this renderer's workspace overrides; a new global palette preset repaints every other face live */
  private stickerOverrides?: StickerColors;
  private readonly stopPalette = onPaletteChanged(() => this.setStickerColors(this.stickerOverrides));
  private animation: {start: number; duration: number; move: Move; from: CubeState3x3; done: (completed: boolean) => void} | null = null;
  private pointer: {id: number; x: number; y: number; lastX: number; lastY: number; dragged: boolean} | null = null;
  private readonly cleanup: (() => void)[] = [];
  private flatListener: ((frame: FlatFrame) => void) | null = null;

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

    this.patchGeometry = this.track(new THREE.PlaneGeometry(0.5, 0.5));
    const box = this.track(new THREE.BoxGeometry(1, 1, 1));
    const gridEdges = this.track(new THREE.EdgesGeometry(box));
    const outlineEdges = this.track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)));
    const sticker = this.track(new THREE.PlaneGeometry(0.95, 0.95));
    const tick = this.track(new THREE.PlaneGeometry(0.06, 0.2));
    for (const info of PIECES_3X3) {
      const group = new THREE.Group();
      const materials: THREE.Material[] = [];
      // premultiplied output + replace blending when faded, so overlapping plastic and stickers read as one uniform 0.26 layer
      const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(this.track(m)); return m; };
      const stickers = new Map<string, THREE.Mesh>();
      const body = new THREE.Mesh(box, material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})));
      body.userData.id = info.id;
      group.add(body, new THREE.LineSegments(gridEdges, material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));
      for (const face of info.faces) {
        const n = normalOf(face);
        const plane = new THREE.Mesh(sticker, material(new THREE.MeshBasicMaterial({color: STICKER_COLORS[face]!, side: THREE.FrontSide})));
        plane.position.copy(n).multiplyScalar(0.502);
        plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        group.add(plane);
        stickers.set(face, plane);
        if (info.orbit === 'CENTERS') group.add(this.centerTick(info.faces, tick, material));
      }
      const outline = new THREE.LineSegments(outlineEdges, this.track(new THREE.LineBasicMaterial({color: 0xffffff})));
      outline.visible = false;
      group.add(outline);
      this.scene.add(group);
      this.pieces.set(info.id, {id: info.id, group, body, outline, materials, stickers, patches: []});
    }
    // always paint: the active palette preset can recolor faces the workspace did not customize
    this.stickerOverrides = options.stickerColors;
    paintStickerColors(this.pieces.values(), STICKER_COLORS, BODY_COLOR, options.stickerColors);
    this.solvedOutline = new THREE.LineSegments(outlineEdges, this.track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
    this.solvedOutline.visible = false;
    this.scene.add(this.solvedOutline);
    const ring = this.track(new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x! * 0.47, y! * 0.47, 0))));
    this.stickerOutline = new THREE.LineLoop(ring, this.track(new THREE.LineBasicMaterial({color: 0xffffff, depthTest: false})));
    this.stickerOutline.renderOrder = 5;
    this.stickerOutline.visible = false;
    this.scene.add(this.stickerOutline);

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
    this.publishState();
  }

  /** The shown state as `data-cube` on the container, at rest only (read by tests and assistive tooling, never by the app). */
  private publishState() {
    this.container.dataset.cube = JSON.stringify(this.state);
  }

  // ---- state and animation ------------------------------------------------

  /** Shows `state` at rest, cancelling any running animation. The state is authoritative; meshes are only a view of it. */
  setState(state: CubeState3x3): void {
    this.endAnimation(false);
    this.state = state;
    this.turn = null;
    this.publishState();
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
    this.publishState();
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
  /** While continuous playback runs the analytics overlay stays hidden: it would otherwise flash between consecutive turn animations. */
  setPlaying(playing: boolean): void { this.playing = playing; this.invalidate(); }
  /** Display labels per sticker, shown as paper patches fixed at the dead center of that sticker in 3D. */
  setStickerColors(colors?: StickerColors): void {
    if (this.disposed) return;
    this.stickerOverrides = colors;
    paintStickerColors(this.pieces.values(), STICKER_COLORS, BODY_COLOR, colors);
    this.invalidate();
  }

  setStickerLabels(labels: ReadonlyMap<StickerId, string> | Readonly<Record<string, string>>): void {
    this.labels = labels instanceof Map ? new Map(labels) : new Map(Object.entries(labels) as [StickerId, string][]);
    for (const view of this.pieces.values()) {
      for (const patch of view.patches) {
        view.group.remove(patch);
        const material = patch.material as THREE.Material;
        view.materials.splice(view.materials.indexOf(material), 1);
        material.dispose();
        this.disposables.splice(this.disposables.indexOf(material), 1);
      }
      view.patches = [];
    }
    for (const [id, text] of this.labels) {
      const parsed = parseSticker(id);
      if (!parsed || !text) continue;
      const view = this.pieces.get(parsed.piece)!, sticker = view.stickers.get(parsed.face)!;
      let texture = this.patchTextures.get(text);
      if (!texture) { texture = patchTexture(text); this.patchTextures.set(text, texture); this.track(texture); }
      const material = new THREE.MeshBasicMaterial({map: texture, side: THREE.FrontSide});
      material.premultipliedAlpha = true;
      view.materials.push(this.track(material));
      const patch = new THREE.Mesh(this.patchGeometry, material);
      patch.position.copy(sticker.position).addScaledVector(normalOf(parsed.face), 0.004);
      patch.quaternion.copy(sticker.quaternion);
      patch.userData = {patch: id};
      view.group.add(patch);
      view.patches.push(patch);
    }
    this.invalidate();
  }
  /** Re-renders patch glyphs once webfonts are ready (the first draw may use the fallback). */
  refreshPatches(): void {
    for (const texture of this.patchTextures.values()) this.untrack(texture);
    this.patchTextures.clear();
    this.setStickerLabels(this.labels);
  }
  setSelectedPiece(id: PieceId | null): void { this.selected = id; this.selectedSticker = null; this.invalidate(); }
  getSelectedPiece(): PieceId | null { return this.selected; }
  setSelectedSticker(id: StickerId | null): void {
    this.selectedSticker = id;
    this.selected = id ? parseSticker(id)?.piece ?? null : null;
    this.invalidate();
  }
  getSelectedSticker(): StickerId | null { return this.selectedSticker; }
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

  /** Position, up vector and zoom, copied at the instant of observation. */
  getCameraSnapshot(): number[] { return [...this.camera.position.toArray(), ...this.camera.up.toArray(), this.camera.zoom]; }
  /** Puts the camera back to a pose taken by `getCameraSnapshot` (position and up; zoom is left to `setZoom`). */
  setCameraSnapshot(snapshot: readonly number[]): void {
    if (!validCameraPose(snapshot)) return;
    this.cameraTween = null;
    this.camera.position.set(snapshot[0]!, snapshot[1]!, snapshot[2]!);
    this.camera.up.set(snapshot[3]!, snapshot[4]!, snapshot[5]!);
    this.camera.lookAt(0, 0, 0);
    this.invalidate();
  }
  getCameraPosition(): THREE.Vector3 { return this.camera.position.clone(); }
  setCameraPosition(position: THREE.Vector3): void {
    this.camera.position.copy(position);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.invalidate();
  }
  resetCamera(): void { this.cameraTween = null; this.setCameraPosition(INITIAL_CAMERA); this.camera.up.copy(canonicalUp(INITIAL_DIRECTION)); this.camera.lookAt(0, 0, 0); }
  /** true while a snap tween is still running */
  isCameraMoving(): boolean { return this.cameraTween !== null; }
  /** Glides the camera to the canonical pose nearest its current frame (or to `direction`, keeping the rolled `up` where it fits). */
  snapCamera(direction?: THREE.Vector3, animate = true): void {
    this.tweenCamera(nearestCanonicalPose(direction ?? this.camera.position, this.camera.up), animate);
  }
  /** Scales the whole view (below 1 shows the cube smaller, leaving room for overlay arrows). */
  setZoom(zoom: number): void { this.zoom = Math.max(0.2, zoom); this.resize(); }
  /** Moves the camera to the canonical pose looking from `direction` (cube centre toward camera), without animation unless asked. */
  setCameraView(direction: readonly [number, number, number], animate = false): void {
    const d = new THREE.Vector3(...direction).normalize();
    this.tweenCamera(nearestCanonicalPose(d, canonicalUp(d)), animate);
  }
  /** d-pad: steps from the current canonical pose to the neighbouring canonical pose, carrying the rolled `up` along. */
  stepCamera(step: CameraStep): void {
    const from = this.cameraTween ? this.cameraTween.toPose : nearestCanonicalPose(this.camera.position, this.camera.up);
    this.tweenCamera(stepPose(from.direction, from.up, step), true);
  }
  private tweenCamera(pose: CameraPose, animate: boolean) {
    if (!animate || typeof requestAnimationFrame === 'undefined') {
      this.cameraTween = null;
      this.camera.position.copy(pose.direction).multiplyScalar(CAMERA_DISTANCE);
      this.camera.up.copy(pose.up);
      this.camera.lookAt(0, 0, 0);
      this.invalidate();
      return;
    }
    const frame = (d: THREE.Vector3, u: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, d), u, d));
    const here = this.camera.position.clone().normalize();
    const up = this.camera.up.clone().addScaledVector(here, -this.camera.up.dot(here)).normalize();
    this.cameraTween = {start: performance.now(), from: frame(here, up), to: frame(pose.direction, pose.up), toPose: pose};
    this.invalidate();
  }
  private stepCameraTween() {
    const t = this.cameraTween;
    if (!t) return;
    const raw = Math.min(1, Math.max(0, (performance.now() - t.start) / SNAP_MS));
    const k = raw * raw * (3 - 2 * raw);
    if (raw >= 1) {
      this.cameraTween = null;
      this.camera.position.copy(t.toPose.direction).multiplyScalar(CAMERA_DISTANCE);
      this.camera.up.copy(t.toPose.up);
    } else {
      const q = t.from.clone().slerp(t.to, k);
      this.camera.position.set(0, 0, CAMERA_DISTANCE).applyQuaternion(q);
      this.camera.up.set(0, 1, 0).applyQuaternion(q);
    }
    this.camera.lookAt(0, 0, 0);
  }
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
  pickPiece(clientX: number, clientY: number): PieceId | null { return this.pickAt(clientX, clientY)?.piece ?? null; }
  /** Stable id of the sticker (piece + home face) under a client coordinate, or null. */
  pickSticker(clientX: number, clientY: number): StickerId | null {
    const hit = this.pickAt(clientX, clientY);
    return hit ? stickerId(hit.piece, hit.face) : null;
  }
  private pickAt(clientX: number, clientY: number): {piece: PieceId; face: string} | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.syncScene();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects([...this.pieces.values()].map(p => p.body), false)[0];
    if (!hit || !hit.face) return null;
    const piece = hit.object.userData.id as PieceId;
    const view = this.pieces.get(piece)!;
    // the sticker whose outward normal (in the piece's current orientation) best matches the struck plastic face
    const struck = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    let face = '', best = -Infinity;
    for (const letter of view.stickers.keys()) {
      const score = normalOf(letter).applyQuaternion(view.group.quaternion).dot(struck);
      if (score > best) { best = score; face = letter; }
    }
    return {piece, face};
  }

  /** Rendered world position and outward normal of a sticker, or of its label patch; null when there is no such patch. For inspection. */
  getStickerPose(id: StickerId, patch = false): {position: [number, number, number]; normal: [number, number, number]; quaternion: [number, number, number, number]} | null {
    const parsed = parseSticker(id);
    if (!parsed) return null;
    this.syncScene();
    const view = this.pieces.get(parsed.piece)!;
    const object = patch ? view.patches.find(p => p.userData.patch === id) : view.stickers.get(parsed.face);
    if (!object) return null;
    const position = new THREE.Vector3(), quaternion = new THREE.Quaternion();
    object.matrixWorld.decompose(position, quaternion, new THREE.Vector3());
    return {position: position.toArray(), normal: new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).toArray(), quaternion: quaternion.toArray() as [number, number, number, number]};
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
    // keep the whole cube in view on narrow viewports
    const view = VIEW_HALF / this.zoom;
    const half = w >= h ? {x: view * w / h, y: view} : {x: view, y: view * h / w};
    this.camera.left = -half.x; this.camera.right = half.x; this.camera.top = half.y; this.camera.bottom = -half.y;
    this.camera.updateProjectionMatrix();
    this.overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.invalidate();
  }

  private invalidate() {
    if (this.disposed || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.tick(); });
  }

  private tick() {
    if (this.cameraTween) { this.stepCameraTween(); this.invalidate(); }
    const a = this.animation;
    if (a) {
      const raw = a.duration === 0 ? 1 : (performance.now() - a.start) / a.duration;
      const progress = clampProgress(raw);
      if (progress >= 1) {
        this.animation = null;
        this.state = applyMove(a.from, a.move);
        this.turn = null;
        this.publishState();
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
        // three bakes opacity/blending state into the compiled program, so a fade flip needs a refresh
        if (material.userData.faded !== faded) { material.userData.faded = faded; material.needsUpdate = true; }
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
    this.solvedOutline.visible = !!this.selected;
    const picked = this.selectedSticker ? parseSticker(this.selectedSticker) : null;
    const plane = picked ? this.pieces.get(picked.piece)!.stickers.get(picked.face) : undefined;
    this.stickerOutline.visible = !!plane;
    if (plane) {
      plane.updateWorldMatrix(true, false);
      plane.matrixWorld.decompose(this.stickerOutline.position, this.stickerOutline.quaternion, this.stickerOutline.scale);
      this.stickerOutline.translateZ(0.006);
    }
    if (this.selected) {
      const info = PIECES_3X3.find(p => p.id === this.selected)!;
      this.solvedOutline.position.copy(slotPosition(info.orbit, info.index));
    }
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(focus);
    this.flatListener?.(this.flatFrame(focus));
  }

  /** The flat view draws this scene too, after every frame of cube view; null detaches it. */
  setFlatListener(listener: ((frame: FlatFrame) => void) | null): void { this.flatListener = listener; this.invalidate(); }

  private flatFrame(focus: ReadonlySet<PieceId>): FlatFrame {
    const analytics = this.analytics;
    const visible = !!analytics && overlayVisible(analytics, !!this.turn, this.playing);
    const slot = (orbit: string, index: number): FlatSlot | null => {
      const id = `${orbit}:${index}` as PieceId;
      if (!PIECES_3X3.some(p => p.id === id)) return null;
      const center = slotPosition(orbit as never, index);
      return {id, anchors: [...slotLabel(orbit as never, index)].map(face => ({point: center.clone().addScaledVector(normalOf(face), 0.5), normal: normalOf(face)}))};
    };
    return {
      scene: this.scene,
      helpers: [this.stickerOutline, this.solvedOutline],
      turning: !!this.turn,
      stale: this.stale,
      analytics: visible ? {
        key: analytics.analysis,
        cycles: analytics.analysis.cycles,
        focus,
        selected: this.selected,
        marks: camera => computeOverlay({...analytics.analysis, cycles: [], corners: [], edges: [], centers: []}, focus, camera),
        slot,
      } : null,
    };
  }

  private drawOverlay(focus: ReadonlySet<PieceId>) {
    const project = projector(this.camera, this.width, this.height);
    const camera = this.camera.position;
    this.overlay.innerHTML =
      this.analytics && overlayVisible(this.analytics, !!this.turn, this.playing)
        ? itemsToSvg(filterOverlayForSelection(
          computeOverlay(this.analytics.analysis, focus, camera), this.selected, focus,
        ), project)
        : '';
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
    if (p.dragged) { this.cameraTween = null; this.orbit(e.clientX - p.lastX, e.clientY - p.lastY); }
    p.lastX = e.clientX; p.lastY = e.clientY;
  }

  private onPointerUp(e: PointerEvent) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.pointer = null;
    this.canvas.style.cursor = 'grab';
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (p.dragged) { this.snapCamera(); return; }
    const hit = this.pickSticker(e.clientX, e.clientY);
    // tapping the selected sticker or empty space clears the selection
    this.setSelectedSticker(hit === this.selectedSticker ? null : hit);
    this.options.onSelectSticker?.(this.selectedSticker);
    this.options.onSelectPiece?.(this.selected);
  }

  resetInteraction(): void {
    const pointer = this.pointer;
    this.pointer = null;
    if (pointer && this.canvas.hasPointerCapture(pointer.id)) this.canvas.releasePointerCapture(pointer.id);
    this.canvas.style.cursor = 'grab';
    this.setHover(null);
    this.setSelectedSticker(null);
  }

  private onPointerCancel(e: PointerEvent) {
    if (this.pointer?.id !== e.pointerId) return;
    const dragged = this.pointer.dragged;
    this.pointer = null;
    this.canvas.style.cursor = 'grab';
    if (dragged) this.snapCamera();
  }

  // ---- lifecycle ---------------------------------------------------------

  /** Releases the WebGL context, geometries, materials, DOM nodes and listeners. */
  dispose(): void {
    if (this.disposed) return;
    this.endAnimation(false);
    this.disposed = true;
    this.stopPalette();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.flatListener = null;
    this.resizeObserver?.disconnect();
    for (const undo of this.cleanup) undo();
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.overlay.remove();
  }

  private track<T extends {dispose(): void}>(item: T): T { this.disposables.push(item); return item; }
  private untrack(item: {dispose(): void}) { const i = this.disposables.indexOf(item); if (i >= 0) this.disposables.splice(i, 1); item.dispose(); }

  /** Subtle orientation tick on a center sticker (darker tint of the sticker color), so center turns stay visible without analytics. */
  private centerTick(faces: string, geometry: THREE.PlaneGeometry, material: <M extends THREE.Material>(m: M) => M): THREE.Mesh {
    const n = normalOf(faces), up = centerUp(faces), right = new THREE.Vector3().crossVectors(up, n);
    const color = new THREE.Color(STICKER_COLORS[faces]!).lerp(new THREE.Color(BODY_COLOR), 0.38);
    const tick = new THREE.Mesh(geometry, material(new THREE.MeshBasicMaterial({color, side: THREE.FrontSide})));
    tick.position.copy(n).multiplyScalar(0.504).addScaledVector(up, 0.3);
    tick.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n));
    tick.userData.tick = faces;
    return tick;
  }
}

export function createCubeRenderer(options: CubeRendererOptions): CubeRenderer { return new CubeRenderer(options); }
