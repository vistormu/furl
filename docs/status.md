# status

v0.2 compliance and polish (T7–T8, through `cb7403f` specs, Figma `app` frames, camera orientation/2-cycle/icon/flicker fixes and root `justfile`) are complete on main and pass `bun run check` across all Bend proofs, strict typechecking, unit tests, Vite PWA/server builds and five-browser Playwright acceptance checks. real-device desktop/phone testing and homelab deployment wiring (tailnet/TLS routing, service supervisor and backup cron schedule) remain next.

- contracts: [product](product.md), [language](language.md), [acceptance](acceptance.md), [architecture](architecture.md), [storage](storage.md), [design](design.md) (all 13 desktop and mobile screens approved on figma `app`), [web stack](decisions/0001-web-stack.md) and [verification](verification.md).
- workflow: [agent workflow](process.md) defines the lineup, batch limits, fresh-context reviews, worktree isolation, recovery and local guard.
- evidence: [the parser/render experiment](audits/bend-parser-renderer.md) passes 106 laws and five browser configurations; [the storage experiment](audits/storage-sync.md) passes six domain laws and five browser configurations.
- open issues: [0001](issues/0001-preview-3x3-algorithms.md), [0002](issues/0002-reuse-saved-macros.md), [0003](issues/0003-phone-inputs-zoom-on-focus.md), [0004](issues/0004-phone-sequence-rename-input-glitch.md), [0005](issues/0005-enter-does-not-autocomplete-library-name.md), [0006](issues/0006-typed-library-name-shows-undefined-without-enter.md), [0007](issues/0007-sequences-window-opens-to-new-sequence.md).
