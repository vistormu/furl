// Puzzle-agnostic Three.js scene renderer: handles WebGL lifecycle, orthographic camera, orbit/snap/d-pad,
// piece/sticker picking, 3D paper label patches, uniform focus fading, rigid animation and SVG analytics overlay.
// Each puzzle supplies a `PuzzleVisualSpec` (or uses `createCuboidVisualSpec` for cuboid puzzles).
import {validCameraPose} from './camera-pose.ts';
import * as THREE from 'three';
import type {Move, PuzzleAnalysis, PuzzleRendererOptions, PuzzleState, StickerColors} from '../domain/index.ts';
import type {GenericPieceInfo} from '../domain/cuboid.ts';
import {activeFocusId, filterOverlayForSelection, fadeOpacity, FADE_OPACITY, overlayVisible, type OverlayItem} from './analytics.ts';
import {CAMERA_DISTANCE, canonicalUp, nearestCanonicalPose, stepPose, type CameraPose, type CameraStep} from './camera.ts';
import type {FlatFrame, FlatSlot} from './flat.ts';
import {itemsToSvg, projector} from './overlay.ts';
import {centerUp, clampProgress, normalOf, type Pose} from './poses.ts';
import {paintStickerColors} from './sticker-colors.ts';
import {onPaletteChanged} from '../domain/palette.ts';

const BODY_COLOR = 0x1a1a2e;
const GRID_COLOR = 0x1a1a2e;
const PATCH_PAPER = '#F7F2E4';
const PATCH_INK = '#1A1A2E';
const DRAG_THRESHOLD = 5;
const INITIAL_DIRECTION = new THREE.Vector3(1, 1, 1).normalize();
const DEFAULT_VIEW_HALF = 2.75;
const INITIAL_CAMERA = INITIAL_DIRECTION.clone().multiplyScalar(CAMERA_DISTANCE);
const SNAP_MS = 160;

export type SceneTurn = {readonly from: PuzzleState; readonly move: Move; readonly progress: number};
export type SceneAnalytics = {readonly analysis: PuzzleAnalysis};

export type SceneRendererOptions = PuzzleRendererOptions;

export type PieceVisual = {
  readonly id: string;
  readonly group: THREE.Group;
  readonly body: THREE.Mesh;
  readonly outline: THREE.LineSegments;
  readonly materials: THREE.Material[];
  /** face key -> sticker mesh */
  readonly stickers: Map<string, THREE.Mesh>;
  /** outward normal of a sticker in the piece's local frame */
  readonly stickerNormal: (face: string) => THREE.Vector3;
  patches: THREE.Mesh[];
  /** optional paper-label scale per sticker face (small arc-bounded stickers take a smaller label) */
  readonly patchScale?: ReadonlyMap<string, number>;
};

export type PuzzleVisualSpec = {
  readonly defaultStickerColors: Readonly<Record<string, number>>;
  readonly solvedState: () => PuzzleState;
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  readonly buildPieces: (
    scene: THREE.Scene,
    track: <T extends {dispose(): void}>(item: T) => T,
  ) => {
    pieces: Map<string, PieceVisual>;
    solvedOutline: THREE.LineSegments;
    stickerOutline: THREE.LineLoop;
  };
  readonly computePoses: (state: PuzzleState, turn?: {readonly move: Move; readonly progress: number}) => Map<string, Pose>;
  readonly solvedOutlinePosition: (pieceId: string) => THREE.Vector3 | null;
  /** optional size of the solved outline box (a fused block's whole footprint); absent or null means one unit cubie */
  readonly solvedOutlineSize?: (pieceId: string) => THREE.Vector3 | null;
  readonly parseSticker: (id: string) => {piece: string; face: string} | null;
  readonly focusSet: (analysis: PuzzleAnalysis | null, pieceId: string | null) => ReadonlySet<string>;
  readonly computeOverlay: (analysis: PuzzleAnalysis, focus: ReadonlySet<string>, camera: THREE.Vector3) => OverlayItem[];
  readonly viewHalf?: number;
  /** Optional furthest half-extent of the puzzle along x, y and z over all its resting states, for a puzzle that shape-shifts beyond its solved bounds: the flat view is sized for it up front. */
  readonly maxHalf?: readonly [number, number, number];
  /**
   * Optional grouping of meshes into physical pieces (a bandaged block): the piece a mesh belongs to and all its meshes. Hover and
   * selection callbacks then report the physical piece id, and the selection outline covers every mesh of the piece.
   */
  readonly physicalPiece?: (meshId: string) => {readonly id: string; readonly members: readonly string[]} | null;
  /**
   * Every exposed anchor of an analytics slot, independent of any camera, and the piece id focus uses for it. The flat view draws cycle
   * arrows across the unfolded faces from these; without it the flat view shows orientation marks only.
   */
  readonly flatSlot?: (analysis: PuzzleAnalysis, orbit: string, slot: number) => FlatSlot | null;
};

