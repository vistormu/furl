# guide result view should default to simplify drop rotations

status: done
category: improve

in the guide `read` tab, `result` embed views currently start at the final step with `analytics` on and `simplify` off (`null`).

wanted:
- `result` guide embeds start with `simplify: 'drop-rotations'` enabled by default (showing the simplified sequence and cube state at the end with analytics on).
- readers can still change or clear `simplify` (or apply `invert` / `mirror`) interactively as before.
- `player` and `::scratchpad` embeds keep their existing defaults (`simplify: null`, step `0`, analytics off).

candidate: v0.7.4
