# cubing.js and the intended puzzle range

researched 2026-11-24 from official source files. this is source inspection, not a runtime support test; `main` is not a pinned release.

## available building blocks

the built-in puzzle registry contains ordinary cubes and several other puzzles. the reviewed registry and puzzle-geometry catalog do not list general cuboids, bandaged cubes or crazy cubes under those names. absence from these catalogs does not establish that a custom implementation is impossible.

`KPuzzleDefinitionJSON` describes piece orbits, orientation counts, a default pattern and fixed move transformations. transformations contain permutations and orientation deltas. this is useful for analyzing sequence effects and for supplying custom fixed-move puzzle definitions.

`KPuzzle.moveToTransformation` takes a move but no current puzzle state. inference: that layer does not by itself enforce bandaging rules whose legality changes with state. such a puzzle needs an additional legality model or another engine.

custom transformation data alone does not provide correct geometry, animation or physical legality. these must be evaluated separately for each supported puzzle.

the existing pattern format distinguishes visually irrelevant orientations from full transformation orientation. analysis must settle which notion is shown without discarding information needed by sequence composition.

## implications for furl

keep puzzle identity and mechanics separate from the saved-sequence collection and editor. assess each target on notation, piece transformations, state-dependent legality, shape and visualization.

ordinary cubes can start from supplied definitions. custom fixed-move puzzles may use supplied transformation data; this requires an interoperability experiment. bandaged and shape-changing variants need a legality and geometry investigation. crazy cubes need exact mechanism variants before support can be assessed.

do not commit to cubing.js as the sole engine for every intended puzzle before those checks. this is an architecture recommendation, not an agreed engine decision.

## sources

- [built-in puzzle registry](https://github.com/cubing/cubing.js/blob/main/src/cubing/puzzles/index.ts)
- [puzzle-geometry catalog](https://github.com/cubing/cubing.js/blob/main/src/cubing/puzzle-geometry/pgPuzzles.ts)
- [state and transformation definitions](https://github.com/cubing/cubing.js/blob/main/src/cubing/kpuzzle/KPuzzleDefinitionJSON.ts)
- [move lookup implementation](https://github.com/cubing/cubing.js/blob/main/src/cubing/kpuzzle/KPuzzle.ts)
- [puzzle loader interface](https://github.com/cubing/cubing.js/blob/main/src/cubing/puzzles/PuzzleLoader.ts)
