# sequence syntax

use conventional puzzle notation for primitive moves and `$name` for reusable operands. the forms below are the agreed starting syntax. [the parser experiment](audits/bend-parser-renderer.md) exercises them; parser correctness remains tested rather than universally proved.

## expression forms

| meaning | text | example |
| --- | --- | --- |
| composition | expressions separated by spaces | `R U R' U'` |
| reusable operand | `$name` | `$setup R $setup'` |
| grouping | `(expression)` | `(R U)` |
| inverse | postfix `'` on a move, reference, group or bracket expression | `(R U)'` |
| repetition | a count after a group or bracket expression | `(R U)3`, `[$a, $b]2` |
| commutator | `[a, b]` | `[$a, $b]` |
| conjugate | `[a: b]` | `[$setup: R]` |

repetition of a reference uses `($name)3`, keeping `$name3` unambiguously a name. nested operations are allowed within the eventual expansion budgets. primitive suffixes and aliases are interpreted by the selected puzzle's notation contract, so a numeral inside a primitive token is not a global assumption about move order.

counts are nonnegative integers; zero repetitions produce an empty sequence.

postfix operations apply from left to right: `(R U)3'` repeats the group three times, then inverts the result.

## definitions and linked operands

local definitions are lines in the composer's text field, written `$name = expression`. the remaining line is the sequence itself.

## setup separator (`---`)

a sequence may contain at most one line consisting solely of `---` (ignoring surrounding whitespace and `#` comments). it splits the sequence into a **setup** section above `---` and a **main** section below `---`:

- local definitions (`$name = expression`) declared above `---` remain in scope below `---`.
- **playback**: the puzzle starts at step `0` in the post-setup state (`|◄` resets to post-setup, not solved); playback and the expanded turn strip step only through the main section.
- **analytics**: piece cycles and center orientations are computed for the main section only, rendered on top of the post-setup state.
- **library `$ref`**: referencing a saved sequence that contains `---` expands only its main section (not its setup).
- **`invert` / `simplify` / `mirror`**: transform only the main section, preserving the setup.
- more than one `---` line is a syntax diagnostic.

in markdown guide embeds (` ```player `, ` ```result `, and the single-line `::scratchpad` directive), `$name` references resolve against the linked workspace's saved library by exact name or slugified name (lowercase alphanumeric words joined by `-`, e.g. `"T Perm"` → `$t-perm`); colliding slugs report an ambiguous-reference diagnostic. `::scratchpad` takes no fenced body; in read mode the reader enters any sequence `x`, which compiles as `x' --- x` (setup = `x'`, main = `x`, validated from solved) so the cube starts scrambled by `x'` and stepping through `x` is always legal back to solved.

variables live only inside their sequence definition. each definition has one binding scope, shared by its local expressions and linked-library aliases. a referenced saved sequence keeps its own bindings; the caller's variables cannot change their meaning. there are no global variables; saved sequences in the puzzle's library are the shared reusable definitions.

`$name` refers to a binding in that composition, which may be a local expression or an explicitly selected saved sequence. a linked binding retains the library entry's stable identity independently of its displayed name. typing an unresolved reference offers the agreed local-definition or library-selection actions, without silently matching library names.

names are case-sensitive and consist of one or more letters, digits, underscores or hyphens in any position (including leading digits, e.g. `$1a`, `$2-gen`, `$1`), stopping at whitespace and syntax delimiters (`'`, `(`, `)`, `[`, `]`, `,`, `:`, `#`, `=`). letters and digits may be unicode. duplicate names in one binding scope are rejected. display names of saved library entries need not follow this identifier grammar because references use explicit aliases and stored identities.

ordinary text copying preserves `$name` as text. after pasting into another sequence definition, it uses that definition's binding or remains unresolved. text copying does not carry the source sequence's binding table or library identities.

## lexical and diagnostic contract

use whitespace between adjacent letter-only primitive tokens; structural punctuation delimits itself. the 3×3 primitive catalog accepts `U R F D L B`, their `w` wide forms, lowercase face aliases for wide turns, `M E S` and `x y z`. bigger cubes use modern big-cube (WCA/SiGN) layer notation: `Rw` turns the outer 2 layers, `3Rw` the outer 3, and `2R`, `3R`, ... turn only that single inner layer, up to half the cube; `M E S` name an odd cube's middle. a layer number written directly before a letter belongs to the primitive, so `3Rw2` is one primitive turned twice, and a repetition count needs a space before a following primitive: `(R U)2 R`, not `(R U)2R`. catalogs belong to puzzle definitions, so these letters are not globally reserved move names and the parser takes the active puzzle's catalog rather than hardcoding move tokens (leaving room for user-defined per-puzzle notation tables later).

`#` starts a comment that runs to the end of its line, in the sequence and in definition lines: `$a = R U # setup`. comment text is treated as whitespace, so a line holding only a comment is blank.

primitive amounts stay attached to their turn: `R2` is one half-turn, while `(R)2` is two turns. the canonical inverse-half-turn spelling is `R2'`. amounts are interpreted by the selected puzzle; shared sequence logic does not reduce them modulo four.

identifier letters and digits use unicode letter and decimal-digit classes, with underscore and hyphen allowed; repetition counts use ASCII digits. identifier comparison is case-sensitive and preserves code points. source diagnostics use half-open UTF-16 ranges, matching browser text selection.

unfinished groups and an unfinished `$` at end of input are incomplete. unexpected characters/delimiters, malformed counts and unknown primitives are invalid. unresolved names are binding diagnostics in the owning sequence definition, not automatically selected library entries. invalid or incomplete input follows [the product's preview behavior](product.md).

[the structured-expression proofs](audits/bend-sequence-proofs.md) begin after parsing and input validation. [the product](product.md) defines the behavior; this document owns its notation. agreed numerical budgets live in [acceptance](acceptance.md).
