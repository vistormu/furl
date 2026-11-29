# status

v0.2.1 ships the 2000s homepage with SQLite visitor counter, cross-device synced multi-puzzle workspaces with per-workspace libraries and editable view-relative primitives, the 3×3×2 domino cube on a puzzle-agnostic domain/renderer architecture, and floating bottom notice banners for non-editor errors, warnings and undo (issues 0003-0010 complete). `main` additionally ships the super 3×3×3 (crazy 0:0) and mixup 3×3×3 puzzles on puzzle-agnostic state-dependent move legality and shape-shifting rendering (issues [0011](issues/0011-super-3x3x3.md) and [0012](issues/0012-mixup-3x3x3.md) complete).

- contracts: [product](product.md), [language](language.md), [acceptance](acceptance.md), [architecture](architecture.md), [adding a puzzle](puzzles.md), [storage](storage.md), [design](design.md) (24 desktop and mobile screens approved on figma `app`, including home, puzzles, collection, setup and settings), [web stack](decisions/0001-web-stack.md), [3x3x3 is one puzzle](decisions/0003-3x3x3-is-one-puzzle.md) and [verification](verification.md).
- workflow: [agent workflow](process.md) defines the lineup, batch limits, fresh-context reviews, worktree isolation, recovery and local guard.
- evidence: [the parser/render experiment](audits/bend-parser-renderer.md) passes 106 laws and five browser configurations; [the storage experiment](audits/storage-sync.md) passes six domain laws and five browser configurations.
- open issues: [0001](issues/0001-preview-3x3-algorithms.md), [0002](issues/0002-reuse-saved-macros.md), [0013](issues/0013-generalize-puzzle-authoring.md).
