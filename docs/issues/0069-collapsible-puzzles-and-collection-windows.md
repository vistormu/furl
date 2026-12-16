# collapsible windows in puzzles and collection

status: open
category: improve

the category windows on `/puzzles` and `/collection` always stay expanded, so pages with many puzzles or saved workspaces require scrolling past categories the user is not browsing.

wanted:
- make every window on `/puzzles` and `/collection` collapsible with the same flat icon-only chevron toggle in the window header banner as the guide viewers (`aria-expanded`, `aria-controls`, rotating chevron, no button background in the banner).
- start windows expanded by default, and remember collapsed windows across navigation and reloads (via `localStorage` with in-memory fallback).
- keep all existing category banner colors, accessibility, and responsive desktop/mobile layouts intact.

candidate: v0.7.3
