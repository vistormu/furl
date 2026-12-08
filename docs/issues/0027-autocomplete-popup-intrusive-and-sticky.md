# autocomplete popup triggers unwanted completions and stays open

status: done in d1e07c8

the sequence editor autocomplete popup gets in the way while editing. it accepts suggestions when the user did not ask for completion, and it sometimes stays visible after moving away.

how to see it:
- type a `$name` token (for example while writing a local binding or ending a line with a macro reference) and press enter for a newline: the popup is open with the first item (or `local $name = `) preselected, so enter accepts it instead of inserting a newline.
- type `$` to open the popup, then click elsewhere in the editor, click outside the editor, or blur the editor: the popup stays visible instead of closing.
- dismiss the popup with escape and keep typing the same `$name`: the next character reopens it immediately.

expected: autocomplete should not hijack normal editing like inserting a newline, should only complete when the user intends to pick a suggestion, and should disappear reliably when the cursor moves away, focus leaves the editor, or the user clicks outside.