function patchTexture(text: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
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

export class PuzzleSceneRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: SVGSVGElement;
  private readonly spec: PuzzleVisualSpec;
  private readonly container: HTMLElement;
  private readonly options: SceneRendererOptions;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly viewHalf: number;
  private readonly camera: THREE.OrthographicCamera;
  private readonly pieces: Map<string, PieceVisual>;
  private readonly solvedOutline: THREE.LineSegments;
  private readonly stickerOutline: THREE.LineLoop;
  private readonly patchGeometry: THREE.PlaneGeometry;
  private readonly disposables: {dispose(): void}[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver | undefined;
  private state: PuzzleState;
  private turn: SceneTurn | null = null;
  private analytics: SceneAnalytics | null = null;
  private playing = false;
  private labels = new Map<string, string>();
  private hovered: string | null = null;
  private selected: string | null = null;
  private selectedSticker: string | null = null;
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
  private animation: {start: number; duration: number; move: Move; from: PuzzleState; done: (completed: boolean) => void} | null = null;
  private pointer: {id: number; x: number; y: number; lastX: number; lastY: number; dragged: boolean} | null = null;
  private readonly cleanup: (() => void)[] = [];
  private flatListener: ((frame: FlatFrame) => void) | null = null;

  constructor(spec: PuzzleVisualSpec, options: SceneRendererOptions) {
    this.spec = spec;
    this.options = options;
    this.container = options.container;
    this.state = options.state ?? spec.solvedState();
    this.viewHalf = spec.viewHalf ?? DEFAULT_VIEW_HALF;
    this.camera = new THREE.OrthographicCamera(-this.viewHalf, this.viewHalf, this.viewHalf, -this.viewHalf, 0.1, 100);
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
    const built = spec.buildPieces(this.scene, item => this.track(item));
    this.pieces = built.pieces;
    this.solvedOutline = built.solvedOutline;
    this.stickerOutline = built.stickerOutline;
    // always paint: the active palette preset can recolor faces the workspace did not customize
    this.stickerOverrides = options.stickerColors;
    paintStickerColors(this.pieces.values(), spec.defaultStickerColors, BODY_COLOR, options.stickerColors);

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

  private publishState() {
    this.container.dataset.cube = JSON.stringify(this.state);
  }

  setState(state: PuzzleState): void {
    this.endAnimation(false);
    this.state = state;
    this.turn = null;
    this.publishState();
    this.invalidate();
  }
  getState(): PuzzleState { return this.state; }

  setTurn(turn: SceneTurn | null): void {
    this.endAnimation(false);
    this.turn = turn;
    this.invalidate();
  }

  animateTurn(from: PuzzleState, move: Move, durationMs = 300): Promise<boolean> {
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

  setAnalytics(overlay: SceneAnalytics | null): void { this.analytics = overlay; this.invalidate(); }
  setPlaying(playing: boolean): void { this.playing = playing; this.invalidate(); }

  setStickerColors(colors?: StickerColors): void {
    if (this.disposed) return;
    this.stickerOverrides = colors;
    paintStickerColors(this.pieces.values(), this.spec.defaultStickerColors, BODY_COLOR, colors);
    this.invalidate();
  }

  setStickerLabels(labels: ReadonlyMap<string, string> | Readonly<Record<string, string>>): void {
    this.labels = labels instanceof Map ? new Map(labels) : new Map(Object.entries(labels));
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
      const parsed = this.spec.parseSticker(id);
      if (!parsed || !text) continue;
      const view = this.pieces.get(parsed.piece);
      const sticker = view?.stickers.get(parsed.face);
      if (!view || !sticker) continue;
      let texture = this.patchTextures.get(text);
      if (!texture) { texture = patchTexture(text); this.patchTextures.set(text, texture); this.track(texture); }
      const material = new THREE.MeshBasicMaterial({map: texture, side: THREE.FrontSide});
      material.premultipliedAlpha = true;
      view.materials.push(this.track(material));
      const patch = new THREE.Mesh(this.patchGeometry, material);
      patch.position.copy(sticker.position).addScaledVector(view.stickerNormal(parsed.face), 0.004);
      patch.quaternion.copy(sticker.quaternion);
      patch.scale.setScalar(view.patchScale?.get(parsed.face) ?? 1);
      patch.userData = {patch: id};
      view.group.add(patch);
      view.patches.push(patch);
    }
    this.invalidate();
  }

  refreshPatches(): void {
    for (const texture of this.patchTextures.values()) this.untrack(texture);
    this.patchTextures.clear();
    this.setStickerLabels(this.labels);
  }

  setSelectedPiece(id: string | null): void { this.selected = id; this.selectedSticker = null; this.invalidate(); }
  getSelectedPiece(): string | null { return this.selected; }
  setSelectedSticker(id: string | null): void {
    this.selectedSticker = id;
    this.selected = id ? this.spec.parseSticker(id)?.piece ?? null : null;
    this.invalidate();
  }
  getSelectedSticker(): string | null { return this.selectedSticker; }

  setStale(stale: boolean): void {
    this.stale = stale;
    this.container.dataset.stale = String(stale);
    this.canvas.style.opacity = this.overlay.style.opacity = stale ? '0.38' : '';
  }

  getFocusSet(): ReadonlySet<string> {
    return this.analytics ? this.spec.focusSet(this.analytics.analysis, activeFocusId(this.selected as never, this.hovered as never)) : new Set();
  }
  getPieceOpacity(id: string): number {
    const focus = this.getFocusSet();
    return focus.size === 0 || focus.has(id) ? 1 : FADE_OPACITY;
  }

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
  resetCamera(): void {
    this.cameraTween = null;
    this.setCameraPosition(INITIAL_CAMERA);
    this.camera.up.copy(canonicalUp(INITIAL_DIRECTION));
    this.camera.lookAt(0, 0, 0);
  }
  isCameraMoving(): boolean { return this.cameraTween !== null; }
  snapCamera(direction?: THREE.Vector3, animate = true): void {
    this.tweenCamera(nearestCanonicalPose(direction ?? this.camera.position, this.camera.up), animate);
  }
  setZoom(zoom: number): void { this.zoom = Math.max(0.2, zoom); this.resize(); }
  setCameraView(direction: readonly [number, number, number], animate = false): void {
    const d = new THREE.Vector3(...direction).normalize();
    this.tweenCamera(nearestCanonicalPose(d, canonicalUp(d)), animate);
  }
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
    const frame = (d: THREE.Vector3, u: THREE.Vector3) =>
      new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, d), u, d));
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

  pickPiece(clientX: number, clientY: number): string | null { return this.pickAt(clientX, clientY)?.piece ?? null; }
  pickSticker(clientX: number, clientY: number): string | null {
    const hit = this.pickAt(clientX, clientY);
    return hit ? `${hit.piece}/${hit.face}` : null;
  }

  private pickAt(clientX: number, clientY: number): {piece: string; face: string} | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.syncScene();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects([...this.pieces.values()].map(p => p.body), false)[0];
    if (!hit || !hit.face) return null;
    const piece = hit.object.userData.id as string;
    const view = this.pieces.get(piece);
    if (!view) return null;
    const struck = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    let face = '';
    let best = -Infinity;
    for (const letter of view.stickers.keys()) {
      const score = view.stickerNormal(letter).applyQuaternion(view.group.quaternion).dot(struck);
      if (score > best) { best = score; face = letter; }
    }
    return face ? {piece, face} : null;
  }

  getStickerPose(id: string, patch = false): {position: [number, number, number]; normal: [number, number, number]; quaternion: [number, number, number, number]} | null {
    const parsed = this.spec.parseSticker(id);
    if (!parsed) return null;
    this.syncScene();
    const view = this.pieces.get(parsed.piece);
    const object = patch ? view?.patches.find(p => p.userData.patch === id) : view?.stickers.get(parsed.face);
    if (!object) return null;
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    object.matrixWorld.decompose(position, quaternion, new THREE.Vector3());
    return {
      position: position.toArray(),
      normal: new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).toArray(),
      quaternion: quaternion.toArray() as [number, number, number, number],
    };
  }

  getPieceTransform(id: string): {position: [number, number, number]; quaternion: [number, number, number, number]} {
    this.syncScene();
    const g = this.pieces.get(id)!.group;
    return {position: g.position.toArray(), quaternion: g.quaternion.toArray() as [number, number, number, number]};
  }

  resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    const view = this.viewHalf / this.zoom;
    const half = w >= h ? {x: (view * w) / h, y: view} : {x: view, y: (view * h) / w};
    this.camera.left = -half.x;
    this.camera.right = half.x;
    this.camera.top = half.y;
    this.camera.bottom = -half.y;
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
        this.state = this.spec.applyMove(a.from, a.move);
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
    const poses = this.spec.computePoses(this.turn ? this.turn.from : this.state, this.turn ?? undefined);
    for (const [id, pose] of poses) {
      const view = this.pieces.get(id);
      if (!view) continue;
      view.group.position.copy(pose.position);
      view.group.quaternion.copy(pose.quaternion);
    }
    this.scene.updateMatrixWorld(true);
  }

  renderNow(): void {
    if (this.disposed) return;
    this.syncScene();
    const focus = this.getFocusSet();
    const outlined = this.selected ? new Set(this.spec.physicalPiece?.(this.selected)?.members ?? [this.selected]) : new Set<string>();
    for (const view of this.pieces.values()) {
      const opacity = focus.size === 0 || focus.has(view.id) ? 1 : FADE_OPACITY;
      for (const material of view.materials) {
        const faded = opacity < 1;
        if (material.userData.faded !== faded) { material.userData.faded = faded; material.needsUpdate = true; }
        material.transparent = faded;
        material.opacity = opacity;
        material.depthWrite = !faded;
        material.blending = faded ? THREE.CustomBlending : THREE.NormalBlending;
        material.blendEquation = THREE.AddEquation;
        material.blendSrc = material.blendSrcAlpha = THREE.OneFactor;
        material.blendDst = material.blendDstAlpha = THREE.ZeroFactor;
      }
      view.outline.visible = outlined.has(view.id);
    }
    const solvedPos = this.selected ? this.spec.solvedOutlinePosition(this.selected) : null;
    this.solvedOutline.visible = !!solvedPos;
    if (solvedPos) {
      this.solvedOutline.position.copy(solvedPos);
      // the outline geometry is a 1.06 box: keep its 0.03 margin around a larger footprint
      const size = this.spec.solvedOutlineSize?.(this.selected!);
      if (size) this.solvedOutline.scale.set((size.x + 0.06) / 1.06, (size.y + 0.06) / 1.06, (size.z + 0.06) / 1.06);
      else this.solvedOutline.scale.set(1, 1, 1);
    }

    const picked = this.selectedSticker ? this.spec.parseSticker(this.selectedSticker) : null;
    const plane = picked ? this.pieces.get(picked.piece)?.stickers.get(picked.face) : undefined;
    this.stickerOutline.visible = !!plane;
    if (plane) {
      plane.updateWorldMatrix(true, false);
      plane.matrixWorld.decompose(this.stickerOutline.position, this.stickerOutline.quaternion, this.stickerOutline.scale);
      this.stickerOutline.scale.multiplyScalar((plane.userData.outlineScale as number | undefined) ?? 1);
      // a sticker grown off-centre (fused bandaged tiles) gives its outline box in its own frame
      const box = plane.userData.outlineBox as {x: number; y: number; width: number; height: number} | undefined;
      if (box) {
        this.stickerOutline.translateX(box.x).translateY(box.y);
        this.stickerOutline.scale.x *= box.width / 0.94;
        this.stickerOutline.scale.y *= box.height / 0.94;
      }
      this.stickerOutline.translateZ(0.006);
    }

    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(focus);
    this.flatListener?.(this.flatFrame(focus));
  }

  /** The flat view draws this scene too, after every frame of cube view; null detaches it. */
  setFlatListener(listener: ((frame: FlatFrame) => void) | null): void { this.flatListener = listener; this.invalidate(); }

  private flatFrame(focus: ReadonlySet<string>): FlatFrame {
    const analytics = this.analytics;
    const visible = !!analytics && overlayVisible(analytics, !!this.turn, this.playing);
    return {
      scene: this.scene,
      helpers: [this.stickerOutline, this.solvedOutline],
      turning: !!this.turn,
      stale: this.stale,
      maxHalf: this.spec.maxHalf,
      analytics: visible ? {
        key: analytics.analysis,
        cycles: analytics.analysis.cycles,
        focus,
        selected: this.selected,
        marks: camera => this.spec.computeOverlay({...analytics.analysis, cycles: []}, focus, camera),
        slot: this.spec.flatSlot ? (orbit, slot) => this.spec.flatSlot!(analytics.analysis, orbit, slot) : undefined,
      } : null,
    };
  }

  private drawOverlay(focus: ReadonlySet<string>) {
    const project = projector(this.camera, this.width, this.height);
    const camera = this.camera.position;
    this.overlay.innerHTML =
      this.analytics && overlayVisible(this.analytics, !!this.turn, this.playing)
        ? itemsToSvg(filterOverlayForSelection(
          this.spec.computeOverlay(this.analytics.analysis, focus, camera), this.selected, focus,
        ), project)
        : '';
  }

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler);
    this.cleanup.push(() => target.removeEventListener(type, handler));
  }

  /** The id callbacks report for a mesh: its physical piece when the spec groups meshes, else the mesh id. */
  private physicalId(id: string | null): string | null {
    return id && this.spec.physicalPiece ? this.spec.physicalPiece(id)?.id ?? id : id;
  }

  private setHover(id: string | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.options.onHoverPiece?.(this.physicalId(id));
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
    p.lastX = e.clientX;
    p.lastY = e.clientY;
  }

  private onPointerUp(e: PointerEvent) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.pointer = null;
    this.canvas.style.cursor = 'grab';
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (p.dragged) { this.snapCamera(); return; }
    const hit = this.pickSticker(e.clientX, e.clientY);
    this.setSelectedSticker(hit === this.selectedSticker ? null : hit);
    this.options.onSelectSticker?.(this.selectedSticker);
    this.options.onSelectPiece?.(this.physicalId(this.selected));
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
}

