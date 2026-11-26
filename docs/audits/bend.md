# bend for furl verification

researched 2026-11-24 from the official repository and language guide. this is a documentation review, not a toolchain experiment.

## language

bend 2 replaces the original massively parallel bend language. bend 1 programs and the HVM runtime do not carry over.

laws state properties over bend definitions; proofs are checked by the compiler. `LAWS.bend` holds the contract and `PROOF.bend` supplies the proofs. `bend PROOF.bend` checks them.

`bend PROOF.bend --verdict` additionally checks translated terms with a kernel proved in Lean. the parser, translation and compilation backends are outside that kernel's guarantee.

the repository explicitly lists no test framework. bend supports executable checks and proofs, but browser automation needs separate tooling.

## connection to the app

a proof about a separate bend model does not prove the TypeScript app or cubing.js correct.

the guide supports emitting a JavaScript module and calling non-IO bend definitions from JavaScript. using those definitions in the app would connect proofs to its implemented logic, subject to compiler and integration correctness.

another possible connection is an independent bend reference model compared with actual app results. those comparisons are tests, not universal proofs of the app.

candidate laws include sequence inversion restoring the initial puzzle state, macro expansion preserving sequence meaning, and stepping backward undoing a forward step. their precise statements depend on the agreed app behavior.

## proposed research

compare a small proved bend definition compiled to JavaScript with a bend reference model used to check the browser implementation. measure proof effort, interoperability and failure reporting before choosing the integration.

keep browser interaction, persistence and rendering checks in the verification plan alongside bend.

## common web bugs

these are candidate applications inferred from the guide's proof and foreign-code boundaries, not demonstrated furl guarantees.

| bug | possible coverage |
| --- | --- |
| incorrect macro expansion or inverse | prove a law over the bend implementation |
| playback cursor outside the sequence | prove bounds on every modeled transition |
| an old asynchronous result replacing a new edit | prove rejection of stale version identifiers in the state transition logic; test that browser callbacks use it |
| saving and reloading changes a sequence | prove an encode/decode round trip; test actual browser storage and failure handling |
| broken click handler, focus, layout or cube rendering | browser checks; a proof of the internal model does not cover the actual interface |
| script injection through user text | requires a precise security property and coverage of rendering boundaries; bend does not automatically check foreign JavaScript or DOM use |

proofs establish the stated properties, not that the properties capture the owner's intent. a law saying inverse moves cancel would also admit an implementation where every move does nothing; independent expected move behavior must also be specified.

## sources

- [official repository, examples and limitations](https://github.com/bendlang/bend)
- [language guide, laws, verdict and JavaScript interoperability](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md)
- [foreign effects and compilation](https://github.com/bendlang/bend/blob/main/guide/EFFECTS.md)
