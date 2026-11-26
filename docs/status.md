# status

T0 and T1 are complete on main. next tasks are parallel feature tasks T2 (simplifier and playback state machine), T3 (storage, sync server and offline PWA) and T4 (Three.js 3D cube and analytics renderer) in [implementation](implementation.md), each in an isolated worktree.

- contracts: [product](product.md), [language](language.md), [acceptance](acceptance.md), [architecture](architecture.md), [storage](storage.md), [design](design.md) (all 13 desktop and mobile screens approved on figma `app`), [web stack](decisions/0001-web-stack.md) and [verification](verification.md).
- workflow: [agent workflow](process.md) defines the lineup, batch limits, fresh-context reviews, worktree isolation, recovery and local guard.
- evidence: [the parser/render experiment](audits/bend-parser-renderer.md) passes 106 laws and five browser configurations; [the storage experiment](audits/storage-sync.md) passes six domain laws and five browser configurations.
- open issues: [0001](issues/0001-preview-3x3-algorithms.md), [0002](issues/0002-reuse-saved-macros.md).