// ---- Shared cuboid visual spec builder (works for 3×3×3, 3×3×2, 2×2×2, 4×4×4, ...) ----

export type CuboidTurnDef = {
  readonly axis: THREE.Vector3;
  readonly layers: readonly number[];
  /** +1 or -1 for right-handed rotation direction */
  readonly sign: number;
  /** radians per base turn (`Math.PI / 2` for 90° turns, `Math.PI` for 180° turns) */
  readonly stepAngle: number;
};

export type CuboidVisualConfig = {
  readonly pieces: readonly GenericPieceInfo[];
  readonly pieceById: ReadonlyMap<string, GenericPieceInfo>;
  readonly colors: Readonly<Record<string, number>>;
  readonly halfExtents: readonly [number, number, number];
  readonly solvedState: () => PuzzleState;
  readonly applyMove: (state: PuzzleState, move: Move) => PuzzleState;
  readonly turnDef: (family: number) => CuboidTurnDef | undefined;
  readonly viewHalf?: number;
};

const basis = (a: THREE.Vector3, b: THREE.Vector3) =>
  new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));

export const facing = (normal: THREE.Vector3, point: THREE.Vector3, camera: THREE.Vector3) =>
  normal.dot(new THREE.Vector3().subVectors(camera, point));

const FACE_LETTERS = ['U', 'D', 'R', 'L', 'F', 'B'] as const;

