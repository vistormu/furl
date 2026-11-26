# bend and typescript cube experiment

measured 2026-11-25. both implementations execute the same six face turns correctly under the checks below, and bend-generated javascript works in chromium, firefox and webkit. this supports using bend for browser puzzle logic; it does not settle engine ownership or prove the whole app.

## environment and scope

macos 27.2.1 arm64, bun 1.4.5, bend 2.0.40, lean 4.34.0, cubing.js 0.66.1, playwright 1.65.1 and typescript 7.0.2. dependencies are pinned in [the research package](../../research/cube-browser/package.json) and its `bun.lock`. bend, lean and playwright browsers were unpacked in temporary directories; no global software installation or chezmoi/mise change was made. bend uses its compiler cache under `~/.bend` as noted in [the toolchain experiment](bend-experiment.md).

one Codex session wrote both implementations and the checks; there were no delegated agents or owner interventions. exact model identity, token cost and development time were not instrumented. this is a feasibility comparison, not an agent benchmark.

[the experiment](../../research/cube-browser/check.ts) covers all 26 visible 3×3 pieces: eight corners with three orientations, twelve edges with two, and six marked centers with four. it supports `U R F D L B`, their inverses and half turns. the interactive sequence is `R U R' U'`. notation composition, slices, wide turns, whole-puzzle rotations and other puzzle families are outside this fixture.

## implementations and oracle

[bend generation](../../research/cube-browser/generate.ts) emits fixed permutations of 72 `U32` fields: three marker tokens per corner, two per edge and four per center. field values retain piece identity and orientation. moves do no floating-point arithmetic. generated bend and javascript are reproducible build artifacts under the ignored `generated/` directory.

[typescript](../../research/cube-browser/geometry.ts) instead rotates integer coordinates and direction vectors, then decodes piece positions and orientations. it does not read bend's move tables. both feed a shared snapshot contract and an independent svg cube-net viewer; each selected engine owns its own exact state. the viewer only consumes snapshots.

[frozen move tables](../../research/cube-browser/move-tables.json) and [nine expected states](../../research/cube-browser/fixtures.json) were extracted once from cubing.js 0.66.1. the tests do not regenerate expected states from either implementation. they also compare 100 deterministic sequences of up to 48 turns with cubing.js transformations at runtime. the geometry implementation provides a different algorithmic cross-check, but the bend tables and frozen fixtures share cubing.js provenance; they are not separately authored physical-puzzle proofs.

use `algToTransformation().transformationData` for the oracle. the default cubing.js pattern marks ordinary center orientation as visually irrelevant with `orientationMod: 1`; comparing that pattern would lose the marked-center behavior being tested.

## proofs and fault detection

20 bend laws pass `--verdict`: each face turn followed by its inverse in both orders, four identical quarter turns, the full commutator followed by its inverse for arbitrary state, and the complete expected commutator state from solved. these apply to the generated bend definitions, not to the typescript geometry implementation, javascript code generator, adapter, parser or viewer.

arbitrary state here means arbitrary values in the 72 fields, not a proof that an input is a physically reachable cube. inverse and fourth-power laws alone do not establish the intended move. the expected-state law is necessary: replacing both `R` and `R'` with identity functions preserves their inverse laws but fails `expected_commutator` with exit 1 and `SOME PROOFS FAIL`.

normal integration checks compare all piece positions and orientations, execute inverse turns from final states and compare every recovered prefix, verify snapshot/bend round trips, and reject unsupported notation, missing numeric fields and inconsistent piece identities. malformed external javascript values are outside bend's type guarantee; [the adapter](../../research/cube-browser/bend-adapter.ts) validates decoded snapshots at the boundary.

two injected browser faults are detected by the ordinary expected-state assertions: disconnecting the next-turn click handler, and replacing decoded corner twists with zero. these run on every browser configuration. the logic fault is tested on a temporary copy without changing the checked laws.

initial checks caught a field-prefix collision between corners and centers and an opposite corner-orientation convention in the geometry decoder. browser tests also caught an incorrect coordinate assumption in a visual assertion; the check now tests the center arrow's required rotation independently of layout coordinates.

