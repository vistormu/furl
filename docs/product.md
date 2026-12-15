# product

furl helps the owner derive solutions to twisty puzzles by composing sequences and inspecting which pieces change position or orientation before executing them on a physical puzzle.

## organization

the app is organized by puzzle and named workspace. each puzzle defines its own geometry, piece identities, orientation rules, legal moves and default primitives. users can create multiple named workspaces per puzzle, each with its own saved sequence library, background color, default view (which orients its primitive faces) and editable primitive table. furl ships with the 3×3×3, 3×3×2 domino cube, super 3×3×3 (crazy 0:0), mixup 3×3×3, the pocket cube, the mondrian cube and 18 ore bandaged cubes; later intended families include other ordinary cubes, cuboids, bandaged puzzles and crazy cubes. the puzzles page groups puzzles into categories, currently `nxnxn`, `cuboids`, `3x3x3 modifications` and `bandaged`, each shown as its own window.

the 3×3×3 limits release content, not the app's puzzle model. piece types, orientation rules, notation, move legality and geometry belong to each puzzle definition rather than being assumed globally. implementing later puzzle families is outside the first version.

the first version supports the full workflow on desktop and phone: composition, playback, analytics and library management. layouts and controls adapt to keyboard/pointer and touch use.

target browsers are current stable safari, chrome and firefox, including safari on iphone and chrome on android.

every control is usable by keyboard with visible focus. specific shortcuts are deferred to interaction design.

every action has a visible touch control; no action requires hovering or a special gesture.

controls have screen-reader labels, text and controls have sufficient contrast, and indicators do not rely on color alone.

## composing and saving

inside a puzzle, enter sequences using its conventional notation, such as `U`, `R` and `F` for face turns. save completed sequences into that puzzle's collection, optionally giving each a name.

the first version supports 3×3×3 face turns, wide turns such as `Rw`, slices such as `M`, whole-puzzle rotations such as `x`, inverse and half turns such as `R'` and `R2`, repetition such as `(R U)3`, commutators and conjugates. notation belongs to the puzzle definition. `A` and `B` in explanatory examples denote sequence operands, not automatically defined variables.

create new sequences from individual turns and saved sequences. support composition, inversion, repetition, conjugates and commutators, including combinations of these operations.

compose by typing in one text field, like source code. there are no buttons to insert references, define names or apply operations; inversion, repetition, conjugates and commutators are written in the notation. below the field, the full expanded sequence is always shown, with actions to invert it, mirror it across one of the puzzle's symmetry planes, and simplify it; these actions stack together.

the [sequence language](language.md) defines the agreed starting syntax and marks the remaining language proposals.

notation fields support ordinary text selection, copying and pasting. the first version has no dedicated import/export feature or library file format.

the composer is the persistent workspace for creating and exploring sequences, not a separate add-to-library menu. a sequence differs from a library entry only by having a name: giving a sequence a name saves it to the library, and later edits to a named sequence update its entry. there are no save or discard buttons, and a name is required to save. automatic draft recovery remains separate from saving to the library.

temporary sequences support the same composition, inversion, repetition, conjugate and commutator operations as saved sequences. including an unsaved sequence in another composition embeds its expression; a linked reference requires a saved library entry.

compositions support scoped local names for temporary expressions. defining local operands Y and X permits expressions such as `$Y $X $Y'` without saving either operand to the library. changing a local definition updates all its uses, including inverted uses. local definitions belong to the composition and are preserved when it is saved; they are not independent library entries. saved-library references remain distinct and linked.

undefined names are marked inline with an explanation. typing `$` opens a cursor-anchored completion list to autocomplete a saved library sequence name and bind it by identity, as specified in [design](design.md). typing an exact saved library sequence name without pressing enter also resolves and binds it to that library entry by stable identity; once bound, renaming the target keeps the link intact. resolve the name consistently throughout its scope, including inverted uses.

local definitions are written in the same text field as the expression, one per line, as `$name = expression`.

the expression language supports finite composition and fixed repetition, without general loops, conditionals or recursion. reject circular local definitions as well as circular library references, and bound expansion. remaining parser details and numerical limits are tracked in [the sequence language](language.md) and [acceptance scenarios](acceptance.md).

