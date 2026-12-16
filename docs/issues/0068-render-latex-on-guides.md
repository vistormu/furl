# render latex on the guides

status: done
category: add

guides render markdown, cube embeds, and images, but math written in LaTeX (`$...$` and `$$...$$`) shows up as literal text instead of typeset equations.

wanted:
- render inline (`$...$`) and display (`$$...$$`) LaTeX math in guide read view and preview.
- keep `$name` references inside `player`/`result` fences, `::scratchpad`, and code spans/blocks untouched, as well as escaped `\$` and ordinary currency/single `$` in prose.
- bundle fonts and styles locally so math renders offline with no external requests, and keep DOMPurify sanitization intact against raw HTML injection.

candidate: v0.7.3
