# web stack

bend 2 owns domain logic as defined in [architecture](../architecture.md), including parsing, scoped bindings, sequence operations, exact puzzle state, analysis and playback rules. compile the proved definitions to javascript so proofs cover the core definitions used by the app; [the parser/render experiment](../audits/bend-parser-renderer.md) demonstrates feasibility at the tested boundaries.

use three.js for 3d display and animation, and plain TypeScript/DOM with plain CSS for the browser interface, bundled with Vite and Bun. use IndexedDB for local browser storage and a Bun HTTP service with SQLite (WAL and `VACUUM INTO` snapshots) for homelab synchronization ([storage](../storage.md)). cubing.js serves only as an offline oracle and reference for puzzle tables, not a runtime dependency.

the editor and playback run in the browser without a server round trip. hosting and data synchronization requirements are in [product](../product.md).

the app has no runtime dependency on the Python puzzle analysis project described in [the research spec](../../../spec.md).

sources

- [Vite guide](https://vite.dev/guide/)
- [cubing.js modules](https://js.cubing.net/cubing/)
- [cubing.js puzzle registry](https://github.com/cubing/cubing.js/blob/main/src/cubing/puzzles/index.ts)