## browser evidence

| configuration | browser version | result |
| --- | --- | --- |
| chromium desktop | 159.0.8154.6 | both engines pass |
| firefox desktop | 159.0 | both engines pass |
| webkit desktop | 27.2 | both engines pass |
| android emulation, chromium | 159.0.8154.6 | both engines pass, touch taps used |
| iphone emulation, webkit | 27.2 | both engines pass, touch taps used |

all nine full-state fixtures execute inside each browser, including an `F` turn that flips edges and a sequence using all six faces. the browser controller checks every forward and backward step of the commutator, scrub and reset, keyboard activation, disabled endpoint controls, effect highlighting, visible piece identities, one independently specified sticker color and center-arrow orientation. page errors must be absent. screenshots were captured for both engines in every configuration, and the chromium bend screenshot was visually inspected.

firefox initially exited with `Could not find profile folder` before executing the experiment. isolating its app data with a fresh temporary `CFFIXED_USER_HOME` resolved the failure. its content sandbox remains enabled; no system privacy settings or personal browser profiles were changed. the workaround is consistent with [the upstream playwright report](https://github.com/microsoft/playwright/issues/42768).

these are playwright browser builds and emulated phones, not evidence from branded stable safari/chrome or physical iphone/android hardware. the viewer is an svg net, not three.js or cubing.js animation; 3d geometry, camera behavior and animation remain untested.

## measured costs

on the final successful run, generation took 9.4 ms, strict type checking 70.6 ms, the cached-kernel proof check 141.7 ms, javascript emission 86.6 ms and browser bundling 4.0 ms. these are single warm local observations, not cold-install or statistically established build costs. emitted bend javascript was 48,880 bytes; the unminified combined browser bundle was 51,888 bytes. each browser's interaction-and-fault suite took about 0.9–1.3 seconds after launch and context creation.

five warm bun samples of 10,000 turns took 1.24–2.30 ms for emitted bend and 6.76–9.17 ms for typescript geometry. those algorithms deliberately differ: unrolled permutations versus coordinate rotations. this does not establish a bend language advantage, browser latency or an app performance budget. correctness checks cover the timed results too.

## reproduction

from `research/cube-browser`, install only local dependencies and temporary test browsers:

```sh
BUN_INSTALL_CACHE_DIR=/tmp/furl-bun-cache bun install --frozen-lockfile
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/furl-playwright-browsers bun node_modules/playwright/cli.js install chromium firefox webkit
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/private/tmp/furl-playwright-browsers BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run check.ts
```

obtain bend and lean as in [the toolchain experiment](bend-experiment.md), or point these variables at equivalent managed toolchains. the check needs permission to bind a loopback-only test server and start browser subprocesses. it regenerates the fixture implementation, runs proofs and types, checks the core and browser behavior, verifies injected faults, and writes `results/measurements.json` and screenshots. results and generated files are ignored; the observations above retain the evidence if temporary files disappear.

## implication for the decision

bend need not be confined to a separate reference model: the same definitions checked by its proof system can run in the browser and supply exact puzzle state to a typescript viewer. this experiment found no interoperability blocker for that arrangement.

the typescript alternative also passes every behavioral check. a proof of bend used only as its reference would not become a proof of that implementation. neither result proves parser semantics, linked-sequence expansion, arbitrary puzzle definitions, state-dependent move legality, persistence or actual rendered animation. these remain architecture and verification work; numerical expansion limits are not established here.

## sources

- [bend guide](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md), with the guide packaged in 2.0.40 used for syntax and interoperability.
- [cubing.js transformations](https://js.cubing.net/cubing/kpuzzle/); the installed 0.66.1 puzzle definition and Reid piece ordering supplied the frozen tables and fixtures.
- [playwright browser documentation](https://playwright.dev/docs/browsers), for browser installation and engine/emulation boundaries.
- [playwright firefox app-data issue](https://github.com/microsoft/playwright/issues/42768), for the isolated temporary app-data workaround.
