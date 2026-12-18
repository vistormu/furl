// Puzzle-agnostic registry. Every puzzle (3×3×3, 3×3×2, 4×4×4, megaminx, square-1, ...) implements PuzzleDefinition;
// UI, storage, and the scene renderer talk only to these interfaces.
import {CUBE_3X3_FAMILIES} from './catalog.ts';
import {CUBOID_STICKER_COLORS, CUBOID_VIEWS, makeStickerDescriber, type StickerColors} from './cuboid.ts';
import {CUBE_3X3_MIRROR_PLANES, mapCubeMove, unmapCubeMove} from './orientation.ts';
import {analyzeEffect, applyMoves, PIECE_BY_ID, SOLVED_3X3, type CubeState3x3, type OrbitState} from './puzzle3x3.ts';
import type {Move, PrimitiveCatalog} from './sequence-types.ts';
import {simplifyMoves} from './simplify.ts';
import type {SimplifyMode} from './simplify-generic.ts';
import type {MirrorPlane} from './symmetry.ts';

export type {MirrorPlane};

/** Authoritative state of any orbit-based puzzle (or opaque record of orbits). */
export type PuzzleState = Readonly<Record<string, OrbitState>>;

/**
 * A directed cycle of slots: the piece from slot a_i ends in a_(i+1). `open` marks a path instead: its last slot is no piece's home (a
 * changed shape or a bandaged footprint), so it does not wrap back and moves `cycle.length - 1` pieces.
 */
export type PuzzleCycle = {readonly orbit: string; readonly cycle: readonly number[]; readonly open?: true};
export type PuzzlePieceEffect = {
  readonly id: string;
  readonly orbit: string;
  readonly kind: string;
  readonly index: number;
  readonly slot: number;
  readonly moved: boolean;
  readonly orientation: number;
  readonly change: string;
};
export type PuzzleAnalysis = {
  readonly identity: boolean;
  readonly cycles: readonly PuzzleCycle[];
  readonly affected: readonly PuzzlePieceEffect[];
  readonly orientationChanges: readonly PuzzlePieceEffect[];
};

export type StickerMeta = {
  readonly id: string;
  readonly pieceId: string;
  readonly face: string;
  readonly colorHex: string;
  readonly ariaLabel: string;
};

export type PuzzleRendererOptions = {
  readonly container: HTMLElement;
  readonly state?: PuzzleState;
  readonly stickerColors?: StickerColors;
  readonly onHoverPiece?: (id: string | null) => void;
  readonly onSelectPiece?: (id: string | null) => void;
  readonly onSelectSticker?: (id: string | null) => void;
  readonly pixelRatio?: number;
};

export type PuzzleRenderer = {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: SVGSVGElement;
  setState(state: PuzzleState): void;
  getState(): PuzzleState;
  getCameraSnapshot(): number[];
  setCameraSnapshot?(snapshot: readonly number[]): void;
  animateTurn(from: PuzzleState, move: Move, durationMs?: number): Promise<boolean>;
  setAnalytics(overlay: {readonly analysis: PuzzleAnalysis} | null): void;
  setPlaying(playing: boolean): void;
  setStickerColors(colors?: StickerColors): void;
  setStickerLabels(labels: ReadonlyMap<string, string> | Readonly<Record<string, string>>): void;
  refreshPatches(): void;
  setSelectedSticker(id: string | null): void;
  resetInteraction(): void;
  setStale(stale: boolean): void;
  setZoom(zoom: number): void;
  setCameraView(direction: readonly [number, number, number], animate?: boolean): void;
  stepCamera(step: 'up' | 'down' | 'left' | 'right'): void;
  renderNow(): void;
  dispose(): void;
};

const renderers = new Map<string, (options: PuzzleRendererOptions) => PuzzleRenderer>();
/** Called by each puzzle's renderer module so the registry can hand out renderers without importing three.js. */
export const registerPuzzleRenderer = (puzzleId: string, factory: (options: PuzzleRendererOptions) => PuzzleRenderer) =>
  void renderers.set(puzzleId, factory);

