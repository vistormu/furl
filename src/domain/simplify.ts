import {CUBE_3X3_GEOMETRY} from './cube3x3-geometry.ts';
import {createSimplifier} from './simplify-legal.ts';

export const simplifyMoves = createSimplifier(CUBE_3X3_GEOMETRY);
