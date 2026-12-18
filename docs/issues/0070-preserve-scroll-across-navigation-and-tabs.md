# scroll position resets when switching tabs or navigating back

status: open
category: fix

navigating from a guide (in `read` or `edit`) to another tab and returning resets the guide's scroll position, making it frustrating to check sequences back and forth. the same scroll reset affects scrollable views across the app.

expected:
- each route remembers its own window scroll position across tab switches and in-app link navigation (rather than carrying the previous page's scroll to the new page, where it clamps and gets lost on return).
- navigating to a fresh route starts at the top unless returning to a previously visited route/tab state, while browser back/forward (`popstate`) still restores the history entry's scroll.
- internal scrollable containers (including the guide `edit` markdown `<textarea>`, and switching between `read` and `edit` within a guide, plus other scrollable panes like workspace library / primitives lists where applicable) preserve their scroll position when leaving and returning.

candidate: v0.7.4
