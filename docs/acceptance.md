# product acceptance

these scenarios translate [the agreed product behavior](product.md) into observable checks. they are not implemented tests or evidence that the app exists. exact puzzle fixtures and automated checks are chosen during technical research and verification design.

## compose and explore

1. open furl on a desktop or phone. the 3×3×3 starts solved and the composer is available without entering an add-to-library flow.
2. enter `R U R' U'` by typing or pasting. inspect the expanded notation, play and pause, change speed, navigate to the previous or next turn, jump to the end, scrub to any step, and reset to the starting state. switch to another open sequence and back: each keeps its own position. using the composer alone creates no library entry.
3. type a saved reference, repetition, inversion, a conjugate and a commutator into the text field. the expanded sequence below the field reflects them; invert and simplify act on that expanded sequence.
4. change valid input during playback. playback pauses and stays on the same step, or the last step when the sequence became shorter, analysis updates, and nothing plays automatically. incomplete or invalid input retains the last valid cube marked out of date, identifies what needs fixing and disables playback, stepping and simplify. draft recovery still preserves the input, and named sequences still auto-save with their error shown on the library row.
5. preview the inverse directly from solved. the app does not first apply the forward sequence. compose that inverse inside a larger expression without saving it as a separate entry.
6. embed an unsaved sequence in another composition. its expression is included without creating a library reference or entry. case-setup turns included this way remain part of playback and analysis.

repeat `(R U)` zero times: `(R U)0` expands to an empty sequence and leaves the starting puzzle state unchanged. negative and fractional repetition counts are invalid.

enter `(R U)3'`: postfix operations apply from left to right, producing the inverse of the threefold repetition.

define local Y and X, then compose `$Y $X $Y'`. changing Y updates its direct and inverted uses without creating library entries. saving the composition retains its definitions. circular definitions are rejected; fixed repetition remains available without general loops or conditionals.

type `$Y $X $Y'` with undefined operands. resolve Y through an inline local definition and X through a library selection. all uses resolve consistently, X stays linked after its library entry is renamed, and no library name match is applied silently.

save a sequence with its own `$setup`, then reference it from another sequence defining a different `$setup`. each use retains the binding in its owning sequence definition; editing the caller's variable does not change the saved sequence's meaning. variables are not global.

## inspect pieces

7. toggle analytics on and off while stepping or scrubbing through the active sequence. toggling preserves the current step and shows cumulative effects from the starting state up to the current step. pieces restored by the current step are excluded from highlighting.
8. inspect a sequence with known permutation and orientation effects. affected pieces, directed cycles (with separated orthogonal sticker anchors) and twists, flips or center rotations are shown visually, including orientation changes marked on pieces whose appearance is unchanged. selecting or hovering a permuting piece dims unfocused pieces uniformly to 0.26 opacity. a written cycle list is not required.
9. select a sticker and identify its piece and solved location. assign `alpha` as its label and verify `α` appears as a physical label centered on that specific sticker and moves/rotates with it through the sequence; changing or removing a label does not change identity.
10. orbit the camera by dragging (snapping on release to a canonical angle) or using the cube well d-pad without changing the sequence or analysis. then execute `x` as the entire sequence: all three layers rotate, and analysis includes the effect in the fixed starting frame.

## save and reuse

11. give a sequence a name: it enters the library and displays its name and notation. rename a referenced entry; dependent expressions still reference the same entry.
12. save A and compose B using a linked reference to A. edit A: it auto-saves and B updates. if A contains an error (such as an undefined name or a cycle), it still saves, shows the error inline in the editor and on the right side of its library row, and disables playback until fixed.
13. attempt to delete a sequence used by another sequence. deletion is blocked. create a direct or indirect reference cycle: it is flagged as an ordinary sequence error rather than blocking save.
14. switch tabs or reopen the app with an unsaved unnamed sequence or incomplete notation: automatic local draft recovery restores the text.

## work across devices

15. install and load the app through the personal homelab/tailnet setup. after its resources are available locally, edit, play, analyze and save without a connection. reconnect and synchronize saved sequences; unfinished drafts remain device-local.
16. make conflicting saves to one entry from two devices. the last save received by the homelab wins even when its edit was made earlier offline; there is no conflict-resolution interface. offline saves show as pending. named sequences with syntax, undefined-name or cycle errors still auto-save and synchronize, showing their error and disabling playback and analytics until fixed. attempt to synchronize a protected deletion or a save referencing a missing/deleted target: the homelab rejects it, the app explains why, and the local version remains available for editing or retrying.

## simplify

17. toggle simplify on a sequence with cancellations (`R R'`), repeated turns (`R R`) or commutation (`R L R'`). the original expanded turn strip dims, the reduced sequence appears directly beneath it and takes control of playback and analytics, and the editor expression and linked library entries remain unchanged. compare full piece effects, including orientation and whole-puzzle rotation, against the original rather than only visible sticker colors.
18. toggle simplify off: the reduced strip disappears and the original expanded turn strip resumes control of playback and analytics.

## bounds

19. enforce finite resource budgets: 32,768 UTF-16 units per sequence expression, 128 nesting/resolution levels, 10,000 repetition count per operator, 10,000 expanded turns, and 100 local definitions / 200 bindings per sequence. exceeding any limit returns a typed error without truncating output, highlights the offending expression inline, retains the last valid cube dimmed as out of date, disables playback and simplify, and preserves the draft.