function cuboidStickerAxes(normal: THREE.Vector3): {u: THREE.Vector3; t: THREE.Vector3} {
  const face = FACE_LETTERS.find(f => normalOf(f).dot(normal) > 0.99)!;
  const u = centerUp(face);
  return {u, t: new THREE.Vector3().crossVectors(u, normal)};
}

export function isBoxOccluded(point: THREE.Vector3, camera: THREE.Vector3, halfExtents: readonly [number, number, number]): boolean {
  const d = new THREE.Vector3().subVectors(point, camera);
  let enter = 0;
  let exit = 1;
  const axes = ['x', 'y', 'z'] as const;
  for (let i = 0; i < 3; i++) {
    const axis = axes[i]!;
    const h = halfExtents[i]! - 1e-6;
    if (Math.abs(d[axis]) < 1e-12) {
      if (Math.abs(camera[axis]) > h) return false;
      continue;
    }
    const t1 = (-h - camera[axis]) / d[axis];
    const t2 = (h - camera[axis]) / d[axis];
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
  }
  return enter < exit && enter < 1 - 1e-6;
}

export function boxArcPath(
  a: {point: THREE.Vector3; normal: THREE.Vector3},
  b: {point: THREE.Vector3; normal: THREE.Vector3},
  halfExtents: readonly [number, number, number],
  samples = 28,
): THREE.Vector3[] {
  const lift = a.normal.clone().add(b.normal);
  if (lift.lengthSq() < 0.01) lift.copy(a.normal);
  lift.normalize();
  const height = 0.3 + 0.17 * a.point.distanceTo(b.point);
  const clearance = 0.08;
  return Array.from({length: samples + 1}, (_, i) => {
    const t = i / samples;
    const p = new THREE.Vector3().lerpVectors(a.point, b.point, t).addScaledVector(lift, height * Math.sin(Math.PI * t));
    const scale = Math.max(Math.abs(p.x) / halfExtents[0], Math.abs(p.y) / halfExtents[1], Math.abs(p.z) / halfExtents[2]);
    const need = 1 + (clearance / Math.min(...halfExtents)) * Math.min(1, 4 * Math.sin(Math.PI * t));
    if (scale < 1e-6) return lift.clone().multiplyScalar(Math.max(...halfExtents) + clearance);
    return scale < need ? p.multiplyScalar(need / scale) : p;
  });
}

