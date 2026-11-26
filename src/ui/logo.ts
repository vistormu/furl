import { Vector3 } from "three";
import {
  applyMoves,
  compileComposerText,
  PIECES_3X3,
  SOLVED_3X3,
} from "../domain/index.ts";
import { restingPoses } from "../renderer/index.ts";
import { normalOf, centerUp } from "../renderer/poses.ts";
import { STICKER_COLORS } from "../renderer/index.ts";
/** The brand artwork is the actual F U R L state, projected into a small SVG. */
export function logoSvg(): string {
  const sequence = compileComposerText("F U R L");
  if (!sequence.ok) throw new Error("invalid logo sequence");
  const poses = restingPoses(applyMoves(SOLVED_3X3, sequence.moves));
  const project = (v: Vector3) =>
    `${45 + (v.x - v.z) * 13},${40 - v.y * 16 + (v.x + v.z) * 7}`;
  const polygons: string[] = [];
  for (const piece of PIECES_3X3) {
    const pose = poses.get(piece.id)!;
    for (const face of piece.faces) {
      const normal = normalOf(face).applyQuaternion(pose.quaternion);
      if (Math.max(normal.x, normal.y, normal.z) < 0.9) continue;
      const up = centerUp(face).applyQuaternion(pose.quaternion);
      const right = new Vector3().crossVectors(up, normal);
      const center = pose.position.clone().addScaledVector(normal, 0.5);
      const points = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
        .map(([x, y]) =>
          project(
            center
              .clone()
              .addScaledVector(right, x! * 0.47)
              .addScaledVector(up, y! * 0.47),
          ),
        )
        .join(" ");
      polygons.push(
        `<polygon points="${points}" fill="#${STICKER_COLORS[face]!.toString(16).padStart(6, "0")}" stroke="#1a1a2e" stroke-width="1"/>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 80" role="img" aria-label="furl cube">${polygons.join("")}</svg>`;
}
