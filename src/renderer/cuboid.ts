// Renderer side of `createCuboidPuzzle`: turns the plain-data description of a generated cuboid puzzle into a Three.js visual spec
// and registers its renderer. Kept out of `src/domain` so the sync server's bundle never reaches Three.js.
import * as THREE from 'three';
import type {CuboidPuzzle, CuboidTurnData} from '../domain/cuboidPuzzle.ts';
import {registerPuzzleRenderer} from '../domain/puzzles.ts';
import {createCuboidVisualSpec, PuzzleSceneRenderer, type CuboidTurnDef, type PuzzleVisualSpec} from './scene.ts';

/** A family's plain turn data as the scene's turn definition. */
export const toTurnDef = (data: CuboidTurnData): CuboidTurnDef => ({
  axis: new THREE.Vector3(...data.axis),
  layers: data.layers,
  sign: data.sign,
  stepAngle: data.stepAngle,
});

export function createCuboidPuzzleVisualSpec(puzzle: CuboidPuzzle): PuzzleVisualSpec {
  return createCuboidVisualSpec({
    pieces: puzzle.pieces,
    pieceById: puzzle.pieceById,
    colors: puzzle.colors,
    halfExtents: puzzle.halfExtents as [number, number, number],
    solvedState: () => puzzle.solved,
    applyMove: puzzle.applyMove,
    turnDef: family => {
      const data = puzzle.turnData(family);
      return data && toTurnDef(data);
    },
    viewHalf: puzzle.viewHalf,
  });
}

/** Gives a generated cuboid puzzle its scene renderer and registers it in the renderer registry. */
export function registerCuboidPuzzleRenderer(puzzle: CuboidPuzzle): void {
  const spec = createCuboidPuzzleVisualSpec(puzzle);
  const factory = (options: Parameters<typeof puzzle.setRenderer>[0] extends (o: infer O) => unknown ? O : never) => new PuzzleSceneRenderer(spec, options);
  puzzle.setRenderer(factory);
  registerPuzzleRenderer(puzzle.definition.id, factory);
}
