# changing default view does not rewrite saved sequences

status: closed
category: improve

changing a workspace's `default view` (for example, from `UFR` to `UBR`) changes the view-relative move frame without updating existing saved sequences, silently turning them into different physical moves (and breaking legal sequences on bandaged cubes).

wanted:
- when `default view` changes in workspace settings (`oldView` → `newView`), rewrite move tokens in the workspace's saved sequences (and literal move tokens in `player`/`result` embed blocks of linked guides) from `oldView` into `newView` via `unmapMoveForView(newView, mapMoveForView(oldView, move))`, preserving comments, `$refs`, commutators, conjugates, repetitions, and local `$var` definitions.
- keep standard face primitives view-relative (`R` stays right face in the new view), while remapping custom non-standard primitive symbols to preserve their physical move.
- show the 5s undo banner so changing `default view` is immediately reversible.
