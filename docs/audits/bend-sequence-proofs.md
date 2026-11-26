# bounded sequence and reference proofs

measured 2026-11-25. the sequence research now has 66 laws passing bend's stronger kernel check. successful bounded expansion preserves the exact primitive list, respects its output cap, and successful reference resolution matches a separate recursive substitution specification. the bounded-ordering and cycle-detection faults from [the earlier experiment](bend-sequences.md) are now rejected by the proof gate itself.

## bounded expansion

[the worklist proof](../../research/sequence/BOUNDS-PROOF.bend) interprets pending tasks as their complete unbounded move lists. each runtime transition preserves that meaning or returns a resource failure. induction on the work budget establishes [bounded_preserves_expansion](../../research/sequence/BOUNDS-LAWS.bend) for every expression, direction and combination of budgets.

this is equality of complete ordered primitive lists, not equality on a few puzzle states. no puzzle's move order is assumed by this refinement proof. coupled with the original effect theorem, it connects successful bounded results to direct evaluation on the two toy puzzles. applying it to a real puzzle still requires that puzzle's primitive interpretation to be correct.

a second invariant tracks emitted moves plus remaining output capacity. `bounded_output_limit` proves that any successful result fits the requested number of primitive moves. failures never masquerade as truncated successful output. these are soundness and output-cap guarantees, not a completeness theorem stating that every expression below an estimated size succeeds. separate depth and work limits may reject it.

[the semantic definitions](../../research/sequence/semantics.bend) are proof-only. the browser runs the existing bounded worklist algorithm, not the unbounded denotation used to justify it. evaluating the denotation of a hostile expression at runtime would defeat the resource bounds.

## reference resolution

[the resolver proof](../../research/sequence/REFERENCE-PROOF.bend) interprets queued source visits using [a recursive specification](../../research/sequence/reference-model.bend). that specification constructs expressions directly; it does not run the resolver's task or value stacks. every actual assembly, source visit and lookup transition preserves its meaning.

`resolution_matches_model` establishes that every successful resolution is exactly the expression specified by recursive substitution at the supplied depth. it covers arbitrary finite sources, environments and work budgets in the research model. resource failures are inconclusive in this success-refinement theorem; positive-success fixtures and `single_success` prevent accepting an always-failing implementation as sufficient evidence.

additional laws establish first-match environment lookup, local/saved namespace separation, key reflexivity, membership at a path's head and through its tail, missing-reference rejection, cycle rejection for a key already on the active path, and inlining of the selected binding. these check actual resolver definitions, rather than merely assuming that its comparison and lookup routines behave correctly.

research key IDs are natural numbers rather than opaque `U32` values, permitting structural proofs of comparison reflexivity. emitted javascript uses native numeric comparison for the installed bend release. the runtime suite verifies that IDs differing by 2³² remain distinct. this is an internal experiment representation, not a decision about persistent library IDs or text syntax.

the source model still has one local scope plus the saved namespace. saved-entry-specific local scopes, unused-definition graph validation, duplicate-definition product behavior, lexical binding and persistence are outside these proofs. the proof must not be presented as a complete library publication or synchronization check.

## foreign input boundary

[the boundary adapter](../../research/sequence/boundary.ts) validates ordinary tagged data before calling emitted bend. it rejects missing fields, unknown constructors, fractional/negative/non-finite/unsafe natural numbers, accessors, cyclic javascript structures and excessive input or binding counts. acyclic shared subexpressions remain accepted. this guard is tested, not formally proved; raw generated exports are not safe entry points for unvalidated external data.

its research envelope permits at most 20,000 distinct tagged input nodes, 1,000 bindings, 1,000,000 requested work steps, depth 2,048 and 100,000 emitted moves. these are envelope bounds for the experiment, not adopted app limits. the smaller proposed operating budgets remain in [the earlier audit](bend-sequences.md). duplicate binding IDs are rejected by this adapter for the fixture; that does not settle future name-shadowing syntax.

## checks and observations

[the check entry point](../../research/sequence/check.ts) imports all proof modules through `PROOF.bend`, checks `--verdict`, emits the actual runtime modules, checks strict types, runs semantic/resource/input cases and verifies deliberately faulty copies. it includes the original 209 expressions in both directions on both toy puzzles, reference cases and adversarial work/depth/output cases.

| injected fault | strengthened result |
| --- | --- |
| inverse expansion keeps its direction | proof gate rejects it |
| bounded backward composition keeps operand order | proof gate rejects it; runtime ordering test also fails |
| source visits skip cycle detection | proof gate rejects it; runtime cycle test also fails |

all cases, including the added foreign-input checks, pass in chromium 159.0.8154.6, firefox 159.0, webkit 27.2, chromium Pixel 7 emulation and webkit iphone 15 emulation. these are browser builds and device emulations on the same mac, not physical-device or branded-stable-browser evidence. this computation-only experiment does not test editor interactions, 3d rendering or app synchronization.

on macos 27.2.1 arm64, bend 2.0.40 and lean 4.34.0 checked the complete warm proof gate in about 180 ms. bun was 1.4.5; playwright 1.65.1 and typescript 7.0.2 remain locally pinned. the unminified browser test bundle was 64,153 bytes and excludes proof-only denotations. the same temporary toolchains and browser downloads were reused; no global tools or managed configuration changed.

three samples of simple repeated-atom expansion and list traversal took about 0.4–5 ms for 10,000 moves across browser configurations, and about 4.8–27 ms for 100,000. these observations are not a production latency, memory or physical-phone guarantee, especially for reference-heavy inputs or input validation.

## reproduction and remaining choices

use the commands in [the sequence audit](bend-sequences.md); the same `bun run check.ts` now runs the expanded proof gate. the committed laws and proofs are authoritative; generated modules, faulty copies and `results/measurements.json` remain reproducible ignored artifacts.

[verification coverage](../verification.md) records the current guarantees and assumptions. sequence notation, lexical scope, user-facing limit behavior and product budgets still require product decisions. the current evidence supports carrying the owner's bend preference into the sequence engine without selecting those user-facing choices.

## sources

- the bend 2.0.40 packaged guide and Base definitions for structural termination, equality rewriting, natural comparison and javascript emission; [upstream guide](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md).
- [the earlier sequence experiment](bend-sequences.md), including the faults that motivated these proofs.
