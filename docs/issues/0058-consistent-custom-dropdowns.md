# native select dropdowns render inconsistently across browsers and embedded views

status: done
category: improve

native `<select>` controls (`default view` and `legal move` in workspace settings, `agent` and `access` in `/settings`, `workspace` on `/guides`, and playback speed) render with inconsistent os popups and can appear offset in embedded browsers, unlike the custom 2000s dropdowns used for `mirror`, `simplify`, and `category`.

wanted: replace remaining native `<select>` dropdowns with one shared 2000s anchored dropdown component for consistent placement and styling across the app.

candidate: v0.7.0