export const sweep = (center: THREE.Vector3, u: THREE.Vector3, t: THREE.Vector3, radius: number, from: number, to: number, samples = 20) =>
  Array.from({length: samples + 1}, (_, i) => {
    const angle = ((from + ((to - from) * i) / samples) * Math.PI) / 180;
    return center.clone().addScaledVector(u, radius * Math.cos(angle)).addScaledVector(t, radius * Math.sin(angle));
  });

export function createCuboidVisualSpec(config: CuboidVisualConfig): PuzzleVisualSpec {
  const {pieces, pieceById, colors, halfExtents, solvedState, applyMove, turnDef} = config;
  const orbits = [...new Set(pieces.map(p => p.orbit))];

  const slotInfo = (orbit: string, index: number) => pieceById.get(`${orbit}:${index}`)!;
  const slotPos = (orbit: string, index: number) => new THREE.Vector3(...slotInfo(orbit, index).coordinates);

  const restingPoses = (state: PuzzleState): Map<string, Pose> => {
    const result = new Map<string, Pose>();
    for (const orbit of orbits) {
      const data = state[orbit];
      if (!data) continue;
      for (let at = 0; at < data.pieces.length; at++) {
        const id = data.pieces[at]!;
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
          position: slotPos(orbit, at),
          quaternion: new THREE.Quaternion().setFromRotationMatrix(matrix).normalize(),
        });
      }
    }
    return result;
  };

  const computePoses = (state: PuzzleState, turn?: {readonly move: Move; readonly progress: number}): Map<string, Pose> => {
    if (!turn) return restingPoses(state);
    const progress = clampProgress(turn.progress);
    if (progress >= 1) return restingPoses(applyMove(state, turn.move));
    const result = restingPoses(state);
    const def = turnDef(turn.move.family);
    if (!def) throw new RangeError(`unknown family index ${turn.move.family}`);
    if (progress === 0) return result;
    const angle = def.sign * (turn.move.reversed ? -1 : 1) * turn.move.amount * def.stepAngle * progress;
    const q = new THREE.Quaternion().setFromAxisAngle(def.axis, angle);
    for (const pose of result.values()) {
      const coord = pose.position.dot(def.axis);
      if (def.layers.some(layer => Math.abs(coord - layer) < 1e-3)) {
        pose.position.applyQuaternion(q);
        pose.quaternion.premultiply(q);
      }
    }
    return result;
  };

  const slotAnchor = (orbit: string, slot: number, camera: THREE.Vector3) => {
    const center = slotPos(orbit, slot);
    let best: {point: THREE.Vector3; normal: THREE.Vector3} | null = null;
    let bestScore = 1e-6;
    for (const face of slotInfo(orbit, slot).faces) {
      const normal = normalOf(face);
      const point = center.clone().addScaledVector(normal, 0.5);
      const score = facing(normal, point, camera);
      if (score > bestScore) { best = {point, normal}; bestScore = score; }
    }
    return best;
  };

  const parseSticker = (id: string) => {
    const at = id.lastIndexOf('/');
    if (at < 0) return null;
    const piece = id.slice(0, at);
    const face = id.slice(at + 1);
    const info = pieceById.get(piece);
    return info && face.length === 1 && info.faces.includes(face) ? {piece, face} : null;
  };

  return {
    defaultStickerColors: colors,
    solvedState,
    applyMove,
    viewHalf: config.viewHalf,
    parseSticker,
    solvedOutlinePosition: pieceId => {
      const info = pieceById.get(pieceId);
      return info ? new THREE.Vector3(...info.coordinates) : null;
    },
    flatSlot: (_analysis, orbit, slot) => {
      const info = pieceById.get(`${orbit}:${slot}`);
      if (!info) return null;
      const center = slotPos(orbit, slot);
      return {id: info.id, anchors: [...info.faces].map(face => ({point: center.clone().addScaledVector(normalOf(face), 0.5), normal: normalOf(face)}))};
    },
    buildPieces(scene, track) {
      const map = new Map<string, PieceVisual>();
      const box = track(new THREE.BoxGeometry(1, 1, 1));
      const gridEdges = track(new THREE.EdgesGeometry(box));
      const outlineEdges = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)));
      const stickerGeo = track(new THREE.PlaneGeometry(0.95, 0.95));
      const tickGeo = track(new THREE.PlaneGeometry(0.06, 0.2));

      for (const info of pieces) {
        const group = new THREE.Group();
        const materials: THREE.Material[] = [];
        const material = <M extends THREE.Material>(m: M) => { m.premultipliedAlpha = true; materials.push(track(m)); return m; };
        const stickers = new Map<string, THREE.Mesh>();
        const body = new THREE.Mesh(
          box,
          material(new THREE.MeshBasicMaterial({color: BODY_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1})),
        );
        body.userData.id = info.id;
        group.add(body, new THREE.LineSegments(gridEdges, material(new THREE.LineBasicMaterial({color: GRID_COLOR}))));
        for (const face of info.faces) {
          const n = normalOf(face);
          const plane = new THREE.Mesh(stickerGeo, material(new THREE.MeshBasicMaterial({color: colors[face] ?? 0xcccccc, side: THREE.FrontSide})));
          plane.position.copy(n).multiplyScalar(0.502);
          plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
          group.add(plane);
          stickers.set(face, plane);
          if (info.kind === 'center') {
            const up = centerUp(face);
            const right = new THREE.Vector3().crossVectors(up, n);
            const color = new THREE.Color(colors[face] ?? 0xcccccc).lerp(new THREE.Color(BODY_COLOR), 0.38);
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
        map.set(info.id, {id: info.id, group, body, outline, materials, stickers, stickerNormal: normalOf, patches: []});
      }

      const solvedOutline = new THREE.LineSegments(outlineEdges, track(new THREE.LineBasicMaterial({color: 0x19c3e6})));
      solvedOutline.visible = false;
      scene.add(solvedOutline);

      const ring = track(
        new THREE.BufferGeometry().setFromPoints(
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x! * 0.47, y! * 0.47, 0)),
        ),
      );
      const stickerOutline = new THREE.LineLoop(ring, track(new THREE.LineBasicMaterial({color: 0xffffff, depthTest: false})));
      stickerOutline.renderOrder = 5;
      stickerOutline.visible = false;
      scene.add(stickerOutline);

      return {pieces: map, solvedOutline, stickerOutline};
    },
    computePoses,
    focusSet(analysis, pieceId) {
      if (!pieceId) return new Set();
      const set = new Set<string>([pieceId]);
      const info = pieceById.get(pieceId);
      if (analysis && info) {
        for (const {orbit, cycle} of analysis.cycles) {
          if (orbit === info.orbit && cycle.includes(info.index)) {
            for (const index of cycle) set.add(`${orbit}:${index}`);
          }
        }
      }
      return set;
    },
    computeOverlay(analysis, focus, camera) {
      const items: OverlayItem[] = [];
      for (const {orbit, cycle} of analysis.cycles) {
        if (cycle.length < 2) continue;
        const centers = cycle.map(slot => slotAnchor(orbit, slot, camera));
        if (centers.some(c => c === null)) continue;
        const n = cycle.length;
        const ids = cycle.map(index => `${orbit}:${index}` as never);
        const swap = n === 2;
        let arcs: THREE.Vector3[][];
        if (swap) {
          arcs = [boxArcPath(centers[0]!, centers[1]!, halfExtents)];
        } else {
          const anchors = cycle.map((_, i) => {
            const center = centers[i]!;
            const {u, t} = cuboidStickerAxes(center.normal);
            const cardinals = [u, t, u.clone().negate(), t.clone().negate()];
            const pick = (target: {point: THREE.Vector3; normal: THREE.Vector3}, not?: THREE.Vector3) => {
              const v = target.point.clone().sub(center.point);
              v.addScaledVector(center.normal, -v.dot(center.normal));
              if (v.lengthSq() < 1e-9) v.copy(u);
              let best = cardinals[0]!;
              let score = -Infinity;
              for (const c of cardinals) {
                if (not && c.dot(not) > 0.99) continue;
                const s = c.dot(v);
                if (s > score) { best = c; score = s; }
              }
              return best;
            };
            const outDir = pick(centers[(i + 1) % n]!);
            const inDir = pick(centers[(i - 1 + n) % n]!, outDir);
            const at = (dir: THREE.Vector3) => ({point: center.point.clone().addScaledVector(dir, 0.27), normal: center.normal});
            return {out: at(outDir), into: at(inDir)};
          });
          arcs = anchors.map((anchor, i) => boxArcPath(anchor.out, anchors[(i + 1) % n]!.into, halfExtents));
        }
        if (arcs.some(arc => arc.some(point => isBoxOccluded(point, camera, halfExtents)))) continue;
        items.push({kind: 'cycle', orbit: orbit as never, cycle, ids, focused: ids.some(id => focus.has(id)), arcs, doubleHeaded: swap});
      }
      for (const effect of analysis.orientationChanges) {
        const focused = focus.has(effect.id);
        const info = slotInfo(effect.orbit, effect.slot);
        if (info.kind === 'center') {
          const face = info.faces;
          const n = normalOf(face);
          const c = slotPos(effect.orbit, effect.slot).addScaledVector(n, 0.51);
          if (facing(n, c, camera) <= 1e-6) continue;
          const u = centerUp(face);
          const t = new THREE.Vector3().crossVectors(u, n);
          const arcs =
            effect.orientation === 2
              ? [sweep(c, u, t, 0.34, 8, 90), sweep(c, u, t, 0.34, 188, 270)]
              : effect.orientation === 1
                ? [sweep(c, u, t, 0.34, 6, 90)]
                : [sweep(c, u, t, 0.34, -6, -90)];
          items.push({kind: 'rotation', id: effect.id as never, focused, arcs, doubleHeaded: false});
        } else if (info.kind === 'corner') {
          const pos = slotPos(effect.orbit, effect.slot);
          const dir = pos.clone().normalize();
          const vertex = pos.clone().addScaledVector(dir, 0.85);
          if (facing(dir, vertex, camera) <= 1e-6) continue;
          const e1 = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
          const e2 = new THREE.Vector3().crossVectors(dir, e1);
          const cw = effect.change === 'twist-cw';
          const arc = cw ? sweep(vertex, e1, e2, 0.42, 20, -230, 30) : sweep(vertex, e1, e2, 0.42, -20, 230, 30);
          items.push({kind: 'twist', id: effect.id as never, focused, arcs: [arc], doubleHeaded: false});
        } else if (info.kind === 'edge') {
          const n1 = normalOf(info.faces[0]!);
          const n2 = normalOf(info.faces[1]!);
          const e = slotPos(effect.orbit, effect.slot);
          const out = n1.clone().add(n2).normalize();
          const mid = e.clone().addScaledVector(n1, 0.5).addScaledVector(n2, 0.5);
          if (facing(out, mid, camera) <= 1e-6) continue;
          const s1 = e.clone().addScaledVector(n1, 0.5);
          const s2 = e.clone().addScaledVector(n2, 0.5);
          const arc = Array.from({length: 17}, (_, i) => {
            const t = i / 16;
            return new THREE.Vector3().lerpVectors(s1, s2, t).addScaledVector(out, 0.3 * Math.sin(Math.PI * t) + 0.04);
          });
          items.push({kind: 'flip', id: effect.id as never, focused, arcs: [arc], doubleHeaded: true});
        }
      }
      return items;
    },
  };
}
