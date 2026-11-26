# sequence reduction

researched 2026-11-25 from the official references below. no implementation or timing experiment was run.

## methods

local rewriting cancels inverse turns, merges repeated turns and uses valid commutation rules to expose further cancellations. on an ordinary cube, `R L R'` can reduce to `L` because the opposite face turns commute. this is an algebraic example, not evidence of a particular library implementation.

bounded search can replace a short section with a shorter sequence having the same transformation. the search needs a move set, a cost metric and a time or depth budget; it does not establish global optimality.

whole-transformation synthesis searches for another sequence implementing the complete effect. a solver applied to the resulting state, with its solution inverted, can be used for this purpose only if its state representation preserves every distinction furl cares about. Kociemba documents both a fast two-phase method without a general optimality guarantee and separate optimal solvers.

shortest depends on the allowed moves and metric: a half turn counts once in the half-turn metric and twice in the quarter-turn metric. allowing slices and wide turns changes the search problem too.

## correctness boundaries

equivalence for furl must preserve piece permutation, relevant orientation and explicit whole-puzzle rotation. matching only visible colors can lose marked-piece orientation or identity information.

for state-dependent puzzles, equivalent final transformations alone are insufficient: the replacement must also be legal from the applicable starting states. ordinary-cube commutation rules must not be assumed for all puzzle families.

## project recommendation (proposed)

begin with explainable rewriting if reduction joins the first version; retain the original structured expression and present a separate candidate for comparison. deeper searches can change the user's commutator/conjugate structure, even while preserving the final effect.

full search is an optional capability, not a requirement for a correct simplifier. do not claim minimality unless an appropriate optimal search has established it.

## sources

- [cubing.js Alg simplification API](https://js.cubing.net/cubing/api/classes/alg.Alg.html)
- [Kociemba two-phase algorithm](https://www.kociemba.org/twophase.htm)
- [Kociemba optimal solvers](https://www.kociemba.org/math/optimal.htm)
- [Cube Explorer move metrics](https://www.kociemba.org/download.htm)