/** A move a puzzle can perform. `family` and `amount` are in the puzzle's own move table (`amount` counts base turns). */
export type LegalMove = {
  readonly id: string;
  readonly description: string;
  readonly family: number;
  readonly amount: number;
  /** Order of the physical family (defaults to 4 when omitted). */
  readonly order?: number;
};
export type Primitive = {readonly symbol: string; readonly move: string};
export type PuzzleView = {
  readonly id: string;
  readonly label: string;
  /** direction from the puzzle centre toward the camera, in world axes */
  readonly direction: readonly [number, number, number];
};

/** Whether a turn can be made in a given state: puzzles with bandaging or jumbling block some turns. */
export type MoveCheck = {readonly ok: true} | {readonly ok: false; readonly reason: string};

/** Groups on the puzzles page, in display order. */
export const PUZZLE_CATEGORIES = ['nxnxn', 'cuboids', '3x3x3 modifications', 'bandaged'] as const;
export type PuzzleCategory = (typeof PUZZLE_CATEGORIES)[number];

export type PuzzleDefinition = {
  readonly id: string;
  readonly name: string;
  readonly category: PuzzleCategory;
  readonly defaultWorkspaceName: string;
  readonly defaultBackground: string;
  readonly defaultStickerColors: Readonly<Record<string, number>>;
  readonly defaultView: string;
  readonly views: readonly PuzzleView[];
  readonly legalMoves: readonly LegalMove[];
  readonly defaultPrimitives: readonly Primitive[];
  /** notation (in default primitives) whose resulting state is drawn in thumbnails */
  readonly thumbnailSequence: string;
  /** notation whose analytics are drawn on the home page */
  readonly heroSequence: string;
  readonly solvedState: () => PuzzleState;
  readonly applyMoves: (state: PuzzleState, moves: readonly Move[]) => PuzzleState;
  readonly analyzeEffect: (state: PuzzleState) => PuzzleAnalysis;
  /** Uses keep-rotations by default. Constrained puzzles check legality from solved or from the supplied setup state. */
  readonly simplifyMoves: (moves: readonly Move[], mode?: SimplifyMode, start?: PuzzleState) => Move[];
  /**
   * `applyMoves` without legality checks; present exactly when `checkMove` is. Every turn moves fixed slots, so replaying
   * from solved gives the slot effect of `moves` from any state in which they are legal (used for analytics after a setup).
   */
  readonly applyMovesUnchecked?: (state: PuzzleState, moves: readonly Move[]) => PuzzleState;
  /** optional state-dependent legality of one turn; absent means every turn is always legal. `applyMoves` throws on a blocked turn. */
  readonly checkMove?: (state: PuzzleState, move: Move) => MoveCheck;
  /** move order of a physical family (e.g. 4 for 90° turns, 2 for 180° turns, 5 for pentagonal turns) */
  readonly familyOrder: (family: number) => number;
  /** metadata for a sticker id (`ORBIT:index/face`), or null if not a sticker of this puzzle */
  readonly describeSticker: (id: string) => StickerMeta | null;
  /** optional extra notation aliases derived from a workspace's primitives (e.g. lowercase `r` for `Rw` on 3×3×3) */
  readonly extraAliases?: (primitives: readonly Primitive[], catalog: Readonly<Record<string, number>>) => Readonly<Record<string, number>>;
  /** a move named in the frame of view `viewId` (its `F` faces the viewer-relative front), as the physical move it performs */
  readonly mapMoveForView: (viewId: string, move: Move) => Move;
  /** the inverse of `mapMoveForView`: a physical move as it is named in the frame of view `viewId` */
  readonly unmapMoveForView: (viewId: string, move: Move) => Move;
  /** symmetry planes across which sequences can be mirrored (empty for chiral puzzles) */
  readonly mirrorPlanes: readonly MirrorPlane[];
  readonly mirrorPlanesForView?: (viewId: string) => readonly MirrorPlane[];
  readonly createRenderer: (options: PuzzleRendererOptions) => PuzzleRenderer;
  /** number of real families; catalog values at or above it are half-turn virtual families (see `expandVirtualMoves`) */
  readonly familyCount: number;
};

