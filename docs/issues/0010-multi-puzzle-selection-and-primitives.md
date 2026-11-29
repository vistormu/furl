# app only supports 3x3x3 without multi-puzzle selection or primitive definition

status: done

furl currently hardcodes the 3x3x3 experience as the only puzzle flow.

wanted: support multiple twisty puzzles and multiple named saved workspaces per puzzle, matching the approved `puzzles`, `collection`, `setup`, `workspace · settings` and `color picker` frames in [design](../design.md) and [0003](../decisions/0003-3x3x3-is-one-puzzle.md). `puzzles` shows a grid of puzzle definitions (thumbnail well and puzzle name only, no filler text). selecting a puzzle opens the dedicated `setup` screen preloaded with sane defaults (workspace `name`, `background` color trigger with the `A5` 2000s spectrum/hue/preset color picker, `default view`, puzzle-agnostic `symbol` / `move` primitives table with live 3d preview and legal-move picker, and `create workspace »`). `collection` lists saved named workspaces with their chosen well background and puzzle tag. inside a workspace, the breadcrumb `settings` link opens the same layout with auto-save, `reset defaults` and `delete workspace` (destructive actions execute immediately with a ~5 s undo banner per [web](/Users/vistor/piwa/hall/rulebooks/web.md)). keep the architecture puzzle-agnostic so 3×3×3 is just one puzzle definition among many.
