# parser, private bindings and 3d rendering

measured 2026-11-25. the agreed text forms parse in bend, saved definitions retain private locals, and a three.js WebGL viewer animates the resulting exact bend state. all five browser configurations pass. the research gate checks 106 laws; this is evidence for the proposed [architecture](../architecture.md), not proof of the complete parser, renderer or application.

## parser and puzzle boundary

[the lexer](../../research/parser/lex.bend) and [parser](../../research/parser/parse.bend) run in bend. a small typescript boundary supplies unicode character classes and UTF-16 source offsets. bend owns token accumulation, names, numbers, groups, postfix operations, bracket operations, selected-puzzle alias lookup and diagnostic classification. the unicode classifier and its metadata are trusted input to the parser, covered by runtime tests rather than proofs.

the parser returns a structured expression or a diagnostic with a half-open source range and an incomplete/invalid distinction. an unfinished group or `$` at end of input is incomplete; malformed characters, delimiters, counts and unknown primitives are invalid. an undefined `$name` is syntactically valid and fails binding separately, with the owning definition and source range retained.

primitive families come from the selected puzzle catalog. the 3×3 catalog covers six faces, six wide turns, `M E S` and `x y z`; lowercase face aliases map to their wide turns. a different catalog accepts its own tokens without reserving cube letters globally. this experiment deliberately uses whitespace between adjacent letter-only primitive tokens; punctuation delimits itself.

signed primitive operations retain family and amount. `R2` is one half-turn and therefore one playback step; `(R)2` is two separate turns. grouped and bracketed repetition is structural, and postfix operations apply left to right. canonical inverse-half-turn spelling is `R2'`. the language does not silently reinterpret `R'2` as grouped repetition.

flat compositions use a balanced forest when forming binary expression nodes. a 1,000-turn flat expression compiles without exhausting the 128-level nesting envelope merely because it is a long list. repeated text, primitive amounts and nested syntax still have separate experimental resource limits.

## private scopes and full dependency checks

[lowering](../../research/parser/lower.bend) resolves names against `(owning sequence, name)` and emits keys `LocalKey{scope, id}` or `SavedKey{id}`. the reusable [resolver and proofs](../../research/parser/REFERENCE-LAWS.bend) are instantiated for those qualified local identities. entering a saved entry never substitutes the caller's local environment.

a fixture saves `$setup R $setup'` with private `$setup = R U`, then calls it from a definition whose `$setup = F`. the result is `F R U R U' R'`; changing the caller to `B` changes only that initial `F`. a callee lacking its own `$setup` cannot borrow the caller's binding. unicode names, case sensitivity and ordinary destination-scope paste semantics are covered by the same lookup model.

graph validation includes stored but unused local definitions and linked aliases. it uses a separate augmented validation graph so unused dependencies are checked without adding their moves to the executed expression. fixtures reject unused local self/indirect cycles, unused library cycles and missing saved IDs. the graph augmentation and name lowering are tested boundaries, not universal graph-publication proofs.

## proofs and exact cube state

[puzzle-neutral sequence terms](../../research/parser/core.bend) retain primitive family, amount and inverse direction. the existing bounded and reference proof contracts were instantiated for them and qualified local IDs; their denotations do not assume quarter turns. the instantiation is committed research code, not an additional unverified typescript expansion engine.

49 inherited/generic laws and two fixed parser/scope laws pass the stronger bend kernel check. the fixed laws anchor half-turn parsing and a same-name lookup in two scopes; they are not a general proof that all accepted text means the intended expression.

[a generated 3×3 module](../../research/parser/generate-puzzle.ts) supplies 18 move families with exact piece identities and corner, edge and marked-center orientation. 55 laws check both inverse orders, four quarter turns and a fixed full commutator state. amounts reduce modulo four inside this cube-specific module; that rule does not live in the shared language. a separate three-position toy interpretation verifies that the language can retain third-turn primitives.

tables and 26 frozen full-state fixtures come from pinned cubing.js 0.66.1 transformations, including center orientation rather than the visually reduced default pattern. 100 additional generated expressions agree with cubing.js at runtime. the shared provenance of the cube tables and oracle remains an assumption; this is not a new independent proof of physical cube mechanics.