the first version has no separate case-setup field. express a setup as part of an ordinary temporary composition; its turns are included in that composition's playback and analysis.

sequence editing is ordinary text editing. the first version has no editor undo/redo feature beyond what the browser's text field provides. playback controls and inverse preview are separate from editing.

reused saved sequences remain linked. edits to a saved sequence auto-save and propagate to sequences that reference it, including through nested references. a sequence can be saved even while it contains an error (such as an undefined name or a reference cycle); cycles are treated as ordinary sequence errors rather than blocking saves, and the library row shows the sequence's first error on the right.

there is no separate save/discard confirmation flow when switching tabs or puzzles; each open tab preserves its current text locally via automatic draft recovery.

block deletion of a saved sequence while other sequences reference it, and show which sequences depend on it. direct and indirect circular references are flagged as sequence errors that disable playback and analytics rather than blocking saves.

the saved collection is called the library. every saved sequence has a name, which the library displays. references identify sequences independently of their names, so renaming does not break existing compositions.

working vocabulary in these docs: a turn is one primitive puzzle operation; a sequence is an ordered expression of turns and reused sequences. this terminology is proposed until agreed.

## installation and data

furl is an installable progressive web app hosted in the homelab. after the app is available on a device, sequence editing, playback and analysis work offline.

the first version is for personal use, accessed through the existing tailnet. public sharing and multiple-user accounts are outside its scope.

saved sequences synchronize between devices through the homelab, which also backs up the saved library. saves made offline synchronize when a connection returns. unfinished drafts remain on the device where they are edited and are not synchronized or published to dependents.

automatically preserve the active draft locally, including incomplete notation, and restore it when the app is reopened on that device. recovery does not save the draft to the library or update dependent sequences.

for the first version, conflicting saves use the last save received by the homelab. an older offline edit received later can overwrite a newer edit. there is no conflict-resolution interface. synchronized changes must still preserve schema validity, target-reference existence and deletion protection; named sequences with syntax, undefined-name or cycle errors still save and sync, showing their error and disabling playback and analytics until fixed.

an incoming winning save also replaces an active local draft of that entry. simultaneous editing across devices is uncommon; there is no separate draft-conflict flow.

saves made offline show as pending. if the homelab rejects a save because it would violate deletion protection or reference a missing/deleted target, explain the rejection and retain the local version for editing or retrying.

other sync failures are shown to the user, retain the local save and offer retry.

## exploration

the viewer area is a single view that combines playback and analytics for the active puzzle and sequence. analytics is a toggle switch rather than a separate tab.

the visualizer starts with the puzzle solved. play a sequence, control playback speed and step through it. toggling analytics preserves the current step and overlays piece effects for the prefix up to the current playback step, relative to the starting state.

playback navigation provides reset to the starting state, previous and next turn, go to the end, play/pause, speed selection and scrubbing via the turn strip. each open sequence tab keeps its own playback position and inverse toggle, so switching tabs does not restart the sequence and positions can be compared across sequences.

the viewing camera is independent of the puzzle state. moving the camera changes neither the sequence nor the piece-effect analysis. dragging orbits the cube freely and snaps on release to the nearest canonical isometric or face angle; a d-pad in the cube well steps the camera between canonical angles and includes a central reset-view button that returns to the workspace's default view. whole-puzzle rotations written in a sequence are puzzle operations, separate from camera controls.

animate explicit `x`, `y` and `z` rotations as turns of the entire puzzle; on the 3×3×3 they rotate all three layers together. analytics includes their effects relative to the fixed starting frame rather than factoring out whole-puzzle orientation.

preview the inverse of a sequence as well as the sequence itself, so the user can inspect the turns needed to undo it. inversion reverses the full expanded turn order and inverts each turn, including turns contributed by linked sequences.

preview a mirrored sequence across any symmetry plane defined by the active puzzle (for cubes and cuboids: left–right, top–bottom and front–back, relative to the workspace view). mirroring stacks with inversion and simplification, and is preserved per open sequence tab. puzzles without reflection symmetry hide the mirror control.

preview an inverse from the same starting state as any other sequence, without automatically applying the forward sequence first. an inverse is also a composable part of larger expressions, such as `A B A'`; it does not imply returning the whole puzzle to solved.

