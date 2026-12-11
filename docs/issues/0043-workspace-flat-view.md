# workspace needs an expanded flat view of all six faces below cube view

status: open

in the workspace, `cube view` shows a single 3D angle at a time. users want to see all six faces at once below `cube view` so they can inspect the full state and analytics effects across the whole puzzle without rotating the camera.

wanted:
- **workspace window (`flat view`):**
  - always visible below `cube view` as its own `A5` boxed section with an **orange** header titled `flat view` (no collapse toggle, no extra subtitle or filler text).
  - read-only (no pointer or keyboard interaction on the flat view itself).
  - dims in place alongside `cube view` when notation is invalid, and matches the workspace's chosen well background color.
  - works cleanly on both desktop (`860px` column) and phone (`390px` viewport) without horizontal overflow.
- **6-view orthographic cross in canonical orientation:**
  - arrange the six canonical faces in the standard unfolded cross layout: `U` on top, `L F R B` across the middle row, `D` on the bottom, with standard unfolded up-vectors (`U` up = `-Z`, `L/F/R/B` up = `+Y`, `D` up = `+Z`) and one shared orthographic scale across all six faces.
  - render from the puzzle's real 3D geometry so every puzzle family works accurately without duplicate 2D geometry:
    - standard cuboids (`2×2×2`–`9×9×9`, `3×3×2`, `2×2×3`, `3×3×4`) render as a crisp 2D sticker net with true face aspect ratios;
    - bandaged `pocket-cube` renders fused blocks and seamless fused stickers;
    - `super-3×3×3` renders inner center circles and wedges;
    - shape-shifting states (`2×3×4`, `3×4×5`, `mixup-3×3×3`) remain geometrically accurate and readable across all 6 orthographic views (protruding layers and 45° slices stay visible without clipping into neighboring panels).
  - live-synced with `cube view`: updates on playback, stepping, scrubbing, reset, simplified toggle, and sticker labels (paper adhesive patches appear on the corresponding face stickers).
- **analytics synced with `cube view`:**
  - when `analytics` is toggled on in `cube view`, `flat view` shows:
    - unaffected/unfocused dimming synced with `cube view` (including live hover preview and click-locked focus from `cube view`);
    - orientation arcs on each face for in-place rotations/twists/flips;
    - a single shared 2D overlay over the whole `U / L F R B / D` cross drawing cycle arrows (and open paths for bandaged/box puzzles) connecting moving pieces across faces in `cube view`'s white-halo + arrowhead style (`#4E6294` dimmed, `#1A1A2E` focused, double-headed for 2-cycles, origin dot + single-headed for 3+-cycles).
- **verification & docs:**
  - unit tests for the cross layout / orthographic projection / cross-face overlay geometry.
  - e2e coverage verifying `flat view` renders below `cube view` (including desktop & mobile, analytics enabled, bandaged `pocket-cube`, `super-3×3×3`, and a shape-shifted state).
  - flip this issue to `status: done` and update `docs/status.md`.

candidate: v0.6.0
