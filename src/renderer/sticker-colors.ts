import * as THREE from 'three';
import {hexColor, resolveStickerColor, type StickerColors} from '../domain/cuboid.ts';

type StickerMeshes = {
  readonly group: THREE.Group;
  readonly stickers: ReadonlyMap<string, THREE.Mesh>;
};

/** Recolor home-face meshes in place, including the center marks that move with them. */
export function paintStickerColors(
  pieces: Iterable<StickerMeshes>,
  defaults: Readonly<Record<string, number>>,
  bodyColor: number,
  overrides?: StickerColors,
): void {
  const resolved = (face: string) => resolveStickerColor(face, hexColor(defaults[face] ?? 0xcccccc), overrides);
  const body = new THREE.Color(bodyColor);
  for (const {group, stickers} of pieces) {
    for (const [face, mesh] of stickers) {
      if (mesh.material instanceof THREE.MeshBasicMaterial) mesh.material.color.set(resolved(face));
    }
    for (const mesh of group.children) {
      const face = mesh.userData.tick;
      if (typeof face === 'string' && mesh instanceof THREE.Mesh && mesh.material instanceof THREE.MeshBasicMaterial)
        mesh.material.color.set(resolved(face)).lerp(body, 0.38);
    }
  }
}