const FACE_NAMES: Record<string, string> = {U: 'top face', R: 'right face', F: 'front face', D: 'bottom face', L: 'left face', B: 'back face'};
const WIDE_NAMES: Record<string, string> = {Uw: 'top 2 layers', Rw: 'right 2 layers', Fw: 'front 2 layers', Dw: 'bottom 2 layers', Lw: 'left 2 layers', Bw: 'back 2 layers'};
const SLICE_NAMES: Record<string, string> = {M: 'middle slice', E: 'equator slice', S: 'standing slice'};
const ROTATION_NAMES: Record<string, string> = {x: 'whole puzzle, X', y: 'whole puzzle, Y', z: 'whole puzzle, Z'};

const CUBE_FAMILY_COUNT = CUBE_3X3_FAMILIES.length;
const cubeLegalMoves: LegalMove[] = CUBE_3X3_FAMILIES.flatMap((name, family) => {
  const rotation = ROTATION_NAMES[name]; // `whole puzzle, X 90°`: the axis is part of the name
  const label = FACE_NAMES[name] ?? WIDE_NAMES[name] ?? SLICE_NAMES[name];
  const describe = (angle: string) => (rotation ? `${rotation} ${angle}` : `${label}, ${angle}`);
  return [
    {id: name, description: describe('90°'), family, amount: 1, order: 4},
    {id: `${name}2`, description: describe('180°'), family: CUBE_FAMILY_COUNT + family, amount: 1, order: 2},
  ];
});

export const CUBE_3X3X3: PuzzleDefinition = Object.freeze({
  id: '3x3x3',
  name: '3×3×3',
  category: 'nxnxn',
  defaultWorkspaceName: 'my 3×3×3',
  defaultBackground: '#e7f0fb',
  defaultStickerColors: CUBOID_STICKER_COLORS,
  defaultView: 'iso-ufr',
  views: CUBOID_VIEWS,
  legalMoves: cubeLegalMoves,
  defaultPrimitives: CUBE_3X3_FAMILIES.map(name => ({symbol: name, move: name})),
  thumbnailSequence: "R U R' U'",
  heroSequence: 'F U R L',
  solvedState: () => SOLVED_3X3,
  applyMoves: (state, moves) => applyMoves(state as CubeState3x3, moves),
  analyzeEffect: state => analyzeEffect(state as CubeState3x3),
  simplifyMoves,
  familyOrder: () => 4,
  describeSticker: makeStickerDescriber(PIECE_BY_ID, CUBOID_STICKER_COLORS),
  extraAliases: (primitives, catalog) => {
    const extra: Record<string, number> = {};
    primitives.forEach(({symbol, move}, index) => {
      if (!/^[UDLRFB]w$/.test(symbol) || move !== symbol || catalog[symbol] !== index) return;
      const lower = symbol[0]!.toLowerCase();
      if (!primitives.some(p => p.symbol === lower)) extra[lower] = index;
    });
    return extra;
  },
  mapMoveForView: mapCubeMove,
  unmapMoveForView: unmapCubeMove,
  mirrorPlanes: CUBE_3X3_MIRROR_PLANES,
  createRenderer: options => {
    const factory = renderers.get('3x3x3');
    if (!factory) throw new Error('no renderer registered for 3x3x3');
    return factory(options);
  },
  familyCount: CUBE_FAMILY_COUNT,
});

const registeredPuzzles: PuzzleDefinition[] = [CUBE_3X3X3];

/** Registers a puzzle definition in the global registry (idempotent by id). */
export function registerPuzzle(puzzle: PuzzleDefinition): void {
  if (!registeredPuzzles.some(p => p.id === puzzle.id)) registeredPuzzles.push(puzzle);
}

/** Registered puzzles in display order. */
export const PUZZLES: readonly PuzzleDefinition[] = registeredPuzzles;

export type MovesValidation = {readonly ok: true} | {readonly ok: false; readonly index: number; readonly move: Move; readonly reason: string};

