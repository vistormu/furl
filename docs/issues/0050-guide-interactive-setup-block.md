# guides need an interactive block that prepends the inverse of user input

status: done
category: add

in read mode, a reader cannot enter an arbitrary sequence `x` into a guide and play it starting from the setup `x' ---`. this is especially useful on bandaged cubes, where you have to return to a geometry using basic sequences before applying other sequences.

wanted: add a guide block type where the reader can input any sequence `x` in read mode and get a playable cube view with `x' ---` prepended.

candidate: v0.7.0