preview remains accessible while creating or editing a sequence. valid changes pause playback, update the active sequence and analytics, and keep playback on the same step (the last step when the sequence became shorter) without playing automatically, so adding one turn at a time leaves the cube where it was and `|►` shows the new turn. toggling simplify keeps the step too, with the end staying the end. playback never returns to the start on its own: only `|◄` does, because resetting would undo where the user put the cube. this also applies when a linked sequence changes.

incomplete, invalid or state-blocked notation pauses preview and shows what needs fixing. keep the last valid cube visible, marked as out of date, and disable playback, stepping, analytics and simplify until the expression is valid (keeping inverse toggleable when active so a blocked inverse can be turned back off). if there is no previous valid preview, retain the solved starting view. automatic draft recovery still preserves the invalid input, and named sequences still auto-save with their error shown on the library row.

the central task is finding useful effects on small sets of pieces and understanding how sequences combine. analytics shows the cumulative effect from the starting state up to the current playback step (so at the final step it shows the effect of the whole sequence). a piece restored by the current step is not part of the effect even if it moved earlier.

analytics is visual: highlight affected pieces, show directed paths for permutation cycles and indicate orientation changes such as twists and flips. there is no separate written cycle breakdown.

analytics draws a move only while its whole path is in view; moves involving stickers the camera cannot see appear as the user rotates the camera. all paths and orientation marks are dimmed by default. hovering a piece focuses its permutation cycle: the cycle is drawn at full strength and the rest of the cube fades. clicking focuses the cycle until the focus is cleared or another piece is clicked, and hides every other path and orientation mark. only one cycle is focused at a time.

every piece whose orientation changed carries a mark in analytics, including pieces whose appearance does not change, such as a center turned in place. there is no switch for marks. visible center stickers also carry a subtle orientation tick on the cube itself so center rotation stays visible when analytics is off; in analytics, rotated centers show isometric curved rotation arcs (one 90° arc for quarter turns, twin symmetric arcs for 180° half turns). each puzzle defines meaningful orientation states and suitable marks; this is not a center-only or 3×3×3-only feature.

each piece and each of its stickers has a stable identity independent of its current position, colors and display label. selecting a sticker highlights its piece and its solved location. display labels belong to a specific sticker rather than the whole piece, and render as a physical label stuck at the dead center of that sticker in 3d so the user can track how that exact sticker moves and rotates.

assign internal piece and sticker identities automatically. display labels are optional and user-assigned; greek letters are one possible choice, not a required automatic naming scheme. a label change does not change identity.

the selected sticker swatch and its label field sit on the same control row under the cube alongside playback transport and the analytics switch; the field shows the label itself, with no separate preview. label entry recognizes spelled-out greek letter names, so typing `alpha` can assign the display label `α` without requiring a greek keyboard.

## reduction

algebraic simplification is offered as an explicit dropdown (`off`, `keep rotations`, `drop rotations`) alongside `invert` and `mirror`, stacking with both. `keep rotations` reduces contiguous rotation runs (0–2 turns), avoids wedging face moves between rotations, merges or cancels face turns across rotations when they combine, and performs same-axis layer/wide/slice reductions while keeping rotations in place. `drop rotations` absorbs intermediate whole-puzzle rotations into the starting frame, runs full algebraic reductions across the sequence, and emits at most one reduced net rotation at the end. both modes preserve the sequence's full effect, including piece orientation, whole-puzzle rotation, and step-by-step legality on constrained puzzles.

enabling simplify dims the original expanded turn strip and shows the reduced sequence directly beneath it in the same readout style, taking control of playback and analytics. it does not overwrite the editor expression or edit linked library entries, and setting it back to `off` returns control to the original expanded sequence.

search-based optimization (such as BFS) and automatic solving remain outside scope.

## later capabilities

the owner envisages authored solving guides that reference saved sequences and named pieces, followed later by graphs. neither has a defined implementation scope yet.

search-based sequence optimization may be considered later; it has no defined implementation scope.

analytics may later focus on one piece type at a time (for example only edges, while the rest of the puzzle may scramble), using the piece types each puzzle defines rather than a 3×3×3 list.

each workspace's primitive table maps custom letter-only symbols to the puzzle's legal moves; expanded turn strips keep the workspace's own symbols and resolve them relative to the workspace's default view at execution and rendering time.
