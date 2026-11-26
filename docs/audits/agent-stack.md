# stack choices for agent implementation

researched 2026-11-24. sources below were inspected online; no furl implementation, local agent comparison or performance experiment was run.

## finding

the evidence does not establish a universally best language or frontend framework for agents. for furl, browser-native TypeScript and three.js offer a straightforward baseline; adding bend needs a proof/interoperability experiment, and adding Rust or Go needs a concrete reason for the extra toolchain. these are project-fit judgments, not measured rankings.

## evidence and limits

SWE-PolyBench evaluates repository changes across Java, JavaScript, TypeScript and Python. it reports uneven performance across languages and task complexity. it does not compare a common furl-like application implemented in competing stacks, nor cover Rust, Go or bend.

Aider's polyglot benchmark uses 225 coding exercises across six languages, including Go, JavaScript and Rust. exercises are useful evidence of coding capability but do not establish which stack best supports browser graphics, persistence or long-term app maintenance.

the MiniGit Codex experiment used gpt-5.4 at medium reasoning, three trials per language, in a March 2026 snapshot. TypeScript finished ahead of Go and Rust in total time; every language passed all tests. this measures time and cost on a small command-line program, not superior webapp correctness or current-model ability.

the original Claude Code MiniGit report, dated 2026-03-04 with ten trials per language, reports Go ahead of Rust and TypeScript on total time. the differing runners and results illustrate why neither experiment should become a universal language ranking.

Anthropic's agent guidance emphasizes executable checks and browser evidence. this supports choosing a stack with short, reproducible feedback loops; it does not establish that React or TypeScript outperforms another stack.

the inspected sources provide no comparable agent benchmark establishing bend's reliability relative to these alternatives. the bend guide documents proofs and JavaScript emission; practical agent proof effort remains to be measured for furl.

## candidate stacks

| candidate | project benefit | additional work |
| --- | --- | --- |
| TypeScript core and three.js viewer | browser-native calls and shared types; simple baseline for agent experiments | correctness depends on tests and review; bend proofs of a separate model would not prove this core |
| bend core and TypeScript/three.js viewer | proves properties of the same core definitions used by the app | prove intended behavior, validate emitted JavaScript and maintain the boundary |
| Rust WebAssembly core and TypeScript/three.js viewer | expressive types, ownership checks and a portable core | WebAssembly bindings, conversions, build/debug tooling; bend would remain a separate model unless a stronger connection is established |
| Go WebAssembly core and TypeScript/three.js viewer | straightforward core tooling and a portable implementation | browser runtime support and conversions; bend would remain a separate model |

none of these choices by itself establishes correct turns, sensible sequence semantics or agreement between model and rendered cube. memory safety, functional correctness and browser interaction are separate concerns.

## frontend recommendation (proposed)

use strict TypeScript, Vite, Bun, plain CSS and a three.js viewer isolated from exact puzzle state. assess React for the surrounding editor, library and analysis panels once their interaction behavior is settled. React's component/state model is a fit argument, not evidence of better agent performance; plain TypeScript remains a viable choice.

React Three Fiber is an available React renderer for three.js, not a puzzle engine. it introduces React/version compatibility requirements. do not add it merely because React is chosen; decide whether scene components actually simplify the viewer contract.

keep camera position, mesh interpolation and presentation separate from discrete piece state and orientation. a rendered floating-point transform must not become the source of puzzle truth.

retain Playwright browser checks and integration checks whichever core is chosen. do not add a server solely to run a Go or Rust core when browser WebAssembly meets the product requirements.

## deciding with the actual agents

compare the TypeScript baseline with a bend core on the same bounded research task: execute a short 3×3 sequence, report piece effects, step backward and highlight affected pieces in an independent viewer. use the same behavior contract and independent expected states, rather than each implementation defining its own test oracle.

record exact model, harness, toolchain and commands. measure completion correctness, failed attempts, owner intervention, time, token cost, build/startup cost and clarity of failure reports. introduce faults deliberately; for bend, confirm useful laws fail and are not weakened to pass. a small experiment informs the choice but is not a statistically established ranking.

only add Rust or Go to that comparison if their intended benefit remains compelling after the baseline and bend boundary are understood. keep the viewer interface constant so the experiment can isolate core-language costs.

## sources

- [SWE-PolyBench paper](https://arxiv.org/abs/2504.08703)
- [Aider polyglot benchmark description](https://aider.chat/2024/12/21/polyglot.html)
- [Codex MiniGit experiment and methodology](https://github.com/banteg/minigit-bench)
- [Claude Code MiniGit report](https://github.com/mame/ai-coding-lang-bench/blob/main/results/report.md)
- [Claude Code checks and verification guidance](https://code.claude.com/docs/en/best-practices)
- [TypeScript strict checks](https://www.typescriptlang.org/tsconfig/strict.html)
- [React state management](https://react.dev/learn/managing-state)
- [React Three Fiber introduction and compatibility](https://r3f.docs.pmnd.rs/getting-started/introduction)
- [three.js API](https://threejs.org/docs/)
- [bend guide and JavaScript interoperability](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md)
- [Rust JavaScript/WebAssembly bindings](https://rustwasm.github.io/docs/wasm-bindgen/)
- [Go WebAssembly](https://go.dev/wiki/WebAssembly)