/** Plays `moves` from `start` (default: solved) and reports the first turn the puzzle blocks, if any. */
export function validateMoves(puzzle: PuzzleDefinition, moves: readonly Move[], start: PuzzleState = puzzle.solvedState()): MovesValidation {
  const {checkMove} = puzzle;
  if (!checkMove) return {ok: true};
  let state = start;
  for (let index = 0; index < moves.length; index++) {
    const move = moves[index]!;
    const check = checkMove(state, move);
    if (!check.ok) return {ok: false, index, move, reason: check.reason};
    state = puzzle.applyMoves(state, [move]);
  }
  return {ok: true};
}

/**
 * Analytics of `moves` alone: the slot cycles and orientation changes they make from whatever state they start in (for a
 * sequence with a setup, from the post-setup state). Legality is the caller's concern: a blocked-from-solved turn that is
 * legal after the setup still has its slot effect measured.
 */
export function analyzeMovesEffect(puzzle: PuzzleDefinition, moves: readonly Move[]): PuzzleAnalysis {
  return puzzle.analyzeEffect((puzzle.applyMovesUnchecked ?? puzzle.applyMoves)(puzzle.solvedState(), moves));
}

export const getPuzzle = (id: string): PuzzleDefinition | undefined => PUZZLES.find(p => p.id === id);
export const getView = (puzzle: PuzzleDefinition, id: string): PuzzleView =>
  puzzle.views.find(v => v.id === id) ?? puzzle.views.find(v => v.id === puzzle.defaultView)!;
export const legalMove = (puzzle: PuzzleDefinition, id: string): LegalMove | undefined => puzzle.legalMoves.find(m => m.id === id);
export const mirrorPlanesForView = (puzzle: PuzzleDefinition, viewId: string): readonly MirrorPlane[] =>
  puzzle.mirrorPlanesForView?.(viewId) ?? puzzle.mirrorPlanes;
export const getMirrorPlane = (puzzle: PuzzleDefinition, id: string, viewId = puzzle.defaultView): MirrorPlane | undefined => mirrorPlanesForView(puzzle, viewId).find(p => p.id === id);

/** Mirrors view-relative moves across a plane valid in that view. */
export function mirrorMoves(puzzle: PuzzleDefinition, planeId: string, moves: readonly Move[], viewId = puzzle.defaultView): Move[] {
  const plane = getMirrorPlane(puzzle, planeId, viewId);
  if (!plane) throw new RangeError(`unknown mirror plane ${planeId}`);
  return moves.map(m => plane.mirrorMove(m));
}

/** A primitive symbol is letters with an optional layer number in front (`2R`, `3Rw`): the lexer reads trailing digits as counts. */
export const isPrimitiveSymbol = (symbol: string): boolean => /^(?:[1-9][0-9]*)?\p{L}+$/u.test(symbol);

/**
 * Alias → primitive-index table of a workspace's primitives, for the sequence compiler and the highlighter.
 * A workspace move's `family` is the index of its primitive in `primitives`; `resolveWorkspaceMoves` turns it into a physical move.
 */
export function buildCatalog(puzzle: PuzzleDefinition, primitives: readonly Primitive[]): PrimitiveCatalog {
  const catalog: Record<string, number> = {};
  primitives.forEach(({symbol, move}, index) => {
    if (!legalMove(puzzle, move) || !isPrimitiveSymbol(symbol) || Object.hasOwn(catalog, symbol)) return;
    catalog[symbol] = index;
  });
  if (puzzle.extraAliases) {
    for (const [alias, index] of Object.entries(puzzle.extraAliases(primitives, catalog))) {
      if (!Object.hasOwn(catalog, alias)) catalog[alias] = index;
    }
  }
  return Object.freeze(catalog);
}

/** Half-turn primitives compile to virtual families; this rewrites them to the real family with double the amount. */
export function expandVirtualMoves(puzzle: PuzzleDefinition, moves: readonly Move[]): Move[] {
  return moves.map(m => (m.family >= puzzle.familyCount ? {family: m.family - puzzle.familyCount, amount: m.amount * 2, reversed: m.reversed} : m));
}

