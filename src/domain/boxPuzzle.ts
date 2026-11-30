// Stub of the box-piece model (issue 0014). Every entry point throws until the implementation replaces this file; the boundary it must
// satisfy is `boxPieceContract.ts`, the behavior docs/shape-shifting.md, and the frozen laws tests/unit/boxPieceLaws.test.ts.
import {MECHANISM_2X3X4, type BoxPuzzle, type CreateBoxPuzzle} from './boxPieceContract.ts';

const notImplemented = (what: string): never => {
  throw new Error(`not implemented: ${what}`);
};

export const createBoxPuzzle: CreateBoxPuzzle = () => notImplemented('createBoxPuzzle');

/** The fisher/mf8 2×3×4. Every member throws until implemented. */
export const BOX_2X3X4: BoxPuzzle = new Proxy({} as BoxPuzzle, {get: (_, key) => notImplemented(`BOX_2X3X4.${String(key)}`)});

export {MECHANISM_2X3X4};
