# 2x3x4 and 3x4x5 big faces are blue and green instead of red and orange

status: open

the 2×3×4 (`2x3x4`) and 3×4×5 (`3x4x5`) shape-shifting cuboids currently inherit `CUBOID_STICKER_COLORS` (`F=blue, B=green, R=red, L=orange`), which puts blue and green on the big faces (`F/B`: 3×4 on 2×3×4, 4×5 on 3×4×5) and red and orange on the medium faces (`L/R`: 2×4 on 2×3×4, 3×5 on 3×4×5). on the physical puzzles, the big faces are red and orange.

wanted:
- update the face color scheme for `2x3x4` and `3x4x5` (preserving `U=yellow, D=white` and Western chirality with `R=green`):
  - `U`: yellow (`0xf2c200`)
  - `D`: white (`0xf4f4f4`)
  - `F`: red (`0xd8342c`) — big face
  - `B`: orange (`0xf08a00`) — big face
  - `R`: green (`0x1e9e4a`) — medium face
  - `L`: blue (`0x2457d6`) — medium face
- keep the color table in one authoritative place shared by domain sticker metadata (`describeSticker` in `src/domain/boxPuzzle.ts`) and 3D rendering (`src/renderer/box.ts`), so the 3D view, thumbnails, and flat view all match automatically.
- update/add unit tests covering `describeSticker` color hexes for both `2x3x4` and `3x4x5`.
- flip this issue to `status: done` and update `docs/status.md`.

candidate: v0.6.0