/** A workspace move as text, in the workspace's own symbols (`r`, `r'`, `r2`). */
export function formatWorkspaceMove(primitives: readonly Primitive[], move: Move): string {
  const primitive = primitives[move.family];
  if (!primitive) throw new RangeError(`unknown primitive index ${move.family}`);
  return `${primitive.symbol}${move.amount === 1 ? '' : move.amount}${move.reversed ? "'" : ''}`;
}

/** Workspace moves (primitive indexes) as the physical moves they perform, read relative to the workspace's default view (optionally mirrored across a view-relative plane). */
export function resolveWorkspaceMoves(
  puzzle: PuzzleDefinition,
  primitives: readonly Primitive[],
  viewId: string,
  moves: readonly Move[],
  mirrorPlaneId?: string | null,
): Move[] {
  const plane = mirrorPlaneId ? getMirrorPlane(puzzle, mirrorPlaneId, viewId) : undefined;
  if (mirrorPlaneId && !plane) throw new RangeError(`unknown mirror plane ${mirrorPlaneId}`);
  return moves.map(m => {
    const legal = legalMove(puzzle, primitives[m.family]?.move ?? '');
    if (!legal) throw new RangeError(`unknown primitive index ${m.family}`);
    const [real] = expandVirtualMoves(puzzle, [{family: legal.family, amount: legal.amount * m.amount, reversed: m.reversed}]);
    const reflected = plane ? plane.mirrorMove(real!) : real!;
    return puzzle.mapMoveForView(viewId, reflected);
  });
}

/**
 * A physical move as text in the workspace's own symbols: the view-relative move is named by the workspace primitive that
 * turns that family (or, for half turns, one that turns its half-turn family). The puzzle's canonical label is the fallback.
 */
export function formatPhysicalMove(puzzle: PuzzleDefinition, primitives: readonly Primitive[], viewId: string, move: Move): string {
  const named = puzzle.unmapMoveForView(viewId, move);
  const order = puzzle.familyOrder(named.family);
  const amount = ((named.amount % order) + order) % order || order;
  const suffix = (n: number) => `${n === 1 ? '' : n}${named.reversed ? "'" : ''}`;
  const find = (family: number, baseAmount = 1) =>
    primitives.find(p => {
      const l = legalMove(puzzle, p.move);
      return l?.family === family && l.amount === baseAmount;
    });
  // a family finer than a quarter turn (the 45° slices of the mixup cube) is named by its largest multiple primitive, as `M` for two steps and `M2` for four
  if (order > 4) {
    let multiple: {symbol: string; amount: number} | undefined;
    for (const p of primitives) {
      const l = legalMove(puzzle, p.move);
      if (l?.family === named.family && l.amount > 1 && amount % l.amount === 0 && l.amount > (multiple?.amount ?? 0)) multiple = {symbol: p.symbol, amount: l.amount};
    }
    if (multiple) return `${multiple.symbol}${suffix(amount / multiple.amount)}`;
  }
  const whole = find(named.family, 1);
  if (whole) return `${whole.symbol}${suffix(amount)}`;
  const half =
    amount === 2
      ? find(named.family + puzzle.familyCount, 1) ?? find(named.family, 2)
      : undefined;
  if (half) return `${half.symbol}${suffix(1)}`;
  const label = puzzle.legalMoves.find(m => m.family === named.family)?.id ?? String(named.family);
  return `${label}${suffix(amount)}`;
}

export function defaultCatalog(puzzle: PuzzleDefinition): PrimitiveCatalog {
  return buildCatalog(puzzle, puzzle.defaultPrimitives);
}

export function blockedMoveMessage(puzzleId: string, move: string, index: number, reason: string, phase: '' | 'setup ' = ''): string {
  const shortReason = puzzleId === "super-3x3x3"
    ? reason.replace(/ circle is not aligned:.*$/, " circle not aligned")
    : puzzleId === "mixup-3x3x3" ? "an edge blocks the slice"
    : /bandaged block/.test(reason) ? "cut would split a bandaged block" : "cut would split a piece";
  return `${move} is blocked at ${phase}step ${index + 1}: ${shortReason}`;
}
