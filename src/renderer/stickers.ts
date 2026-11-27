// Sticker identity: a piece id plus the home face of the sticker on that piece (`CORNERS:0/U`). Stable under moves, colors and labels.
import {PIECE_BY_ID, PIECES_3X3, type PieceId} from '../domain/index.ts';

export type StickerId = `${PieceId}/${string}`;

export const stickerId = (piece: PieceId, face: string): StickerId => `${piece}/${face}`;

export function parseSticker(id: string): {piece: PieceId; face: string} | null {
  const at = id.lastIndexOf('/');
  if (at < 0) return null;
  const piece = id.slice(0, at) as PieceId, face = id.slice(at + 1);
  const info = PIECE_BY_ID.get(piece);
  return info && face.length === 1 && info.faces.includes(face) ? {piece, face} : null;
}

/** All 54 sticker ids in piece order. */
export const ALL_STICKERS: readonly StickerId[] = PIECES_3X3.flatMap(p => [...p.faces].map(face => stickerId(p.id, face)));