## renderer evidence

[the three.js renderer](../../research/parser/render.ts) consumes decoded exact state and primitive-turn metadata. it never writes mesh transforms back into puzzle state. each of 26 pieces has a stable mesh identity, sticker geometry and a pose derived from its exact slot/orientation; centers have visible directional marks.

animation applies rigid layer rotations rather than interpolating straight lines between piece centers. 108 forward/inverse/half/three-quarter transition combinations across all 18 families meet their exact bend endpoints in position and orientation. independent midpoint fixtures check the circular path of an `R` corner and inclusion of the middle layer in `Rw`. whole-puzzle rotations are actual fixed-frame moves, separate from camera changes.

actual WebGL drawing is checked for non-background pixels. browser checks also inspect rendered piece poses, change the camera without changing exact state, exercise forward/backward steps and keyboard/touch activation, keep the last valid state when notation becomes invalid, and reject stale animation callbacks after editing. screenshots were captured, and the chromium frame was visually inspected. this is a research viewer, not an approved visual design or full analytics implementation.

firefox exposed a request-animation-frame timestamp slightly earlier than the captured start time. clamping progress at both zero and one fixed the observed error without changing puzzle logic.

## deliberate faults

| fault | detection |
| --- | --- |
| parse a conjugate as a commutator | written parser fixture detects it; the semantic proof gate still passes |
| ignore the owner scope during name lookup | fixed private-scope proof rejects it |
| reverse the rendered turn arc | independent rendered-midpoint assertion distinguishes it |
| disconnect the next-turn handler | browser cursor assertion distinguishes it |

parser, unicode metadata, name lowering, graph augmentation, codecs, javascript generation, camera/animation code and WebGL remain tested boundaries. the general bounded expansion and reference-substitution proofs begin at validated structured inputs. the browser harness's orchestration code is not a decision to move authoritative app transitions into typescript.

## environment and reproduction

macos 27.2.1 arm64; bend 2.0.40, lean 4.34.0, bun 1.4.5, cubing.js 0.66.1, three.js 0.170.0, playwright 1.65.1 and typescript 7.0.2. all package dependencies are local and locked. temporary bend/lean/browser tools were reused; no global installations or chezmoi/mise changes were made.

chromium 159.0.8154.6, firefox 159.0, webkit 27.2, chromium Pixel 7 emulation and webkit iphone 15 emulation all pass. this is not physical-phone or branded-stable-browser evidence. firefox uses the previously documented temporary app-data isolation.

the final warm checks took about 140 ms for sequence/parser/scope proofs and 187 ms for generated cube proofs. the unminified research bundle, including tests and three.js, was 1,144,493 bytes. no production size, memory or responsiveness budget is established by those single local observations.

from `research/parser`:

```sh
BUN_INSTALL_CACHE_DIR=/tmp/furl-bun-cache bun install --frozen-lockfile
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/private/tmp/furl-playwright-browsers BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run check.ts
```

[the check](../../research/parser/check.ts) builds the cube fixture, checks both proof entries, emits bend modules, checks strict types, verifies fixtures and deliberate faults, and runs the browser experiments on a loopback-only server. generated modules and `results/` are ignored. `freeze-puzzle.ts` is an explicit oracle-maintenance tool and is not called by the check.

research envelopes are 32,768 UTF-16 units per text, 65,536 combined across supplied definitions, 100 definitions, 1,000 bindings, 64 primitive aliases, 128 syntax/resolution nesting levels and a count cap of 1,000,000. lowering and expansion receive 100,000 tasks, resolution 20,000, and ordinary output 10,000 operations. these are fixture limits, not adopted product caps or a guarantee that all values within every individual cap succeed.

## sources

- [the agreed language](../language.md) and [product behavior](../product.md).
- the bend 2.0.40 packaged guide and checked sequence contracts in [the previous proof audit](bend-sequence-proofs.md).
- [three.js documentation](https://threejs.org/docs/), with APIs checked against installed 0.170.0 types.
- [cubing.js source](https://github.com/cubing/cubing.js), with installed 0.66.1 transformations used for oracle tables and fixtures.
