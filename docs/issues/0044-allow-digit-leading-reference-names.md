# reference names starting with a digit autocomplete with a `sequence_` prefix

status: done

naming a saved sequence `1a` autocompletes as `$sequence_1a` instead of `$1a` because `docs/language.md` requires `$name` identifiers to start with a letter or underscore (`^[\p{L}_]`), and `src/ui/helpers.ts` prepends `sequence_` when a name starts with a digit.

because `$name` always begins with the `$` sigil and stops at whitespace and syntax delimiters (`'`, `(`, `)`, `[`, `]`, `,`, `:`, `#`, `=`), allowing digits at the start of an identifier introduces no ambiguity with repetition counts (`($1a)3`) or primitive move notation.

wanted:
- update [docs/language.md](../language.md) so `$name` identifiers allow letters, digits, underscores, or hyphens in any position (including leading digits, e.g. `$1a`, `$2-gen`, `$1`), while continuing to stop at whitespace and sequence delimiters/operators (`'`, `(`, `)`, `[`, `]`, `,`, `:`, `#`, `=`).
- update the Bend lexer (`bend/`) and re-emit + verify all Bend `--verdict` proofs.
- update `src/domain/highlight.ts`, `src/domain/composer.ts` (if it checks identifier start), and `src/ui/helpers.ts` so `1a` autocompletes directly as `$1a` (keeping the `sequence_` fallback only when a name has no valid identifier characters at all).
- add unit tests covering digit-leading local definitions (`$1a = R U`), library references (`$1a`, `$1a'`, `($1a)3`, `[$1a, $2b]`), highlighting, and autocomplete alias generation.
- flip this issue to `status: done` and update `docs/status.md`.

candidate: v0.6.1
