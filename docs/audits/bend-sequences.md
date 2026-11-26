# bend sequence experiment

measured 2026-11-25. bend supports the structured sequence operations in this fixture, with 18 kernel-checked laws and passing javascript tests in three browser engines and two phone emulations. the important remaining proof gap is the separate bounded expander and reference resolver: their behavior is tested, not established by the general expansion theorem.

## scope

[the expression model](../../research/sequence/core.bend) supports empty expressions, primitive moves, ordered composition, inversion, fixed repetition, conjugates and commutators. no text syntax or editor interaction is selected. conjugation means `A B A'`; a commutator means `A B A' B'`. backward expansion reverses chronological order and inverts primitive moves.

two toy puzzles share a four-position state: one cycles four positions and the other cycles three, leaving the fourth fixed. a second move swaps two positions, making order observable. these are not implementations of pyraminx or skewb. they demonstrate that the sequence operations need not assume quarter turns; they do not establish arbitrary puzzle support.

[reference resolution](../../research/sequence/resolve.bend) is a separate bend stage. it replaces references with expressions before expansion, distinguishes local and saved numeric identities, rejects missing references and direct or indirect cycles, and preserves repeated uses of one binding. it uses one explicit local scope and a separate saved namespace as a research fixture. nested lexical scope, binding syntax, duplicate definitions, per-library-entry local scopes and persistence remain unspecified. there is no display-name matching.

[bounded expansion](../../research/sequence/bounds.bend) uses a fuel-limited worklist instead of recursive expression calls. it limits emitted moves, visited nesting and total expansion tasks. reference resolution has its own task and depth budgets. exhausted limits return typed failure constructors without a truncated successful sequence.

## proof coverage

[the laws](../../research/sequence/LAWS.bend) and [proofs](../../research/sequence/PROOF.bend) pass bend 2.0.40 `--verdict` with lean 4.34.0. helper laws establish transformation identity and associativity and the interpretation of list concatenation and repetition.

`expansion_preserves_effect` proves, for every finite expression, either direction and either toy puzzle, that interpreting the unbounded expanded move list equals direct expression evaluation. the latter composes transformations and never builds a move list. the theorem is structural rather than restricted to the tested examples.

`moves_inverse` proves that reversing any move list and inverting its primitives undoes its effect. `expanded_inverse` applies this to every expanded expression. the inverse theorem covers canonical reversal of the expanded list; equivalence of backward AST expansion with that canonical list is tested across the corpus, not separately proved as a general list equality.

concrete quarter-turn and third-turn laws anchor intended primitive behavior, so an implementation where every primitive does nothing is not acceptable. a small resource law proves that one primitive with zero output budget fails.

these laws do not prove correctness of the bounded worklist algorithm, reference substitution, resource accounting in general, javascript code generation, external values entering from javascript or real puzzle definitions. importing those modules into the proof entry point checks their bend definitions and termination; it does not supply unstated semantic laws.

## runtime evidence and deliberate faults

[the shared runtime suite](../../research/sequence/cases.ts) checks nine written fixtures and 200 deterministic generated expressions, both directions and both toy puzzles. an independent typescript reference expands ordinary arrays and evaluates numeric position mappings. checks cover primitive order, direct and expanded effects, inverse restoration, bounded/unbounded equality on successful cases, small output budgets and puzzle-specific move order.

reference cases exercise reuse, inverted reuse, changing a local definition, nested saved references, separate namespaces, missing IDs, direct cycles, mixed local/saved cycles and the absence of false cycles between sibling uses. an acyclic doubling reference graph is rejected when resolution work runs out.

adversarial cases include 1,000 nested inversions, 30 nested doublings, zero budgets and a billion repetitions of an empty expression. the last case reaches the work limit even though it emits no moves. output limits alone cannot bound expansion cost.

three deliberately faulty variants were checked without weakening the contracts:

| fault | observed detection |
| --- | --- |
| an inverse expression leaves direction unchanged | `expansion_preserves_effect` fails, nonzero compiler exit |
| bounded backward composition visits operands in forward order | proof gate still passes; ordinary expected-order test detects the error |
| reference resolver omits cycle detection | ordinary cycle test detects a work-limit failure instead of the required cycle error |

this demonstrates why passing proofs of the unbounded model must not be described as proof of the bounded implementation or reference resolver.

## browsers and measurements

all runtime cases pass in chromium 159.0.8154.6, firefox 159.0, webkit 27.2, chromium with Pixel 7 emulation and webkit with iphone 15 emulation. the experiment runs computations on a minimal browser page; it does not test an editor or playback controls. phone emulation runs on the same mac and does not measure physical phone performance.

on macos 27.2.1 arm64 with bun 1.4.5, the warm proof check took 141 ms. the combined unminified browser test bundle was 57,060 bytes. playwright is pinned at 1.65.1, typescript at 7.0.2 and the bun types at 1.4.5. no global tools or chezmoi/mise configuration changed; existing temporary bend, lean and browser downloads were reused. firefox uses the isolated temporary app-data workaround recorded in [the cube experiment](bend-cube-browser.md).

three samples per configuration expanded a simple repeated primitive and traversed the resulting list. 10,000 moves took about 0.3–2 ms in the browser configurations; 100,000 took about 4.6–21 ms. browser timer resolution rounds some small measurements to zero. bun took about 0.7–1.1 ms and 11–17 ms respectively. these are local observations on a simple repeated atom, not an app latency guarantee, a memory benchmark or a comparison of languages.

## proposed budgets and next work

(proposed) start further experiments with 10,000 emitted primitive moves, 128 visited nesting levels and 100,000 expansion tasks. the existing resolver fixture uses 20,000 resolution tasks and 128 levels. these are provisional research budgets, not agreed product limits. reaching any one limit rejects the operation; an expression below the output cap may still exhaust work or depth.

reference lookup is an association-list traversal and is not counted as an individual task per binding. source decoding, the size of the binding environment and final list traversal also need explicit bounds before treating this as an app responsiveness guarantee. a production interface must validate foreign javascript values and natural-number budgets.

next, prove that a successful bounded expansion matches the semantic model and establish reference-resolution contracts. then choose sequence-engine ownership and product limits using the owner's bend preference. the experiment supplies evidence for that choice without settling text syntax, lexical scope or error presentation.

## reproduction

from `research/sequence`:

```sh
BUN_INSTALL_CACHE_DIR=/tmp/furl-bun-cache bun install --frozen-lockfile
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/private/tmp/furl-playwright-browsers BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run check.ts
```

[the check entry point](../../research/sequence/check.ts) checks the kernel verdict, emits javascript, checks strict types, runs the shared suite, verifies deliberate faults and executes the suite in all five browser configurations. it needs permission to bind a loopback-only server and launch test browsers. it writes ignored generated modules and `results/measurements.json`; the observations above persist independently of temporary artifacts. obtain the temporary toolchains using [the toolchain experiment](bend-experiment.md) and browser setup in [the cube experiment](bend-cube-browser.md).

## sources

- the bend 2.0.40 packaged guide and Base equality definitions were used for proofs, affine quantities, structural termination and javascript representation; [upstream guide](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md).
- [product behavior](../product.md) supplies sequence operations, linked identities, cycle rejection and finite expansion requirements.
