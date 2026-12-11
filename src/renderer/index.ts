import {CUBOID_STICKER_COLORS} from '../domain/cuboid.ts';
import {
  applyMove3x3x2, DOMINO_FAMILIES, PIECE_BY_ID_3X3X2, PIECES_3X3X2, registerDominoRenderer, SOLVED_3X3X2,
} from '../domain/puzzle3x3x2.ts';
import {registerPuzzleRenderer} from '../domain/puzzles.ts';
import {registerMixupRenderer} from '../domain/puzzleMixup3x3.ts';
import {BOX_2X3X4, BOX_3X4X5} from '../domain/boxPuzzle.ts';
import {CUBOID_CATALOG} from '../domain/cuboidCatalog.ts';
import {BANDAGED_3X3_CATALOG} from '../domain/bandagedCatalog.ts';
import {registerSuperRenderer} from '../domain/puzzleSuper3x3.ts';
import {CubeRenderer as CubeRendererClass} from './renderer.ts';
import {createCuboidVisualSpec, PuzzleSceneRenderer} from './scene.ts';
import {registerBoxPuzzleRenderer} from './box.ts';
import {registerBandaged3x3Renderer} from './bandaged3x3.ts';
import {registerCuboidPuzzleRenderer, toTurnDef} from './cuboid.ts';
import {createMixupVisualSpec} from './mixup3x3.ts';
import {createSuperVisualSpec} from './super3x3.ts';

registerPuzzleRenderer('3x3x3', options => new CubeRendererClass(options as never) as never);

const dominoVisualSpec = createCuboidVisualSpec({
  pieces: PIECES_3X3X2,
  pieceById: PIECE_BY_ID_3X3X2,
  colors: CUBOID_STICKER_COLORS,
  halfExtents: [1.5, 1.0, 1.5],
  solvedState: () => SOLVED_3X3X2,
  applyMove: applyMove3x3x2,
  turnDef: family => {
    const spec = DOMINO_FAMILIES[family];
    return spec && toTurnDef({axis: spec.axisVec, layers: spec.layers, sign: spec.sign, stepAngle: (2 * Math.PI) / spec.order});
  },
  viewHalf: 2.55,
});

const createDominoRenderer = (options: Parameters<typeof registerDominoRenderer>[0] extends (o: infer O) => unknown ? O : never) =>
  new PuzzleSceneRenderer(dominoVisualSpec, options);

registerDominoRenderer(createDominoRenderer);
registerPuzzleRenderer('3x3x2', createDominoRenderer);

const superVisualSpec = createSuperVisualSpec();
const createSuperRenderer = (options: Parameters<typeof registerSuperRenderer>[0] extends (o: infer O) => unknown ? O : never) =>
  new PuzzleSceneRenderer(superVisualSpec, options);

registerSuperRenderer(createSuperRenderer);
registerPuzzleRenderer('super-3x3x3', createSuperRenderer);

const mixupVisualSpec = createMixupVisualSpec();
const createMixupRenderer = (options: Parameters<typeof registerMixupRenderer>[0] extends (o: infer O) => unknown ? O : never) =>
  new PuzzleSceneRenderer(mixupVisualSpec, options);

registerMixupRenderer(createMixupRenderer);
registerPuzzleRenderer('mixup-3x3x3', createMixupRenderer);
for (const p of CUBOID_CATALOG) registerCuboidPuzzleRenderer(p);
registerBoxPuzzleRenderer(BOX_2X3X4);
registerBoxPuzzleRenderer(BOX_3X4X5);
for (const p of BANDAGED_3X3_CATALOG) registerBandaged3x3Renderer(p);

export {CubeRenderer, createCubeRenderer, STICKER_COLORS, type CubeRendererOptions, type TurnAnimation} from './renderer.ts';
export {createCuboidVisualSpec, PuzzleSceneRenderer, type CuboidTurnDef, type CuboidVisualConfig, type PieceVisual, type PuzzleVisualSpec} from './scene.ts';
export {CAMERA_DISTANCE, CANONICAL_DIRECTIONS, canonicalUp, nearestCanonical, nearestCanonicalPose, stepCanonical, stepPose, type CameraPose, type CameraStep} from './camera.ts';
export {ALL_STICKERS, parseSticker, stickerId, type StickerId} from './stickers.ts';
export {computePiecePoses, restingPoses, TURN_GEOMETRY, type Pose, type TurnPose} from './poses.ts';
export {
  activeFocusId, arcPath, COLOR_DIM, COLOR_FOCUS, COLOR_HALO, computeOverlay, cycleAnchors, fadeOpacity, FADE_OPACITY, focusSet, isCycleVisible, isOccluded, overlayVisible, slotAnchor,
  type AnalyticsOverlayState, type CycleAnchor, type OverlayItem, type SlotAnchor,
} from './analytics.ts';
export {createCuboidPuzzleVisualSpec, registerCuboidPuzzleRenderer, toTurnDef} from './cuboid.ts';
export {CIRCLE_RADIUS, createSuperVisualSpec, insetPolygon, splitSquare} from './super3x3.ts';
export {CENTER_DEPTH, createMixupVisualSpec, MIXUP_C, MIXUP_H, MIXUP_OUTER, mixupPieceShape, type PieceShape, type StickerShape} from './mixup3x3.ts';
export {createBoxVisualSpec, registerBoxPuzzleRenderer} from './box.ts';
export {blockNeighbours, createBandaged3x3VisualSpec, fusedEdgePositions, fusedStickerGeometry, registerBandaged3x3Renderer} from './bandaged3x3.ts';
export {createFlatView, FLAT_FACES, FLAT_MARGIN, FLAT_ORDER, FLAT_PANEL_GAP, FLAT_SEAM, flatLayout, FlatView, faceOfNormal, netCycleItems, netMarkItems, netPoint, panelCamera, seamsSvg, type FlatFrame, type FlatLayout, type FlatSlot, type FlatSource} from './flat.ts';
